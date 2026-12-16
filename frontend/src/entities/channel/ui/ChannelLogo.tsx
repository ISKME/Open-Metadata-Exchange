import Box from '@mui/material/Box';
import { useState } from 'react';
import { logoSize, radius } from '@/shared/theme/tokens';
import { initials, tileOf, type Channel } from '../model/channel';

export function ChannelLogo({ channel }: { channel: Pick<Channel, 'slug' | 'logo'> }) {
  const [failedLogo, setFailedLogo] = useState<string | null>(null);
  const { bg, fg } = tileOf(channel.slug);
  const showLogo = Boolean(channel.logo) && channel.logo !== failedLogo;

  return (
    <Box
      aria-hidden
      sx={{
        flexShrink: 0,
        inlineSize: logoSize,
        blockSize: logoSize,
        borderRadius: `${radius.md}px`,
        backgroundColor: bg,
        color: fg,
        display: 'grid',
        placeItems: 'center',
        overflow: 'hidden',
        typography: 'subtitle1',
      }}
    >
      {showLogo ? (
        <Box
          component="img"
          src={channel.logo ?? undefined}
          alt=""
          onError={() => setFailedLogo(channel.logo ?? null)}
          sx={{ inlineSize: '100%', blockSize: '100%', objectFit: 'contain' }}
        />
      ) : (
        initials(channel.slug)
      )}
    </Box>
  );
}
