import { vi } from 'vitest';

const mountOme = vi.fn();
let finishImport = () => {};

vi.mock('@/app', async () => {
  await new Promise<void>((resolve) => {
    finishImport = resolve;
  });
  return { mountOme };
});

function container(): HTMLElement {
  const element = document.createElement('div');
  Object.assign(element.dataset, { ome: '', basePath: '/ome' });
  return element;
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

let stopWatching = () => {};

beforeEach(() => {
  vi.resetModules();
  mountOme.mockReset();
  document.body.replaceChildren();
});

afterEach(() => stopWatching());

async function watch(): Promise<void> {
  const { startOmeInContainers } = await import('./startOmeInContainers');
  stopWatching = startOmeInContainers('https://node.example/');
}

test('an element put back while OME still loads starts one app', async () => {
  const element = container();
  document.body.append(element);
  await watch();
  element.remove();
  await settle();
  document.body.append(element);
  await settle();
  finishImport();
  await settle();
  expect(mountOme).toHaveBeenCalledTimes(1);
});

test('an element removed while OME still loads never starts', async () => {
  const element = container();
  document.body.append(element);
  await watch();
  element.remove();
  await settle();
  finishImport();
  await settle();
  expect(mountOme).not.toHaveBeenCalled();
});

test('stops OME when its element goes, also when another stop throws', async () => {
  const stops = [
    vi.fn(() => {
      throw new Error('broken stop');
    }),
    vi.fn(),
  ];
  mountOme.mockImplementationOnce(() => stops[0]).mockImplementationOnce(() => stops[1]);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const [first, second] = [container(), container()];
  document.body.append(first, second);
  await watch();
  finishImport();
  await settle();
  first.remove();
  second.remove();
  await settle();
  expect(stops[0]).toHaveBeenCalledOnce();
  expect(stops[1]).toHaveBeenCalledOnce();
});

test('a failed start shows a plain text in the element and logs its reason', async () => {
  const failure = new Error('mountOme: apiUrl must start with / or be a full http(s) URL, got "node"');
  mountOme.mockImplementation(() => {
    throw failure;
  });
  const logError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const element = container();
  document.body.append(element);
  await watch();
  finishImport();
  await settle();
  expect(element.textContent).toBe('OME could not load. Reload the page.');
  expect(logError).toHaveBeenCalledWith(failure);
});
