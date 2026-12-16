import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { loadErrorMessage } from '@/api';
import { ChannelCard, channelCount, useChannels } from '@/entities/channel';
import { CardList, EmptyState, ErrorState, LoadingState, type CardHeading } from '@/shared/ui';

export interface ChannelListProps {
  limit?: number;
  withCount?: boolean;
  titleAs?: CardHeading;
}

export function ChannelList({ limit, withCount = false, titleAs }: ChannelListProps) {
  const { data: channels, isPending, isError, error, refetch } = useChannels();
  const retry = () => void refetch();

  if (isPending) return <LoadingState title="Loading channels…" />;
  if (!channels) {
    return <ErrorState title="The channels could not be loaded" message={loadErrorMessage(error)} onRetry={retry} />;
  }
  if (channels.length === 0) {
    return (
      <EmptyState
        title="No channels yet"
        message="When a library shares a channel on the exchange, it shows up here."
      />
    );
  }
  return (
    <Stack spacing={4}>
      {isError && (
        <ErrorState title="The list could not be refreshed" message={loadErrorMessage(error)} onRetry={retry} />
      )}
      {withCount && (
        <Typography variant="body2" color="text.secondary">
          {channelCount(channels.length)}
        </Typography>
      )}
      <CardList inColumns>
        {channels.slice(0, limit).map((channel) => (
          <li key={channel.slug}>
            <ChannelCard channel={channel} titleAs={titleAs} />
          </li>
        ))}
      </CardList>
    </Stack>
  );
}
