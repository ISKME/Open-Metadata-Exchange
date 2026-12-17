import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useRef } from 'react';
import { useSearchParams } from 'react-router';
import type { FetchedResources, SearchResult } from '@/entities/resource';
import { useSavedResources } from '@/features/SaveResource';
import { myLibraryPath, pageOf, routes } from '@/shared/config/routes';
import { counted } from '@/shared/lib';
import { AppLink, LoadingRows, Pagination, QueryStates, StatusLine, type EmptyStateProps } from '@/shared/ui';
import { NoResources, ResourceList } from '@/widgets/ResourceList';

const SAVED_ROWS = 10;
const LOADING_ROWS = 3;

function notOnNodeMessage(count: number): string {
  const cards = counted(count, 'saved resource is', 'saved resources are');
  return `${cards} no longer on this node. They are still in your library.`;
}

const NO_SAVED_LIST: EmptyStateProps = {
  title: 'No list of saved resources on this node',
  message:
    'This node does not keep a list of what it saved. Saving still works: Saved on a resource links to its item in your library.',
};

const NOTHING_SAVED: EmptyStateProps = {
  title: 'Nothing saved yet',
  message: 'Save a resource to add it to your library. It shows here, with a link to its item in your library.',
  action: <AppLink to={routes.search}>Search for resources</AppLink>,
};

function emptySaved({ result, notOnNode }: FetchedResources): EmptyStateProps | null {
  return result.total === 0 && notOnNode === 0 ? NOTHING_SAVED : null;
}

function isPastSavedList(result: SearchResult): boolean {
  return result.total > 0 && result.resources.length === 0;
}

export function SavedSection() {
  const [params] = useSearchParams();
  const page = pageOf(params);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const query = useSavedResources(page, SAVED_ROWS);

  const pathOf = (target: number) => myLibraryPath('saved', target);

  const savedList = ({ result, notOnNode }: FetchedResources) => (
    <>
      <StatusLine ref={statusRef}>{counted(result.total, 'resource', 'resources')} saved</StatusLine>
      {notOnNode > 0 && <Typography variant="body2">{notOnNodeMessage(notOnNode)}</Typography>}
      {isPastSavedList(result) ? (
        <NoResources page={page} pageCount={result.pageCount} pathOf={pathOf} />
      ) : (
        <ResourceList result={result} titleAs="h3" />
      )}
      <Pagination
        label="Pages of saved resources"
        page={result.page}
        pageCount={result.pageCount}
        pathOf={pathOf}
        onNavigate={() => statusRef.current?.focus()}
      />
    </>
  );

  return (
    <Stack spacing={4}>
      <QueryStates
        query={query}
        onRetry={() => void query.refetch()}
        loading={<LoadingRows title="Loading your saved resources…" rows={LOADING_ROWS} lines={2} />}
        failedTitle="Your saved resources could not be loaded"
        noDatabase={NO_SAVED_LIST}
        empty={emptySaved}
      >
        {savedList}
      </QueryStates>
    </Stack>
  );
}
