import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import type { LinkProps } from 'react-router';
import { focusRing, transition } from '@/shared/theme';
import { AppLink } from '../AppLink/AppLink';
import type { CardHeading } from '../Card/Card';

export interface ListRowProps {
  tile: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}

const ROW_LINK = 'data-row-link';

export function ListRow({ tile, action, children }: ListRowProps) {
  return (
    <Box
      component="article"
      sx={(theme) => ({
        position: 'relative',
        transition: transition(['background-color']),
        '&:hover': { backgroundColor: theme.palette.ome.surfaceMuted },
        // Above the link of the row that covers it, so they keep their own target
        [`& a:not([${ROW_LINK}]), & button`]: { position: 'relative', zIndex: 1 },
        display: 'grid',
        gridTemplateColumns: { xs: 'auto minmax(0, 1fr)', sm: 'auto minmax(0, 1fr) auto' },
        columnGap: 4,
        rowGap: 3,
        alignItems: 'start',
        padding: 4,
      })}
    >
      {tile}
      <Stack spacing={1}>{children}</Stack>
      {action && <Box sx={{ gridColumn: { xs: 2, sm: 3 }, alignSelf: { sm: 'center' } }}>{action}</Box>}
    </Box>
  );
}

export interface RowTitleProps {
  to: string;
  titleAs: CardHeading;
  children: string;
  linkState?: LinkProps['state'];
}

export function RowTitle({ to, titleAs, children, linkState }: RowTitleProps) {
  return (
    <Typography variant="h3" component={titleAs} sx={{ overflowWrap: 'anywhere' }}>
      <AppLink
        to={to}
        state={linkState}
        underline="hover"
        {...{ [ROW_LINK]: '' }}
        sx={{
          color: 'text.primary',
          '&::after': { content: '""', position: 'absolute', inset: 0 },
          '&:focus-visible': { outline: 'none' },
          '&:focus-visible::after': { ...focusRing, outlineOffset: -2 },
        }}
      >
        {children}
      </AppLink>
    </Typography>
  );
}
