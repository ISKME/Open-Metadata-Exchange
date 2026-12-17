import axios, { AxiosError, AxiosHeaders, CanceledError, type InternalAxiosRequestConfig } from 'axios';
import { ApiError, createApiClient, imagesFromNode, setOldPagesApiUrl, toApiError } from './client';
import { shouldRetry } from './queryClient';

const config: InternalAxiosRequestConfig = { headers: new AxiosHeaders(), method: 'get', url: '/api/example' };

function answered(status: number, data: unknown = null): AxiosError {
  return new AxiosError('failed', AxiosError.ERR_BAD_RESPONSE, config, null, {
    status,
    statusText: '',
    data,
    headers: {},
    config,
  });
}

describe('toApiError', () => {
  test('an error status becomes an http error with its status, body and request', () => {
    const error = toApiError(answered(422, { detail: 'tenant' }));
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ kind: 'http', status: 422, body: { detail: 'tenant' } });
    expect(error.message).toBe('GET /api/example: the server answered 422');
  });

  test('an answer that is not JSON is a bad response', () => {
    expect(toApiError(answered(200, '<html>')).kind).toBe('bad-response');
  });

  test('a timeout', () => {
    expect(toApiError(new AxiosError('timeout', AxiosError.ECONNABORTED, config)).kind).toBe('timeout');
  });

  test('no answer at all is a network error', () => {
    expect(toApiError(new AxiosError('Network Error', AxiosError.ERR_NETWORK, config)).kind).toBe('network');
  });

  test('a request axios refuses is unknown, not a network error', () => {
    expect(toApiError(new AxiosError('bad url', AxiosError.ERR_INVALID_URL, config)).kind).toBe('unknown');
  });

  test('a bug outside axios is unknown and keeps the original error', () => {
    const bug = new TypeError('Converting circular structure to JSON');
    const error = toApiError(bug);
    expect(error.kind).toBe('unknown');
    expect(error.cause).toBe(bug);
  });

  test('a cancelled request', () => {
    expect(toApiError(new CanceledError()).kind).toBe('cancelled');
  });

  test('keeps an ApiError as it is', () => {
    const error = new ApiError('x', { kind: 'http', status: 404, body: null });
    expect(toApiError(error)).toBe(error);
  });
});

describe('createApiClient', () => {
  function answering(contentType: string, body: string, apiUrl = '/') {
    const client = createApiClient(apiUrl);
    client.defaults.adapter = async (request) => ({
      data: body,
      status: 200,
      statusText: 'OK',
      headers: { 'content-type': contentType },
      config: request,
    });
    return client;
  }

  test('rejects an HTML page answered with 200, such as the page of a CMS', async () => {
    await expect(answering('text/html', '<html></html>').get('/api/example')).rejects.toMatchObject({
      kind: 'bad-response',
    });
  });

  test('rejects broken JSON instead of handing over the raw text', async () => {
    await expect(answering('application/json', '{"a":').get('/api/example')).rejects.toMatchObject({
      kind: 'bad-response',
    });
  });

  test('passes JSON on', async () => {
    const { data } = await answering('application/json', '{"a":1}').get('/api/example');
    expect(data).toEqual({ a: 1 });
  });

  test('puts the node in front of an image path, also for a node on another origin', async () => {
    const client = answering('application/json', '{"logo":"/api/imls/demo/odisee.svg"}', 'https://node.example/ome');
    const { data } = await client.get('/api/example');
    expect(data).toEqual({ logo: 'https://node.example/ome/api/imls/demo/odisee.svg' });
  });

  test('puts the node in front of an image path for the app served by the node under /imls', async () => {
    const client = answering('application/json', '{"logo":"/api/imls/demo/odisee.svg"}', '/imls');
    const { data } = await client.get('/api/example');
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

  test('leaves full and protocol-relative URLs alone', () => {
    const data = { logo: 'https://cdn.example/a.svg', thumbnail: '//cdn.example/b.png' };
    expect(imagesFromNode(data, node)).toEqual(data);
  });
});

describe('setOldPagesApiUrl', () => {
  test('the last node counts, with one interceptor', async () => {
    setOldPagesApiUrl('https://first.example/');
    setOldPagesApiUrl('https://second.example/');
    expect(axios.defaults.baseURL).toBe('https://second.example/');
    const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => ({
      data: { logo: '/api/a.svg' },
      status: 200,
      statusText: '',
      headers: {},
      config,
    }));
    const { data } = await axios.get('/api/example', { adapter });
    expect(data).toEqual({ logo: 'https://second.example/api/a.svg' });
    setOldPagesApiUrl('/');
  });

  test('keeps the sub-path of a node given without a slash at the end', async () => {
    setOldPagesApiUrl('https://host.example/ome');
    const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => ({
      data: { logo: '/api/a.svg' },
      status: 200,
      statusText: '',
      headers: {},
      config,
    }));
    const { data } = await axios.get('/api/example', { adapter });
    expect(data).toEqual({ logo: 'https://host.example/ome/api/a.svg' });
    setOldPagesApiUrl('/');
  });
});
