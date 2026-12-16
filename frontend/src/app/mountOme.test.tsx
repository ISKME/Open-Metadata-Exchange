import { act, within } from '@testing-library/react';
import { mountOme, type MountOptions } from './mountOme';

describe('mountOme', () => {
  test('renders into the given element only, and the returned function removes it again', async () => {
    const container = document.createElement('div');
    document.body.append(container);
    const bodyChildren = document.body.childElementCount;

    let unmount = () => {};
    await act(async () => {
      unmount = mountOme(container, { basePath: '/' });
    });
    expect(container.childElementCount).toBeGreaterThan(0);
    // ScopedCssBaseline, not CssBaseline: the styles stay inside the container
    expect(container.querySelector('.MuiScopedCssBaseline-root')).not.toBeNull();

    act(() => unmount());
    expect(container.childElementCount).toBe(0);
    expect(document.body.childElementCount).toBe(bodyChildren);
    container.remove();
  });

  test.each([
    ['a nonce that is not text', { nonce: 42 }, 'nonce must be text'],
    [
      'an apiUrl without its scheme',
      { apiUrl: 'node.example.org' },
      'apiUrl must start with / or be a full http(s) URL',
    ],
    ['a cmsUrl without its scheme', { cmsUrl: 'library.example.org' }, 'cmsUrl must be a full http(s) URL'],
    ['an empty cmsUrl', { cmsUrl: '' }, 'cmsUrl must be a full http(s) URL'],
    ['a cmsUrl that is not a web page', { cmsUrl: 'javascript:alert(1)' }, 'cmsUrl must be a full http(s) URL'],
    ['embedded as text', { embedded: 'false' }, 'embedded must be true or false'],
    [
      'a cmsUrl in a CMS page',
      { embedded: true, cmsUrl: 'https://library.example' },
      'cmsUrl has no use with embedded',
    ],
  ])('refuses %s', (_name, options, message) => {
    expect(() => mountOme(document.createElement('div'), options as MountOptions)).toThrow(message);
  });

  test('refuses a base path without its leading slash', () => {
    expect(() => mountOme(document.createElement('div'), { basePath: 'imls' })).toThrow('must start with /');
  });

  async function mount(options: MountOptions) {
    const container = document.createElement('div');
    document.body.append(container);
    let unmount = () => {};
    await act(async () => {
      unmount = mountOme(container, options);
    });
    return {
      container,
      stop: () => {
        act(() => unmount());
        container.remove();
      },
    };
  }

  test('accepts an empty cmsUrl in a CMS page, as a missing data attribute gives', async () => {
    const { container, stop } = await mount({ embedded: true, cmsUrl: undefined });
    expect(await within(container).findByRole('region', { name: 'OME' })).toBeTruthy();
    stop();
  });

  test('on its own the footer links to a valid cmsUrl', async () => {
    const { container, stop } = await mount({ cmsUrl: 'https://library.example' });
    const link = await within(container).findByRole('link', { name: 'Back to the library website' });
    expect(link.getAttribute('href')).toBe('https://library.example');
    stop();
  });

  test('embedded it shows a region instead of main, no header or footer, and gives the title back', async () => {
    document.title = 'Library site';
    const { container, stop } = await mount({ embedded: true });
    expect(await within(container).findByRole('region', { name: 'OME' })).toBeTruthy();
    expect(within(container).queryByRole('main')).toBeNull();
    expect(within(container).queryByRole('banner')).toBeNull();
    expect(within(container).queryByRole('contentinfo')).toBeNull();
    expect(document.title).not.toBe('Library site');
    stop();
    expect(document.title).toBe('Library site');
  });
});
