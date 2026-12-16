import { isHttpError } from '@/api';
import { isResourceId, type ResourceDetail } from '@/entities/resource';

const NOT_FOUND = 404;

export type ResourceState =
  | { kind: 'loaded'; resource: ResourceDetail }
  | { kind: 'missing' }
  | { kind: 'loading' }
  | { kind: 'failed'; error: unknown };

interface Query {
  data: ResourceDetail | undefined;
  isPending: boolean;
  error: unknown;
}

export function resourceStateOf(id: string, { data, isPending, error }: Query): ResourceState {
  if (data) return { kind: 'loaded', resource: data };
  if (!isResourceId(id)) return { kind: 'missing' };
  if (isHttpError(error) && error.status === NOT_FOUND) return { kind: 'missing' };
  if (isPending) return { kind: 'loading' };
  return { kind: 'failed', error };
}
