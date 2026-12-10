import axios, { AxiosError, type AxiosInstance, type AxiosResponse } from 'axios';

const TIMEOUT_MS = 15_000;
const FIRST_ERROR_STATUS = 400;
const FIRST_SERVER_ERROR = 500;

// http: the server answered with an error status. bad-response: it answered, but not with JSON,
// such as the HTML page of a CMS. unknown: anything else, such as a bug in the request code.
// Only an error with an answer has a status and a body.
type ApiErrorInit =
  | { kind: 'http' | 'bad-response'; status: number; body: unknown; cause?: unknown }
  | { kind: 'network' | 'timeout' | 'cancelled' | 'unknown'; cause?: unknown };

export type ApiErrorKind = ApiErrorInit['kind'];

// Every failed API call rejects with this error, so a page can tell why without knowing axios.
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

export function isHttpError(error: unknown): error is ApiError & { kind: 'http'; status: number } {
  return error instanceof ApiError && error.kind === 'http';
}

const NO_DATABASE = 503;
// The node answers a route that needs its database with this text (NO_DATABASE in server/main.py).
// A 503 of a proxy or of a node that restarts is not that, so it stays a failure to retry.
const NO_DATABASE_DETAIL = 'This node runs without a database';

export function isNoDatabase(error: unknown): boolean {
  if (!isHttpError(error) || error.status !== NO_DATABASE) return false;
  return (error.body as { detail?: unknown } | null)?.detail === NO_DATABASE_DETAIL;
}

const NOT_FOUND = 404;

// The text of channel_not_found in server/main.py. Another 404, of a proxy or of a route that
// moved, does not mean the channel is gone.
export function isChannelNotFound(error: unknown, channel: string): boolean {
  if (!isHttpError(error) || error.status !== NOT_FOUND) return false;
  return (error.body as { detail?: unknown } | null)?.detail === `Channel ${channel} not found`;
}

export function isServerError(error: unknown): error is ApiError & { kind: 'http'; status: number } {
  return isHttpError(error) && error.status >= FIRST_SERVER_ERROR;
}

function describeRequest(config: { method?: string; url?: string } | undefined): string {
  const method = config?.method?.toUpperCase() ?? 'GET';
  return `${method} ${config?.url ?? ''}`.trim();
}

function fromAxiosError(error: AxiosError): ApiError {
  const request = describeRequest(error.config);
  if (error.response) {
    const { status, data } = error.response;
    // A 2xx only gets here when its JSON could not be parsed
    if (status < FIRST_ERROR_STATUS) {
      return new ApiError(`${request}: the answer is not JSON`, {
        kind: 'bad-response',
        status,
        body: data,
        cause: error,
      });
    }
    return new ApiError(`${request}: the server answered ${status}`, {
      kind: 'http',
      status,
      body: data,
      cause: error,
    });
  }
  if (error.code === AxiosError.ECONNABORTED || error.code === AxiosError.ETIMEDOUT) {
    return new ApiError(`${request}: the server did not answer in time`, { kind: 'timeout', cause: error });
  }
  if (error.code === AxiosError.ERR_NETWORK) {
    return new ApiError(`${request}: the server could not be reached`, { kind: 'network', cause: error });
  }
  return new ApiError(`${request}: ${error.message}`, { kind: 'unknown', cause: error });
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (axios.isCancel(error)) return new ApiError('The request was cancelled', { kind: 'cancelled', cause: error });
  if (axios.isAxiosError(error)) return fromAxiosError(error);
  const message = error instanceof Error ? error.message : 'The request failed';
  return new ApiError(message, { kind: 'unknown', cause: error });
}

function isJson(response: AxiosResponse): boolean {
  const type = response.headers['content-type'];
  return typeof type === 'string' && type.includes('json');
}

function rejectNonJson(response: AxiosResponse): AxiosResponse {
  if (response.status === 204 || isJson(response)) return response;
  throw new ApiError(`${describeRequest(response.config)}: the answer is not JSON`, {
    kind: 'bad-response',
    status: response.status,
    body: response.data,
  });
}

const IMAGE_FIELDS = new Set(['thumbnail', 'logo']);

// Empty for a path that leaves the folder of the node, such as /\host/x or /../x. A browser would
// load /\host/x from another site, so such a path must not stay as it came. Empty and not null,
// because the schema types thumbnail as a string.
function onNode(path: string, nodeUrl: URL): string {
  const url = new URL(path.slice(1), nodeUrl);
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

let oldPagesImages: number | null = null;

export function setOldPagesApiUrl(apiUrl: string): void {
  axios.defaults.baseURL = apiUrl;
  const nodeUrl = nodeFolderUrl(apiUrl);
  if (oldPagesImages !== null) axios.interceptors.response.eject(oldPagesImages);
  oldPagesImages = axios.interceptors.response.use((response) => ({
    ...response,
    data: imagesFromNode(response.data, nodeUrl),
  }));
}

// The tenant comes from the hostname of the node, so no tenant header is sent.
export function createApiClient(baseURL: string): AxiosInstance {
  const client = axios.create({
    baseURL,
    timeout: TIMEOUT_MS,
    responseType: 'json',
    // Without this axios hands over the raw text when an answer is not valid JSON
    transitional: { silentJSONParsing: false },
  });
  const nodeUrl = nodeFolderUrl(baseURL);
  client.interceptors.response.use(
    (response) => ({ ...rejectNonJson(response), data: imagesFromNode(response.data, nodeUrl) }),
    (error: unknown) => Promise.reject(toApiError(error)),
  );
  return client;
}
