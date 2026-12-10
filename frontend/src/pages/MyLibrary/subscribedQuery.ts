import type { Channel } from '@/entities/channel';
import type { Subscription } from '@/features/SubscribeChannel';
import type { QueryView } from '@/shared/ui';

export interface Subscribed {
  subscriptions: Subscription[];
  channels: Channel[] | undefined;
}

// The list of channels only adds names and logos, so the section shows without it
export function subscribedQuery(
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
