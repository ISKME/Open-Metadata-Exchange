import Box from '@mui/material/Box';
import { useState } from 'react';
import { radius, tileSize } from '@/shared/theme/tokens';
import { initials, tileOf, type Channel } from '../model/channel';

const tileLook = {
  sm: { radius: radius.md, typography: 'subtitle1' },
  lg: { radius: radius.lg, typography: 'h2' },
} as const;

export interface ChannelLogoProps {
  channel: Pick<Channel, 'slug' | 'logo'>;
  size?: keyof typeof tileSize;
}

export function ChannelLogo({ channel, size = 'sm' }: ChannelLogoProps) {
  const [failedLogo, setFailedLogo] = useState<string | null>(null);
  const { bg, fg } = tileOf(channel.slug);
  const showLogo = Boolean(channel.logo) && channel.logo !== failedLogo;

  return (
    <Box
      aria-hidden
      sx={{
        flexShrink: 0,
        inlineSize: tileSize[size],
        blockSize: tileSize[size],
        borderRadius: `${tileLook[size].radius}px`,
        backgroundColor: bg,
        color: fg,
        display: 'grid',
        placeItems: 'center',
        overflow: 'hidden',
        typography: tileLook[size].typography,
      }}
    >
      {showLogo ? (
        <Box
          component="img"
          src={channel.logo ?? undefined}
          alt=""
          width={tileSize[size]}
          height={tileSize[size]}
          onError={() => setFailedLogo(channel.logo ?? null)}
          sx={{ inlineSize: '100%', blockSize: '100%', objectFit: 'contain' }}
        />
      ) : (
        initials(channel.slug)
      )}
    </Box>
  );
}
