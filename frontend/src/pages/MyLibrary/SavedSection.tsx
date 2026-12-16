import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useRef } from 'react';
import { useSearchParams } from 'react-router';
import { isNoDatabase, loadErrorMessage } from '@/api';
import { useSavedResources } from '@/features/SaveResource';
import { myLibraryPath, pageOf, routes } from '@/shared/config/routes';
import { counted } from '@/shared/lib';
import { AppLink, EmptyState, ErrorState, LoadingRows, Pagination } from '@/shared/ui';
import { ResourceList } from '@/widgets/ResourceList';

const SAVED_ROWS = 10;
const LOADING_ROWS = 3;

function notOnNodeMessage(count: number): string {
  const cards = counted(count, 'saved resource is', 'saved resources are');
  return `${cards} no longer on this node. They are still in your library.`;
}

export function SavedSection() {
  const [params] = useSearchParams();
  const page = pageOf(params);
  const statusRef = useRef<HTMLElement>(null);
  const { data, isPending, isError, error, refetch } = useSavedResources(page, SAVED_ROWS);
  const retry = () => void refetch();

  if (isPending) return <LoadingRows title="Loading your saved resources…" rows={LOADING_ROWS} lines={2} />;
  if (!data) {
    if (isNoDatabase(error)) {
      return (
        <EmptyState
          title="No list of saved resources on this node"
          message="This node does not keep a list of what it saved. Saving still works: Saved on a resource links to its item in your library."
        />
      );
    }
    return (
      <ErrorState title="Your saved resources could not be loaded" message={loadErrorMessage(error)} onRetry={retry} />
    );
  }
  const { result, notOnNode } = data;
  if (result.total === 0 && notOnNode === 0) {
    return (
      <EmptyState
        title="Nothing saved yet"
        message="Save a resource to add it to your library. It shows here, with a link to its item in your library."
        action={<AppLink to={routes.search}>Search for resources</AppLink>}
      />
    );
  }
  return (
    <Stack spacing={4}>
      {isError && (
        <ErrorState title="The list could not be refreshed" message={loadErrorMessage(error)} onRetry={retry} />
      )}
      <Typography ref={statusRef} role="status" tabIndex={-1} variant="body2" color="text.secondary">
        {counted(result.total, 'resource', 'resources')} saved
      </Typography>
      {notOnNode > 0 && <Typography variant="body2">{notOnNodeMessage(notOnNode)}</Typography>}
      <ResourceList result={result} titleAs="h3" />
      <Pagination
        label="Pages of saved resources"
        page={result.page}
        pageCount={result.pageCount}
        pathOf={(target) => myLibraryPath('saved', target)}
        onNavigate={() => statusRef.current?.focus()}
      />
    </Stack>
  );
}
