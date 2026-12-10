import { vi } from 'vitest';

type QueryHook = (...args: never[]) => unknown;

interface Answer {
  data?: unknown;
  error?: unknown;
}

// A query with neither data nor an error is still waiting for its first answer
function stateOf({ data, error }: Answer) {
  if (data === undefined && error === undefined) {
    return { status: 'pending', isPending: true, isFetching: true, isError: false, error: null };
  }
  const isError = error !== undefined && error !== null;
  return { status: isError ? 'error' : 'success', isPending: false, isFetching: false, isError, error: error ?? null };
}

// dataUpdatedAt is Infinity so that useChannelLookup counts the list as fresh and does not fetch it again
export function mockQuery<Hook extends QueryHook>(hook: Hook, result: Partial<ReturnType<Hook>>): void {
  const answer = result as Answer;
  vi.mocked(hook).mockReturnValue({
    data: undefined,
    ...stateOf(answer),
    isPlaceholderData: false,
    dataUpdatedAt: Infinity,
    refetch: vi.fn(),
    ...result,
  } as ReturnType<Hook>);
}
