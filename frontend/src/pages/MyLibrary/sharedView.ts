import { displayName, hasLibrary, type Channel, type NodeLibrary } from '@/entities/channel';
import type { SearchResult } from '@/entities/resource';

interface SharedChannel {
  channelName: string;
  libraryPage: string | null;
}

export type SharedView =
  | { kind: 'missing' }
  | ({ kind: 'empty' } & SharedChannel)
  | ({ kind: 'listed'; total: number | null } & SharedChannel);

export function sharedViewOf(library: NodeLibrary, result: SearchResult, channels: Channel[] | undefined): SharedView {
  const searched = result.channels.find(({ slug }) => slug === library.channel);
  if (!searched) return { kind: 'missing' };
  const nodeChannel = channels?.find(({ slug }) => slug === library.channel);
  const shared = {
    channelName: displayName(searched),
    libraryPage: nodeChannel && hasLibrary(nodeChannel) ? nodeChannel.library : null,
  };
  if (result.resources.length === 0) return { kind: 'empty', ...shared };
  return { kind: 'listed', total: nodeChannel?.numResources ?? null, ...shared };
}
