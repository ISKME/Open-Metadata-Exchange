import { vi } from 'vitest';

type QueryHook = (...args: never[]) => unknown;

// dataUpdatedAt is Infinity so that useChannelLookup counts the list as fresh and does not fetch it again
function loadedQuery() {
  return {
    isPending: false,
    isFetching: false,
    isError: false,
    isPlaceholderData: false,
    error: null,
    dataUpdatedAt: Infinity,
    refetch: vi.fn(),
  };
}

export function mockQuery<Hook extends QueryHook>(hook: Hook, result: Partial<ReturnType<Hook>>): void {
  vi.mocked(hook).mockReturnValue({ ...loadedQuery(), ...result } as ReturnType<Hook>);
}
