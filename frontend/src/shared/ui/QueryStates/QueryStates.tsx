import type { ReactNode } from 'react';
import { isNoDatabase, loadErrorMessage } from '@/api';
import { EmptyState, ErrorState, type EmptyStateProps } from '../StateBlock/StateBlock';
import { queryStateOf, type QueryView } from './queryState';

const REFRESH_FAILED = 'The list could not be refreshed';

export interface QueryStatesProps<Data> {
  query: QueryView<Data>;
  onRetry: () => void;
  loading: ReactNode;
  failedTitle: string;
  refreshFailedTitle?: string;
  // Without it, a node without a database counts as a failure like any other
  noDatabase?: EmptyStateProps;
  empty?: (data: Data) => EmptyStateProps | null;
  children: (data: Data) => ReactNode;
}

export function QueryStates<Data>({
  query,
  onRetry,
  loading,
  failedTitle,
  refreshFailedTitle = REFRESH_FAILED,
  noDatabase,
  empty,
  children,
}: QueryStatesProps<Data>) {
  const state = queryStateOf(query);
  switch (state.kind) {
    case 'loading':
      return loading;
    case 'failed':
      if (noDatabase && isNoDatabase(state.error)) return <EmptyState {...noDatabase} />;
      return <ErrorState title={failedTitle} message={loadErrorMessage(state.error)} onRetry={onRetry} />;
    case 'loaded': {
      const emptyState = empty?.(state.data);
      if (emptyState) return <EmptyState {...emptyState} />;
      return (
        <>
          {state.refreshFailed && (
            <ErrorState title={refreshFailedTitle} message={loadErrorMessage(state.error)} onRetry={onRetry} />
          )}
          {children(state.data)}
        </>
      );
    }
    default: {
      const unhandled: never = state;
      return unhandled;
    }
  }
}
