import Box from '@mui/material/Box';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { visuallyHidden } from '@mui/utils';
import type { ReactNode } from 'react';
import { panelSx } from '../panelSx';

const SKELETON_HEIGHT = 128;

export interface EntityHeaderProps {
  kind: string;
  title: string;
  meta: ReactNode;
  tile: ReactNode;
  action?: ReactNode;
}

export function EntityHeader({ kind, title, meta, tile, action }: EntityHeaderProps) {
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', sm: 'auto minmax(0, 1fr)', md: 'auto minmax(0, 1fr) auto' },
        gap: 4,
        alignItems: 'center',
        ...panelSx,
      }}
    >
      {tile}
      <Stack spacing={1}>
        <Typography variant="overline" component="p" color="text.secondary">
          {kind}
        </Typography>
        <Typography variant="h1" sx={{ overflowWrap: 'anywhere' }}>
          {title}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {meta}
        </Typography>
      </Stack>
      {action && <Box sx={{ gridColumn: { sm: '1 / -1', md: 'auto' } }}>{action}</Box>}
    </Box>
  );
}

export function EntityHeaderSkeleton({ kind }: { kind: string }) {
  return (
    <div>
      <Typography variant="h1" sx={visuallyHidden}>
        {kind}
      </Typography>
      <Skeleton variant="rounded" height={SKELETON_HEIGHT} aria-hidden />
    </div>
  );
}
