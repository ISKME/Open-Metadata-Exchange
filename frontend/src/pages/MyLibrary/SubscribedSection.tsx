import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useEffect, useRef } from 'react';
import { ChannelLogo, ChannelRow, displayName, useChannels, type Channel } from '@/entities/channel';
import {
  NO_DATABASE_MESSAGE,
  SubscribeButton,
  subscribedRows,
  subscribedSummary,
  useSubscriptions,
  type SubscribedRow,
  type Subscription,
} from '@/features/SubscribeChannel';
import { routes } from '@/shared/config/routes';
import {
  AppLink,
  EmptyState,
  ListRow,
  LoadingRows,
  QueryStates,
  RowList,
  visuallyHiddenSx,
  type QueryView,
} from '@/shared/ui';

const LOADING_ROWS = 3;

// Unsubscribing removes the row with the focused button. The focus then moves to the line that
// gives the new count, so it does not fall back to the start of the page and a screen reader
// says what changed.
function useFocusWhenFewer(count: number | undefined) {
  const statusRef = useRef<HTMLElement>(null);
  const previousRef = useRef(count);
  useEffect(() => {
    if (count !== undefined && previousRef.current !== undefined && count < previousRef.current) {
      statusRef.current?.focus();
    }
    previousRef.current = count;
  }, [count]);
  return statusRef;
}

function SubscriptionRow({ row }: { row: SubscribedRow }) {
  if (row.kind === 'listed') {
    return (
      <ChannelRow channel={row.channel} titleAs="h3" withLibrary action={<SubscribeButton channel={row.channel} />} />
    );
  }
  const { slug, name } = row.subscription;
  const channel = { slug, name, subscribed: true };
  return (
    <ListRow tile={<ChannelLogo channel={{ slug, logo: null }} />} action={<SubscribeButton channel={channel} />}>
      <Typography variant="h3" component="h3" sx={{ overflowWrap: 'anywhere' }}>
        {displayName(channel)}
      </Typography>
      {row.kind === 'gone' && (
        <Typography variant="body2" color="text.secondary">
          No longer on this node
        </Typography>
      )}
    </ListRow>
  );
}

interface Subscribed {
  subscriptions: Subscription[];
  channels: Channel[] | undefined;
}

// The list of channels only adds names and logos, so the section shows without it
function subscribedQuery(
  subscriptions: QueryView<Subscription[]>,
  channels: QueryView<Channel[]>,
): QueryView<Subscribed> {
  return {
    data: subscriptions.data && { subscriptions: subscriptions.data, channels: channels.data },
    isPending: subscriptions.isPending || (channels.isPending && !channels.isError),
    isError: subscriptions.isError || channels.isError,
    error: subscriptions.error ?? channels.error,
  };
}

export function SubscribedSection() {
  const subscriptions = useSubscriptions();
  const channels = useChannels();
  const statusRef = useFocusWhenFewer(subscriptions.data?.length);
  const retry = () => {
    void subscriptions.refetch();
    void channels.refetch();
  };

  const subscribedList = ({ subscriptions: subscribed, channels: onNode }: Subscribed) => (
    <>
      <Typography
        ref={statusRef}
        role="status"
        tabIndex={-1}
        variant="body2"
        color="text.secondary"
        sx={subscribed.length === 0 ? visuallyHiddenSx : undefined}
      >
        {subscribedSummary(subscribed.length)}
      </Typography>
      {subscribed.length === 0 ? (
        <EmptyState
          title="No subscriptions yet"
          message="Subscribe to a channel to see its newest resources on your home page. Nothing goes into your library until you save it."
          action={<AppLink to={routes.explore}>Explore channels</AppLink>}
        />
      ) : (
        <RowList>
          {subscribedRows(subscribed, onNode).map((row) => (
            <li key={row.kind === 'listed' ? row.channel.slug : row.subscription.slug}>
              <SubscriptionRow row={row} />
            </li>
          ))}
        </RowList>
      )}
    </>
  );

  return (
    <Stack spacing={4}>
      <QueryStates
        query={subscribedQuery(subscriptions, channels)}
        onRetry={retry}
        loading={<LoadingRows title="Loading your subscriptions…" rows={LOADING_ROWS} lines={1} />}
        failedTitle="Your subscriptions could not be loaded"
        noDatabase={{ title: 'Subscriptions are off on this node', message: NO_DATABASE_MESSAGE }}
      >
        {subscribedList}
      </QueryStates>
    </Stack>
  );
}
