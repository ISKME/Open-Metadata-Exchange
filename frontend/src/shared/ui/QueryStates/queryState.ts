export interface QueryView<Data> {
  data: Data | undefined;
  isPending: boolean;
  isError: boolean;
  error: unknown;
}

export type QueryState<Data> =
  | { kind: 'loading' }
  | { kind: 'failed'; error: unknown }
  | { kind: 'loaded'; data: Data }
  | { kind: 'stale'; data: Data; error: unknown };

export function queryStateOf<Data>({ data, isPending, isError, error }: QueryView<Data>): QueryState<Data> {
  if (isPending) return { kind: 'loading' };
  if (data === undefined) return { kind: 'failed', error };
  if (isError) return { kind: 'stale', data, error };
  return { kind: 'loaded', data };
}

// The query without data decides what the page shows, so its error goes first
function errorOf(first: QueryView<unknown>, second: QueryView<unknown>): unknown {
  const withoutData = [first, second].find(({ isError, data }) => isError && data === undefined);
  return withoutData?.error ?? first.error ?? second.error;
}

export function bothQueries<First, Second>(
  first: QueryView<First>,
  second: QueryView<Second>,
): QueryView<[First, Second]> {
  const data: [First, Second] | undefined =
    first.data === undefined || second.data === undefined ? undefined : [first.data, second.data];
  return {
    data,
    isPending: first.isPending || second.isPending,
    isError: first.isError || second.isError,
    error: errorOf(first, second),
  };
}
