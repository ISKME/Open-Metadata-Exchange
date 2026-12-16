import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import type { LinkProps } from 'react-router';
import { AppLink } from '../AppLink/AppLink';
import type { CardHeading } from '../Card/Card';

export interface ListRowProps {
  tile: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}

export function ListRow({ tile, action, children }: ListRowProps) {
  return (
    <Box
      component="article"
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: 'auto minmax(0, 1fr)', sm: 'auto minmax(0, 1fr) auto' },
        columnGap: 4,
        rowGap: 3,
        alignItems: 'start',
        padding: 4,
      }}
    >
      {tile}
      <Stack spacing={1}>{children}</Stack>
      {action && <Box sx={{ gridColumn: { xs: 2, sm: 3 } }}>{action}</Box>}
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
      <AppLink to={to} state={linkState} underline="hover" sx={{ color: 'text.primary' }}>
        {children}
      </AppLink>
    </Typography>
  );
}
