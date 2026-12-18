import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { ApiError, isHttpError, isNoDatabase, isServerError, type ApiErrorKind } from './client';

const MAX_RETRIES = 2;
const STALE_MS = 30_000;
const RETRYABLE: ApiErrorKind[] = ['timeout', 'network'];

// A timeout, a lost connection or a 5xx might pass on a retry. Anything else will not.
export function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= MAX_RETRIES || !(error instanceof ApiError)) return false;
  if (isHttpError(error)) return isServerError(error);
  return RETRYABLE.includes(error.kind);
}

export function retryUnlessNoDatabase(failureCount: number, error: unknown): boolean {
  return !isNoDatabase(error) && shouldRetry(failureCount, error);
}

function logError(error: unknown): void {
  console.error(error);
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({ onError: logError }),
    mutationCache: new MutationCache({ onError: logError }),
    defaultOptions: {
      queries: { retry: shouldRetry, staleTime: STALE_MS, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  });
}
