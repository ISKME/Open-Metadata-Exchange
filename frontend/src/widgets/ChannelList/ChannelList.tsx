import Stack from '@mui/material/Stack';
import type { ReactNode } from 'react';
import { ChannelRow, useChannels, type Channel } from '@/entities/channel';
import { SubscribeButton } from '@/features/SubscribeChannel';
import { LoadingRows, QueryStates, RowList, type EmptyStateProps, type RowHeading } from '@/shared/ui';

export interface ChannelRowsProps {
  channels: readonly Channel[];
  titleAs?: RowHeading;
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

const NO_CHANNELS: EmptyStateProps = {
  title: 'No channels yet',
  message: 'When a library shares a channel on the exchange, it shows up here.',
};

export interface ChannelsLoaderProps {
  loadingRows: number;
  children: (channels: Channel[]) => ReactNode;
}

export function ChannelsLoader({ loadingRows, children }: ChannelsLoaderProps) {
  const query = useChannels();
  return (
    <Stack spacing={4}>
      <QueryStates
        query={query}
        onRetry={() => void query.refetch()}
        loading={<LoadingRows title="Loading channels…" rows={loadingRows} lines={1} />}
        failedTitle="The channels could not be loaded"
        empty={(channels) => (channels.length === 0 ? NO_CHANNELS : null)}
      >
        {children}
      </QueryStates>
    </Stack>
  );
}
