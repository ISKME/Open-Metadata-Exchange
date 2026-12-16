import Stack from '@mui/material/Stack';
import type { ReactNode } from 'react';
import { loadErrorMessage } from '@/api';
import { ChannelRow, useChannels, type Channel } from '@/entities/channel';
import { SubscribeButton } from '@/features/SubscribeChannel';
import { EmptyState, ErrorState, LoadingRows, RowList, type CardHeading } from '@/shared/ui';

export interface ChannelRowsProps {
  channels: readonly Channel[];
  titleAs?: CardHeading;
  withLibrary?: boolean;
}

export function ChannelRows({ channels, titleAs, withLibrary }: ChannelRowsProps) {
  return (
    <RowList>
      {channels.map((channel) => (
        <li key={channel.slug}>
          <ChannelRow
            channel={channel}
            titleAs={titleAs}
            withLibrary={withLibrary}
            action={<SubscribeButton channel={channel} />}
          />
        </li>
      ))}
    </RowList>
  );
}

export interface ChannelsLoaderProps {
  loadingRows: number;
  children: (channels: Channel[]) => ReactNode;
}

export function ChannelsLoader({ loadingRows, children }: ChannelsLoaderProps) {
  const { data: channels, isPending, isError, error, refetch } = useChannels();
  const retry = () => void refetch();

  if (isPending) return <LoadingRows title="Loading channels…" rows={loadingRows} lines={1} />;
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
      {children(channels)}
    </Stack>
  );
}
