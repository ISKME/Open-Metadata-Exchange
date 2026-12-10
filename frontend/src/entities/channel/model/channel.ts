import type { Schemas } from '@/api';
import { libraryPath, routes } from '@/shared/config/routes';
import { counted, shortDate } from '@/shared/lib';
import { tile } from '@/shared/theme/tokens';
import type { Crumb } from '@/shared/ui';

export type Channel = Schemas['ChannelSummaryData'];

const CHANNEL_SECTION = 'channels';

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
  const parts = [resourceCount(channel.numResources)];
  if (channel.numResources > 0) parts.push(`updated ${shortDate(channel.lastModified)}`);
  return parts.join(' · ');
}

export function hasLibrary(channel: Channel): boolean {
  return channel.library.trim() !== '';
}

export const exploreCrumb: Crumb = { label: 'Explore', to: routes.explore };

export function libraryCrumb(channel: Channel | undefined): Crumb | null {
  if (!channel || !hasLibrary(channel)) return null;
  return { label: channel.library, to: libraryPath(channel.library) };
}

// The way back to a channel: where the reader came from, then the library of the channel when it has one
export function channelParents(channel: Channel | undefined, first: Crumb = exploreCrumb): Crumb[] {
  const library = libraryCrumb(channel);
  return library ? [first, library] : [first];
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
