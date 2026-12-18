import { libraryPath } from '@/shared/config/routes';
import { AppLink } from '@/shared/ui';
import { channelMeta, hasLibrary, type Channel } from '../model/channel';

export interface ChannelMetaProps {
  channel: Channel;
  withLibrary: boolean;
}

export function ChannelMeta({ channel, withLibrary }: ChannelMetaProps) {
  const details = channelMeta(channel);
  if (!withLibrary || !hasLibrary(channel)) return details;
  return (
    <>
      by <AppLink to={libraryPath(channel.library)}>{channel.library}</AppLink> · {details}
    </>
  );
}
