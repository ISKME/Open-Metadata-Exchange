import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { channelPath } from '@/shared/config/routes';
import { AppLink, Card, type CardHeading } from '@/shared/ui';
import { displayName, resourceCount, type Channel } from '../model/channel';
import { ChannelLogo } from './ChannelLogo';

export interface ChannelCardProps {
  channel: Channel;
  titleAs?: CardHeading;
}

export function ChannelCard({ channel, titleAs = 'h2' }: ChannelCardProps) {
  return (
    <Card
      component="article"
      sx={{
        position: 'relative',
        blockSize: '100%',
        display: 'flex',
        gap: 4,
        alignItems: 'flex-start',
        '&:hover': { borderColor: 'text.secondary' },
      }}
    >
      <ChannelLogo channel={channel} />
      <Stack spacing={1} sx={{ minInlineSize: 0 }}>
        <Typography variant="h3" component={titleAs} sx={{ overflowWrap: 'anywhere' }}>
          <AppLink
            to={channelPath(channel.slug)}
            sx={{ '&::after': { content: '""', position: 'absolute', inset: 0 } }}
          >
            {displayName(channel)}
          </AppLink>
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {resourceCount(channel.numCollections)}
        </Typography>
      </Stack>
    </Card>
  );
}
