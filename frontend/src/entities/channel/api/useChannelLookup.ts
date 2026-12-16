import { useEffect, useState } from 'react';
import type { Channel } from '../model/channel';
import { lookUpInList } from '../model/listLookup';
import { useChannels } from './useChannels';

export function useChannelLookup<Found extends object>(find: (channels: Channel[]) => Found | null) {
  const { data: channels, dataUpdatedAt, isFetching, isError, error, refetch } = useChannels();
  const [openedAt] = useState(Date.now);
  const isFresh = dataUpdatedAt >= openedAt;
  const lookup = lookUpInList(channels, find, { isFetching, isError, error, isFresh });
  const mayBeNewer = lookup.kind === 'loading' && !isFetching && !isError && Boolean(channels);
  useEffect(() => {
    if (mayBeNewer) void refetch();
  }, [mayBeNewer, refetch]);
  return { lookup, refetch };
}
