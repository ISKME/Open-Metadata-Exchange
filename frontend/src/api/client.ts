import { eitherSignal } from './eitherSignal';

const TIMEOUT_MS = 15_000;
const FIRST_SERVER_ERROR = 500;

// http: the server answered with an error status. bad-response: it answered, but not with JSON,
// such as the HTML page of a CMS. unknown: anything else, such as a bug in the request code.
// Only an error with an answer has a status and a body.
type ApiErrorInit =
  | { kind: 'http' | 'bad-response'; status: number; body: unknown; cause?: unknown }
  | { kind: 'network' | 'timeout' | 'cancelled' | 'unknown'; cause?: unknown };

export type ApiErrorKind = ApiErrorInit['kind'];

// Every failed API call rejects with this error, so a page can tell why it failed without knowing fetch.
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status: number | null;
  readonly body: unknown;

  constructor(message: string, init: ApiErrorInit) {
    super(message, { cause: init.cause });
    this.name = 'ApiError';
    this.kind = init.kind;
    this.status = 'status' in init ? init.status : null;
    this.body = 'body' in init ? init.body : null;
  }
}

export type HttpApiError = ApiError & { kind: 'http'; status: number };

export function isHttpError(error: unknown): error is HttpApiError {
  return error instanceof ApiError && error.kind === 'http';
}

export function detailField(body: unknown): unknown {
  if (typeof body !== 'object' || body === null || !('detail' in body)) return undefined;
  return body.detail;
}

function detailOf(body: unknown): string | null {
  const detail = detailField(body);
  return typeof detail === 'string' ? detail : null;
}

const NO_DATABASE = 503;
// The node answers a route that needs its database with this text (NO_DATABASE in server/main.py).
// A 503 of a proxy or of a node that restarts is not that, so it stays a failure to retry.
const NO_DATABASE_DETAIL = 'This node runs without a database';

export function isNoDatabase(error: unknown): boolean {
  if (!isHttpError(error) || error.status !== NO_DATABASE) return false;
  return detailOf(error.body) === NO_DATABASE_DETAIL;
}

const NOT_FOUND = 404;

// The text of channel_not_found in server/main.py. Another 404, of a proxy or of a route that
// moved, does not mean the channel is gone.
export function isChannelNotFound(error: unknown, channel: string): boolean {
  if (!isHttpError(error) || error.status !== NOT_FOUND) return false;
  return detailOf(error.body) === `Channel ${channel} not found`;
}

export function isServerError(error: unknown): error is HttpApiError {
  return isHttpError(error) && error.status >= FIRST_SERVER_ERROR;
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  const message = error instanceof Error ? error.message : 'The request failed';
  return new ApiError(message, { kind: 'unknown', cause: error });
}

const IMAGE_FIELDS = new Set(['thumbnail', 'logo']);

// Empty for a path that leaves the folder of the node, such as /\host/x or /../x. A browser would
// load /\host/x from another site, so such a path must not stay as it came. Empty also for a path
// that is no URL, such as /http://a b, because one broken image must not fail the whole answer.
// Empty and not null, because the schema types thumbnail as a string.
function onNode(path: string, nodeUrl: URL): string {
  let url: URL;
  try {
    url = new URL(path.slice(1), nodeUrl);
  } catch {
    return '';
  }
  return url.href.startsWith(nodeUrl.href) ? url.href : '';
}

export function imagesFromNode(data: unknown, nodeUrl: URL): unknown {
  if (Array.isArray(data)) return data.map((item) => imagesFromNode(item, nodeUrl));
  if (typeof data !== 'object' || data === null || Object.getPrototypeOf(data) !== Object.prototype) return data;
  return Object.fromEntries(
    Object.entries(data).map(([key, value]) => {
      if (IMAGE_FIELDS.has(key) && typeof value === 'string' && value.startsWith('/') && !value.startsWith('//')) {
        return [key, onNode(value, nodeUrl)];
      }
      return [key, imagesFromNode(value, nodeUrl)];
    }),
  );
}

function nodeFolderUrl(apiUrl: string): URL {
  return new URL(apiUrl.endsWith('/') ? apiUrl : `${apiUrl}/`, window.location.href);
}

export type QueryParams = URLSearchParams | Record<string, string | number>;

export interface RequestOptions {
  params?: QueryParams;
  signal?: AbortSignal;
}

export interface ApiResponse<Data> {
  data: Data;
}

export interface ApiClient {
  get<Data>(path: string, options?: RequestOptions): Promise<ApiResponse<Data>>;
  post<Data>(path: string, body?: unknown, options?: RequestOptions): Promise<ApiResponse<Data>>;
}

type Method = 'GET' | 'POST';

interface Answer {
  response: Response;
  text: string;
}

const NO_CONTENT = 204;

function requestUrl(nodeUrl: URL, path: string, params: QueryParams | undefined): URL {
  const url = new URL(path.replace(/^\/+/, ''), nodeUrl);
  const entries = params instanceof URLSearchParams ? params : Object.entries(params ?? {});
  for (const [key, value] of entries) url.searchParams.append(key, String(value));
  return url;
}

function requestHeaders(body: unknown): Record<string, string> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return headers;
}

function failedExchange(request: string, error: unknown, timeout: AbortSignal, cancel?: AbortSignal): ApiError {
  if (cancel?.aborted) {
    return new ApiError(`${request}: the request was cancelled`, { kind: 'cancelled', cause: error });
  }
  if (timeout.aborted) {
    return new ApiError(`${request}: the server did not answer in time`, { kind: 'timeout', cause: error });
  }
  return new ApiError(`${request}: the server could not be reached`, { kind: 'network', cause: error });
}

// Reads the whole body inside the try, because a timeout or a lost connection can also end the
// request while the body is still on its way.
async function exchange(request: string, url: URL, init: RequestInit, cancel?: AbortSignal): Promise<Answer> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const response = await fetch(url, { ...init, signal: cancel ? eitherSignal(cancel, timeout) : timeout });
    return { response, text: await response.text() };
  } catch (error) {
    throw failedExchange(request, error, timeout, cancel);
  }
}

function isJson(response: Response): boolean {
  return response.headers.get('content-type')?.includes('json') ?? false;
}

function notJson(request: string, { response, text }: Answer, cause?: unknown): ApiError {
  return new ApiError(`${request}: the answer is not JSON`, {
    kind: 'bad-response',
    status: response.status,
    body: text,
    cause,
  });
}

// The detail of an error answer is only read to tell why it failed, so a body that is not JSON
// stays as text.
function errorBody({ response, text }: Answer): unknown {
  if (!isJson(response)) return text;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function dataOf(request: string, answer: Answer): unknown {
  const { status } = answer.response;
  if (!answer.response.ok) {
    const body = errorBody(answer);
    const detail = detailOf(body);
    const message = `${request}: the server answered ${status}`;
    throw new ApiError(detail ? `${message}: ${detail}` : message, { kind: 'http', status, body });
  }
  if (status === NO_CONTENT) return null;
  if (!isJson(answer.response)) throw notJson(request, answer);
  try {
    return JSON.parse(answer.text);
  } catch (error) {
    throw notJson(request, answer, error);
  }
}

// The tenant comes from the hostname of the node, so no tenant header is sent.
export function createApiClient(apiUrl: string): ApiClient {
  const nodeUrl = nodeFolderUrl(apiUrl);

  async function send<Data>(method: Method, path: string, options: RequestOptions, body?: unknown) {
    const request = `${method} ${path}`;
    try {
      const url = requestUrl(nodeUrl, path, options.params);
      const init = {
        method,
        headers: requestHeaders(body),
        body: body === undefined ? undefined : JSON.stringify(body),
      };
      const answer = await exchange(request, url, init, options.signal);
      return { data: imagesFromNode(dataOf(request, answer), nodeUrl) as Data };
    } catch (error) {
      throw toApiError(error);
    }
  }

  return {
    get: <Data>(path: string, options: RequestOptions = {}) => send<Data>('GET', path, options),
    post: <Data>(path: string, body?: unknown, options: RequestOptions = {}) => send<Data>('POST', path, options, body),
  };
}
