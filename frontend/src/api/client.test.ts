import { withoutAbortSignalAny } from '@/shared/testing/withoutAbortSignalAny';
import { ApiError, createApiClient, imagesFromNode } from './client';
import { shouldRetry } from './queryClient';

function answer(status: number, body: string | null, contentType = 'application/json') {
  return vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(body, { status, headers: { 'content-type': contentType } }));
}

function failWith(error: unknown) {
  return vi.spyOn(globalThis, 'fetch').mockRejectedValue(error);
}

function answerThatBreaksOff() {
  const body = new ReadableStream({
    start(controller) {
      controller.error(new TypeError('network error'));
    },
  });
  return vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(body, { status: 200, headers: { 'content-type': 'application/json' } }));
}

function requestOf(fetchMock: ReturnType<typeof answer>): { url: string; init: RequestInit } {
  const [url, init] = fetchMock.mock.calls[0] ?? [];
  return { url: String(url), init: init ?? {} };
}

const get = (apiUrl = '/') => createApiClient(apiUrl).get('/api/example');

describe('a failed request', () => {
  test('an error status becomes an http error with its status, body and request', async () => {
    answer(422, '{"detail":"tenant"}');
    const error = await get().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ kind: 'http', status: 422, body: { detail: 'tenant' } });
    expect((error as ApiError).message).toBe('GET /api/example: the server answered 422: tenant');
  });

  test('an error status without a detail says only the status', async () => {
    answer(502, '{"detail":{"reason":"upstream"}}');
    await expect(get()).rejects.toThrow(/^GET \/api\/example: the server answered 502$/);
  });

  test('an error status keeps a body that is not JSON as text', async () => {
    answer(502, '<html>Bad gateway</html>', 'text/html');
    await expect(get()).rejects.toMatchObject({ kind: 'http', status: 502, body: '<html>Bad gateway</html>' });
  });

  test('rejects an HTML page answered with 200, such as the page of a CMS', async () => {
    answer(200, '<html></html>', 'text/html');
    await expect(get()).rejects.toMatchObject({ kind: 'bad-response', status: 200 });
  });

  test('rejects broken JSON instead of handing over the raw text', async () => {
    answer(200, '{"a":');
    await expect(get()).rejects.toMatchObject({ kind: 'bad-response' });
  });

  test('a timeout', async () => {
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort(new DOMException('late', 'TimeoutError')));
    failWith(new DOMException('late', 'TimeoutError'));
    await expect(get()).rejects.toMatchObject({ kind: 'timeout' });
  });

  test('no answer at all is a network error', async () => {
    failWith(new TypeError('Failed to fetch'));
    await expect(get()).rejects.toMatchObject({ kind: 'network' });
  });

  test('a request the page cancels', async () => {
    const fetchMock = failWhenAborted();
    const controller = new AbortController();
    const request = createApiClient('/').get('/api/example', { signal: controller.signal });
    const sent = requestOf(fetchMock).init.signal;
    expect(sent?.aborted).toBe(false);

    controller.abort();

    await expect(request).rejects.toMatchObject({ kind: 'cancelled' });
    expect(sent?.aborted).toBe(true);
  });

  test('a body that breaks off after the headers is a network error', async () => {
    answerThatBreaksOff();
    await expect(get()).rejects.toMatchObject({ kind: 'network' });
  });

  test('a body that breaks off because the time is up is a timeout', async () => {
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort(new DOMException('late', 'TimeoutError')));
    answerThatBreaksOff();
    await expect(get()).rejects.toMatchObject({ kind: 'timeout' });
  });

  test('an error status with broken JSON keeps the text as its body', async () => {
    answer(500, '{"detail":');
    await expect(get()).rejects.toMatchObject({ kind: 'http', status: 500, body: '{"detail":' });
  });

  test('a bug in the request code is unknown and keeps the original error', async () => {
    const fetchMock = answer(200, '{}');
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    const error = await createApiClient('/')
      .post('/api/example', circular)
      .catch((caught: unknown) => caught);
    expect(error).toMatchObject({ kind: 'unknown' });
    expect((error as ApiError).cause).toBeInstanceOf(TypeError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

function failWhenAborted() {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(
    (_url, init) =>
      new Promise((_resolve, reject) => {
        const signal = init?.signal;
        if (signal?.aborted) reject(signal.reason);
        signal?.addEventListener('abort', () => reject(signal.reason));
      }),
  );
}

describe('a browser without AbortSignal.any', () => {
  withoutAbortSignalAny();

  test('a request the page cancels is cancelled', async () => {
    failWhenAborted();
    const controller = new AbortController();
    const request = createApiClient('/').get('/api/example', { signal: controller.signal });
    controller.abort();
    await expect(request).rejects.toMatchObject({ kind: 'cancelled' });
  });

  test('a request that takes too long times out', async () => {
    const timeout = new AbortController();
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeout.signal);
    failWhenAborted();
    const request = createApiClient('/').get('/api/example', { signal: new AbortController().signal });
    timeout.abort(new DOMException('late', 'TimeoutError'));
    await expect(request).rejects.toMatchObject({ kind: 'timeout' });
  });

  test('a request the page cancelled before it started is cancelled', async () => {
    failWhenAborted();
    const controller = new AbortController();
    controller.abort();
    const request = createApiClient('/').get('/api/example', { signal: controller.signal });
    await expect(request).rejects.toMatchObject({ kind: 'cancelled' });
  });
});

describe('createApiClient', () => {
  test('passes JSON on', async () => {
    answer(200, '{"a":1}');
    expect((await get()).data).toEqual({ a: 1 });
  });

  test('an answer without content is null', async () => {
    answer(204, null, '');
    expect((await get()).data).toBeNull();
  });

  test('asks the node under its own path, with every query parameter', async () => {
    const fetchMock = answer(200, '{}');
    const params = new URLSearchParams([
      ['channel', 'ome.a'],
      ['channel', 'ome.b'],
    ]);
    await createApiClient('https://node.example/ome').get('/api/example', { params });
    expect(requestOf(fetchMock).url).toBe('https://node.example/ome/api/example?channel=ome.a&channel=ome.b');
  });

  test('turns numbers in the query into text', async () => {
    const fetchMock = answer(200, '{}');
    await createApiClient('/imls').get('/api/example', { params: { page: 2, per_page: 100 } });
    expect(requestOf(fetchMock).url).toBe(`${window.location.origin}/imls/api/example?page=2&per_page=100`);
  });

  test('posts without a body and without a content type when there is nothing to send', async () => {
    const fetchMock = answer(200, '{}');
    await createApiClient('/').post('/api/example');
    const { init } = requestOf(fetchMock);
    expect(init.body).toBeUndefined();
    expect(init.headers).not.toHaveProperty('Content-Type');
  });

  test('posts the body as JSON', async () => {
    const fetchMock = answer(200, '{}');
    await createApiClient('/').post('/api/example', { id: '7' });
    const { init } = requestOf(fetchMock);
    expect(init).toMatchObject({ method: 'POST', body: '{"id":"7"}' });
    expect(init.headers).toMatchObject({ 'Content-Type': 'application/json' });
  });

  test('puts the node in front of an image path, also for a node on another origin', async () => {
    answer(200, '{"logo":"/api/imls/demo/odisee.svg"}');
    const { data } = await get('https://node.example/ome');
    expect(data).toEqual({ logo: 'https://node.example/ome/api/imls/demo/odisee.svg' });
  });

  test('puts the node in front of an image path for the app served by the node under /imls', async () => {
    answer(200, '{"logo":"/api/imls/demo/odisee.svg"}');
    const { data } = await get('/imls');
    expect(data).toEqual({ logo: `${window.location.origin}/imls/api/imls/demo/odisee.svg` });
  });
});

describe('shouldRetry', () => {
  test.each([
    ['a timeout', new ApiError('x', { kind: 'timeout' }), true],
    ['a network error', new ApiError('x', { kind: 'network' }), true],
    ['a server error', new ApiError('x', { kind: 'http', status: 503, body: null }), true],
    ['a client error', new ApiError('x', { kind: 'http', status: 404, body: null }), false],
    ['a bad response', new ApiError('x', { kind: 'bad-response', status: 200, body: '' }), false],
    ['an unknown error', new ApiError('x', { kind: 'unknown' }), false],
    ['a cancelled request', new ApiError('x', { kind: 'cancelled' }), false],
    ['an error that is not an ApiError', new Error('x'), false],
  ])('%s: retry %s', (_name, error, retry) => {
    expect(shouldRetry(0, error)).toBe(retry);
  });

  test('stops after two retries', () => {
    expect(shouldRetry(2, new ApiError('x', { kind: 'timeout' }))).toBe(false);
  });
});

describe('imagesFromNode', () => {
  const node = new URL('https://node.example/');

  test('puts the node in front of image paths, at any depth', () => {
    const data = { logo: '/api/a.svg', items: [{ thumbnail: '/api/b.png', title: '/not/an/image' }] };
    expect(imagesFromNode(data, node)).toEqual({
      logo: 'https://node.example/api/a.svg',
      items: [{ thumbnail: 'https://node.example/api/b.png', title: '/not/an/image' }],
    });
  });

  test('keeps the path of a node behind a sub-path', () => {
    expect(imagesFromNode({ logo: '/api/a.svg' }, new URL('https://host.example/ome/'))).toEqual({
      logo: 'https://host.example/ome/api/a.svg',
    });
  });

  test('leaves other values and other kinds of answer alone', () => {
    expect(imagesFromNode(null, node)).toBeNull();
    expect(imagesFromNode('<html>', node)).toBe('<html>');
    expect(imagesFromNode({ logo: 123 }, node)).toEqual({ logo: 123 });
    const blob = new Blob(['x']);
    expect(imagesFromNode(blob, node)).toBe(blob);
  });

  test('drops a path that would leave the folder of the node', () => {
    const ome = new URL('https://host.example/ome/');
    const data = { logo: '/\\cdn.example/a.svg', thumbnail: '/../b.png' };
    expect(imagesFromNode(data, ome)).toEqual({ logo: '', thumbnail: '' });
  });

  test('drops a path that is no URL instead of failing the whole answer', () => {
    const data = { items: [{ logo: '/http://a b', thumbnail: '/api/b.png' }] };
    expect(imagesFromNode(data, node)).toEqual({ items: [{ logo: '', thumbnail: 'https://node.example/api/b.png' }] });
  });

  test('leaves full and protocol-relative URLs alone', () => {
    const data = { logo: 'https://cdn.example/a.svg', thumbnail: '//cdn.example/b.png' };
    expect(imagesFromNode(data, node)).toEqual(data);
  });
});
