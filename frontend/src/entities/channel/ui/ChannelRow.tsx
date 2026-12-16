import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import { channelPath } from '@/shared/config/routes';
import { ListRow, RowTitle, type CardHeading } from '@/shared/ui';
import { channelMeta, displayName, type Channel } from '../model/channel';
import { ChannelLogo } from './ChannelLogo';

export interface ChannelRowProps {
  channel: Channel;
  titleAs?: CardHeading;
  withLibrary?: boolean;
  action?: ReactNode;
}

export function ChannelRow({ channel, titleAs = 'h2', withLibrary = false, action }: ChannelRowProps) {
  return (
    <ListRow tile={<ChannelLogo channel={channel} />} action={action}>
      <RowTitle to={channelPath(channel.slug)} titleAs={titleAs}>
        {displayName(channel)}
      </RowTitle>
      <Typography variant="body2" color="text.secondary">
        {channelMeta(channel, { withLibrary })}
      </Typography>
    </ListRow>
  );
}
