import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { displayName, useIsNodeChannel, type Channel } from '@/entities/channel';
import { Button } from '@/shared/ui';

export function SubscribeButton({ channel }: { channel: Pick<Channel, 'name' | 'slug'> }) {
  const [asked, setAsked] = useState(false);
  if (useIsNodeChannel(channel.slug)) return null;
  return (
    <Stack spacing={1} sx={{ alignItems: { xs: 'flex-start', sm: 'flex-end' } }}>
      <Button variant="secondary" onClick={() => setAsked(true)} aria-label={`Subscribe to ${displayName(channel)}`}>
        Subscribe
      </Button>
      <Typography role="status" variant="body2" color="text.secondary" sx={{ maxInlineSize: '24ch' }}>
        {asked ? 'Subscribing comes in a next version of OME.' : ''}
      </Typography>
    </Stack>
  );
}
