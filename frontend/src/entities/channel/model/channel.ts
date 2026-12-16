import type { Schemas } from '@/api';
import { libraryPath } from '@/shared/config/routes';
import { counted, shortDate } from '@/shared/lib';
import { tile } from '@/shared/theme/tokens';

export type Channel = Schemas['ChannelSummaryData'];
type ExploreItem = Schemas['ExploreSection']['data'][number];

const CHANNEL_SECTION = 'Microsites';

function isChannel(item: ExploreItem): item is Channel {
  return 'slug' in item;
}

export interface NodeLibrary {
  name: string;
  channel: string;
}

export function nodeLibraryOf(summary: Schemas['ExploreSummary']): NodeLibrary {
  const channel = summary.clientInfo.slug.trim();
  if (!channel) throw new Error('The Explore answer names no channel for the library of this node');
  return { name: summary.clientInfo.name, channel };
}

export function isNodeChannel(slug: string, node: NodeLibrary | undefined): boolean {
  return slug === node?.channel;
}

export function channelsOf(summary: Schemas['ExploreSummary']): Channel[] {
  const section = summary.sections.find(({ type }) => type === CHANNEL_SECTION);
  if (!section) throw new Error(`The Explore answer has no ${CHANNEL_SECTION} section`);
  if (!section.data.every(isChannel))
    throw new Error(`The ${CHANNEL_SECTION} section holds items that are not channels`);
  return section.data;
}

export function withSubscribed(channels: Channel[], slug: string, subscribed: boolean): Channel[] {
  return channels.map((channel) => (channel.slug === slug ? { ...channel, subscribed } : channel));
}

export function resourceCount(count: number): string {
  if (count === 0) return 'No resources yet';
  return counted(count, 'resource', 'resources');
}

export function channelCount(count: number): string {
  return counted(count, 'channel', 'channels');
}

export function channelMeta(channel: Channel): string {
  const parts = [resourceCount(channel.numCollections)];
  if (channel.numCollections > 0) parts.push(`updated ${shortDate(channel.lastModified)}`);
  return parts.join(' · ');
}

export function hasLibrary(channel: Channel): boolean {
  return channel.library.trim() !== '';
}

export function libraryCrumb(channel: Channel | undefined): { label: string; to: string } | null {
  if (!channel || !hasLibrary(channel)) return null;
  return { label: channel.library, to: libraryPath(channel.library) };
}

export function displayName({ name, slug }: Pick<Channel, 'name' | 'slug'>): string {
  return name.replace(/\s*https?:\/\/\S+/g, '').trim() || slug;
}

export function initials(slug: string): string {
  const name = slug.slice(slug.lastIndexOf('.') + 1);
  const [first = '', second] = name.split(/[_-]+/).filter(Boolean);
  if (!second) return first.slice(0, 2).toUpperCase();
  return (first.charAt(0) + second.charAt(0)).toUpperCase();
}

export function tileOf(slug: string): (typeof tile)[number] {
  const sum = [...slug].reduce((total, character) => total + character.charCodeAt(0), 0);
  return tile[sum % tile.length] ?? tile[0];
}
