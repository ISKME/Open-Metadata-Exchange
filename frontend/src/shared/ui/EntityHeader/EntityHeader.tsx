import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';

export interface EntityHeaderProps {
  kind: string;
  title: string;
  meta: string;
  tile: ReactNode;
  action?: ReactNode;
}

export function EntityHeader({ kind, title, meta, tile, action }: EntityHeaderProps) {
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', sm: 'auto minmax(0, 1fr) auto' },
        gap: 4,
        alignItems: 'center',
        padding: { xs: 4, sm: 5 },
        border: 1,
        borderColor: 'divider',
        borderRadius: 2,
        backgroundColor: 'background.paper',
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
      {action}
    </Box>
  );
}
