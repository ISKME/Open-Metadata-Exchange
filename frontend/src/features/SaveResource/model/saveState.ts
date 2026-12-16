import { isHttpError, type Schemas } from '@/api';

export type SaveState =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'saved'; cmsUrl: string | null }
  | { kind: 'failed'; message: string; canRetry: boolean };

const ALREADY_SAVED = 409;

const FINAL_FAILURES: Record<number, string> = {
  401: 'This node does not let you save resources.',
  403: 'This node does not let you save resources.',
  404: 'This resource is no longer on the exchange.',
  422: 'Your library cannot read this resource.',
  501: 'This node cannot save resources to a library.',
};

const RETRY_MESSAGE = 'Saving failed. Try again.';

const RETRYABLE_FAILURES: Record<number, string> = {
  502: 'Your library did not answer. Try again later.',
};

function isSavedItem(value: unknown): value is Schemas['SavedItem'] {
  return typeof value === 'object' && value !== null && typeof (value as { cms_url?: unknown }).cms_url === 'string';
}

export function isAlreadySaved(error: unknown): boolean {
  return isHttpError(error) && error.status === ALREADY_SAVED;
}

export function savedState(answer: Schemas['SaveResponse']): SaveState {
  return { kind: 'saved', cmsUrl: answer.cms_url || null };
}

export function stateAfterError(error: unknown): SaveState {
  if (!isHttpError(error)) return { kind: 'failed', message: RETRY_MESSAGE, canRetry: true };
  if (isAlreadySaved(error)) {
    const detail = (error.body as { detail?: unknown } | null)?.detail;
    return { kind: 'saved', cmsUrl: isSavedItem(detail) ? detail.cms_url : null };
  }
  const finalMessage = FINAL_FAILURES[error.status];
  if (finalMessage) return { kind: 'failed', message: finalMessage, canRetry: false };
  return { kind: 'failed', message: RETRYABLE_FAILURES[error.status] ?? RETRY_MESSAGE, canRetry: true };
}
