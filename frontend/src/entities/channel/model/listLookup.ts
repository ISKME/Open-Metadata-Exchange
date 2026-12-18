import type { Channel } from './channel';

export type ListLookup<Found extends object> =
  { kind: 'found'; found: Found } | { kind: 'loading' } | { kind: 'failed'; error: unknown } | { kind: 'missing' };

export interface ListState {
  isFetching: boolean;
  isError: boolean;
  error: unknown;
  isFresh: boolean;
}

export function lookUpInList<Found extends object>(
  channels: Channel[] | undefined,
  find: (channels: Channel[]) => Found | null,
  { isFetching, isError, error, isFresh }: ListState,
): ListLookup<Found> {
  const found = channels ? find(channels) : null;
  if (found !== null) return { kind: 'found', found };
  if (isFetching) return { kind: 'loading' };
  if (isError) return { kind: 'failed', error };
  if (!channels || !isFresh) return { kind: 'loading' };
  return { kind: 'missing' };
}
