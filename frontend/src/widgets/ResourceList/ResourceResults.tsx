import type { SearchResult } from '@/entities/resource';
import { Pagination, QueryStates, type QueryStatesProps } from '@/shared/ui';
import { NoResources, type NoResourcesProps } from './NoResources';
import { ResourceList, type ResourceListProps } from './ResourceList';

export type ResourceResultsProps = Omit<QueryStatesProps<SearchResult>, 'children' | 'empty' | 'noDatabase'> & {
  page: number;
  pathOf: (page: number) => string;
  pagesLabel: string;
  onNavigate: () => void;
  noResults: Pick<NoResourcesProps, 'title' | 'hint' | 'action'>;
  list?: Omit<ResourceListProps, 'result'>;
};

export function ResourceResults({
  page,
  pathOf,
  pagesLabel,
  onNavigate,
  noResults,
  list,
  ...states
}: ResourceResultsProps) {
  return (
    <QueryStates {...states}>
      {(result) => (
        <>
          {result.resources.length === 0 ? (
            <NoResources page={page} pageCount={result.pageCount} pathOf={pathOf} {...noResults} />
          ) : (
            <ResourceList result={result} {...list} />
          )}
          <Pagination
            label={pagesLabel}
            page={page}
            pageCount={result.pageCount}
            pathOf={pathOf}
            onNavigate={onNavigate}
          />
        </>
      )}
    </QueryStates>
  );
}
