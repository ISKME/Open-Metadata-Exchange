import Stack from '@mui/material/Stack';
import { resourceCount } from '@/entities/channel';
import type { Resource, SearchResult } from '@/entities/resource';
import {
  allResourcesPath,
  isNewSince,
  NO_DATABASE_MESSAGE,
  useSubscribedResources,
  useSubscriptions,
  type Subscription,
} from '@/features/SubscribeChannel';
import { routes } from '@/shared/config/routes';
import { usePreviousVisit } from '@/shared/lib';
import { AppLink, bothQueries, LoadingRows, QueryStates, type EmptyStateProps } from '@/shared/ui';
import { ResourceList } from '@/widgets/ResourceList';

const NOTHING_IMPORTED = 'Nothing goes into your library until you save it.';

const NO_SUBSCRIPTIONS: EmptyStateProps = {
  title: 'No subscriptions yet',
  message: `Subscribe to a channel to see its newest resources here. ${NOTHING_IMPORTED}`,
  action: <AppLink to={routes.explore}>Explore channels</AppLink>,
};

const NO_SUBSCRIBED_RESOURCES: EmptyStateProps = {
  title: 'Your subscriptions have no resources yet',
  message: 'When a channel you subscribe to shares a resource, it shows up here.',
};

function emptySubscribedResources([subscriptions, result]: [Subscription[], SearchResult]): EmptyStateProps | null {
  if (subscriptions.length === 0) return NO_SUBSCRIPTIONS;
  if (result.resources.length === 0) return NO_SUBSCRIBED_RESOURCES;
  return null;
}

export function SubscribedResources({ rows }: { rows: number }) {
  const subscriptions = useSubscriptions();
  const resources = useSubscribedResources(rows);
  const visit = usePreviousVisit();
  const retry = () => {
    void subscriptions.refetch();
    void resources.refetch();
  };

  function newestResources([subscribed, result]: [Subscription[], SearchResult]) {
    const allPath = allResourcesPath(result);
    const since = new Map(subscribed.map(({ slug, since }) => [slug, since]));
    const isNew = (resource: Resource) => {
      const subscribedAt = since.get(resource.channel);
      return subscribedAt !== undefined && isNewSince(resource.timestamp, subscribedAt, visit);
    };
    return (
      <>
        <ResourceList result={result} titleAs="h3" isNew={isNew} />
        {allPath && <AppLink to={allPath}>See all {resourceCount(result.total)}</AppLink>}
      </>
    );
  }

  return (
    <Stack spacing={4}>
      <QueryStates
        query={bothQueries(subscriptions, resources)}
        onRetry={retry}
        loading={<LoadingRows title="Loading the resources of your subscriptions…" rows={rows} lines={3} />}
        failedTitle="The resources of your subscriptions could not be loaded"
        noDatabase={{ title: 'Subscriptions are off on this node', message: NO_DATABASE_MESSAGE }}
        empty={emptySubscribedResources}
      >
        {newestResources}
      </QueryStates>
    </Stack>
  );
}
