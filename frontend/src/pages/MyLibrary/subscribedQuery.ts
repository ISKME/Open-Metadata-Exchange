import type { Channel } from '@/entities/channel';
import type { Subscription } from '@/features/SubscribeChannel';
import type { QueryView } from '@/shared/ui';

export interface Subscribed {
  subscriptions: Subscription[];
  channels: Channel[] | undefined;
}

// The section waits for the first answer of the channel list. When that list fails, the
// subscriptions still show without the names and logos of their channels, below the error.
export function subscribedQuery(
  subscriptions: QueryView<Subscription[]>,
  channels: QueryView<Channel[]>,
): QueryView<Subscribed> {
  return {
    data: subscriptions.data && { subscriptions: subscriptions.data, channels: channels.data },
    isPending: subscriptions.isPending || channels.isPending,
    isError: subscriptions.isError || channels.isError,
    error: subscriptions.error ?? channels.error,
  };
}
