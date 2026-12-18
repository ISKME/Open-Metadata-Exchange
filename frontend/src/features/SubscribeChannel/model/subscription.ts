import type { Schemas } from '@/api';
import { channelCount, type Channel } from '@/entities/channel';
import type { SearchResult } from '@/entities/resource';
import { searchPath } from '@/shared/config/routes';

export type Subscription = Schemas['SubscribedChannel'];

export type SubscribedRow =
  | { kind: 'listed'; channel: Channel }
  | { kind: 'gone'; subscription: Subscription }
  | { kind: 'unknown'; subscription: Subscription };

// Without the channels of the node a row cannot tell a channel that is gone from one that is
// there, so it is unknown and keeps only its name and Unsubscribe.
export function subscribedRows(subscriptions: Subscription[], onNode: Channel[] | undefined): SubscribedRow[] {
  const bySlug = new Map(onNode?.map((channel) => [channel.slug, channel]));
  return subscriptions.map((subscription) => {
    const channel = bySlug.get(subscription.slug);
    if (channel) return { kind: 'listed', channel: { ...channel, subscribed: true } };
    return onNode ? { kind: 'gone', subscription } : { kind: 'unknown', subscription };
  });
}

export function subscribedSummary(count: number): string {
  if (count === 0) return 'Your library subscribes to no channels.';
  return `Your library subscribes to ${channelCount(count)}.`;
}

// The filter comes from the same answer as the total, so a channel without cards, gone from the
// node or the own channel, never becomes a filter that finds nothing.
export function allResourcesPath({ total, resources, channels }: SearchResult): string | null {
  if (total <= resources.length) return null;
  return searchPath({ channels: channels.filter(({ count }) => count > 0).map(({ slug }) => slug) });
}
