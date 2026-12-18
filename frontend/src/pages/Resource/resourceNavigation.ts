import { channelParents, displayName, exploreCrumb, type Channel } from '@/entities/channel';
import { channelPath, fromSearchOf } from '@/shared/config/routes';
import type { Crumb } from '@/shared/ui';

const UNKNOWN_CHANNEL = 'Channel';

export function channelNameOf(channel: Channel | undefined): string {
  return channel ? displayName(channel) : UNKNOWN_CHANNEL;
}

export function resourceParents(locationState: unknown, slug: string, channel: Channel | undefined): Crumb[] {
  const fromSearch = fromSearchOf(locationState);
  const first = fromSearch ? { label: 'Search results', to: fromSearch } : exploreCrumb;
  return [...channelParents(channel, first), { label: channelNameOf(channel), to: channelPath(slug) }];
}

export function otherResourcesLabel(channel: Channel | undefined): string {
  if (!channel) return 'See the other resources of this channel';
  return `See the other resources of ${displayName(channel)}`;
}
