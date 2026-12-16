import Stack from '@mui/material/Stack';
import { loadErrorMessage } from '@/api';
import { resourceCount } from '@/entities/channel';
import type { Resource } from '@/entities/resource';
import {
  allResourcesPath,
  isNewSince,
  isNoDatabase,
  NO_DATABASE_MESSAGE,
  useSubscribedResources,
  useSubscriptions,
} from '@/features/SubscribeChannel';
import { routes } from '@/shared/config/routes';
import { usePreviousVisit } from '@/shared/lib';
import { AppLink, EmptyState, ErrorState, LoadingRows } from '@/shared/ui';
import { ResourceList } from '@/widgets/ResourceList';

const NOTHING_IMPORTED = 'Nothing goes into your library until you save it.';

export function SubscribedResources({ rows }: { rows: number }) {
  const subscriptions = useSubscriptions();
  const resources = useSubscribedResources(rows);
  const visit = usePreviousVisit();
  const retry = () => {
    void subscriptions.refetch();
    void resources.refetch();
  };

  if (subscriptions.isPending || resources.isPending) {
    return <LoadingRows title="Loading the resources of your subscriptions…" rows={rows} lines={3} />;
  }
  if (!subscriptions.data || !resources.data) {
    if (isNoDatabase(subscriptions.error ?? resources.error)) {
      return <EmptyState title="Subscriptions are off on this node" message={NO_DATABASE_MESSAGE} />;
    }
    return (
      <ErrorState
        title="The resources of your subscriptions could not be loaded"
        message={loadErrorMessage(subscriptions.error ?? resources.error)}
        onRetry={retry}
      />
    );
  }
  if (subscriptions.data.length === 0) {
    return (
      <EmptyState
        title="No subscriptions yet"
        message={`Subscribe to a channel to see its newest resources here. ${NOTHING_IMPORTED}`}
        action={<AppLink to={routes.explore}>Explore channels</AppLink>}
      />
    );
  }
  if (resources.data.resources.length === 0) {
    return (
      <EmptyState
        title="Your subscriptions have no resources yet"
        message="When a channel you subscribe to shares a resource, it shows up here."
      />
    );
  }

  const allPath = allResourcesPath(resources.data);
  const since = new Map(subscriptions.data.map(({ slug, since }) => [slug, since]));
  const isNew = (resource: Resource) => {
    const subscribedAt = since.get(resource.channel);
    return subscribedAt !== undefined && isNewSince(resource.timestamp, subscribedAt, visit);
  };
  return (
    <Stack spacing={4}>
      {(subscriptions.isError || resources.isError) && (
        <ErrorState
          title="The list could not be refreshed"
          message={loadErrorMessage(subscriptions.error ?? resources.error)}
          onRetry={retry}
        />
      )}
      <ResourceList result={resources.data} titleAs="h3" isNew={isNew} />
      {allPath && <AppLink to={allPath}>See all {resourceCount(resources.data.total)}</AppLink>}
    </Stack>
  );
}
