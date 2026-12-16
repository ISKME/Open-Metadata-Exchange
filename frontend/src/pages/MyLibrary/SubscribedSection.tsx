import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { visuallyHidden } from '@mui/utils';
import { useEffect, useRef } from 'react';
import { loadErrorMessage } from '@/api';
import { ChannelLogo, ChannelRow, displayName, useChannels } from '@/entities/channel';
import {
  isNoDatabase,
  NO_DATABASE_MESSAGE,
  SubscribeButton,
  subscribedRows,
  subscribedSummary,
  useSubscriptions,
  type SubscribedRow,
} from '@/features/SubscribeChannel';
import { routes } from '@/shared/config/routes';
import { AppLink, EmptyState, ErrorState, ListRow, LoadingRows, RowList } from '@/shared/ui';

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

export function SubscribedSection() {
  const subscriptions = useSubscriptions();
  const channels = useChannels();
  const statusRef = useFocusWhenFewer(subscriptions.data?.length);
  const retry = () => {
    void subscriptions.refetch();
    void channels.refetch();
  };

  if (subscriptions.isPending || (channels.isPending && !channels.isError)) {
    return <LoadingRows title="Loading your subscriptions…" rows={LOADING_ROWS} lines={1} />;
  }
  if (!subscriptions.data) {
    if (isNoDatabase(subscriptions.error)) {
      return <EmptyState title="Subscriptions are off on this node" message={NO_DATABASE_MESSAGE} />;
    }
    return (
      <ErrorState
        title="Your subscriptions could not be loaded"
        message={loadErrorMessage(subscriptions.error)}
        onRetry={retry}
      />
    );
  }

  const count = subscriptions.data.length;
  return (
    <Stack spacing={4}>
      {(subscriptions.isError || channels.isError) && (
        <ErrorState
          title="The list could not be refreshed"
          message={loadErrorMessage(subscriptions.error ?? channels.error)}
          onRetry={retry}
        />
      )}
      <Typography
        ref={statusRef}
        role="status"
        tabIndex={-1}
        variant="body2"
        color="text.secondary"
        sx={count === 0 ? visuallyHidden : undefined}
      >
        {subscribedSummary(count)}
      </Typography>
      {count === 0 ? (
        <EmptyState
          title="No subscriptions yet"
          message="Subscribe to a channel to see its newest resources on your home page. Nothing goes into your library until you save it."
          action={<AppLink to={routes.explore}>Explore channels</AppLink>}
        />
      ) : (
        <RowList>
          {subscribedRows(subscriptions.data, channels.data).map((row) => (
            <li key={row.kind === 'listed' ? row.channel.slug : row.subscription.slug}>
              <SubscriptionRow row={row} />
            </li>
          ))}
        </RowList>
      )}
    </Stack>
  );
}
