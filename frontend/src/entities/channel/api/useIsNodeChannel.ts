import { isNodeChannel } from '../model/channel';
import { useNodeLibrary } from './useChannels';

export function useIsNodeChannel(slug: string): boolean {
  const { data } = useNodeLibrary();
  return isNodeChannel(slug, data);
}
