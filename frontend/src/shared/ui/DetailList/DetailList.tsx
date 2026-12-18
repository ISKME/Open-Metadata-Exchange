import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';

export interface Detail {
  term: string;
  value: ReactNode;
}

export function DetailList({ details }: { details: Detail[] }) {
  return (
    <Box
      component="dl"
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: 'minmax(0, 2fr) minmax(0, 3fr)', sm: '10rem minmax(0, 1fr)' },
        margin: 0,
        '& dt, & dd': {
          margin: 0,
          paddingBlock: 2,
          borderBlockEnd: (theme) => `1px solid ${theme.palette.divider}`,
        },
        '& dd': { paddingInlineStart: 4, overflowWrap: 'anywhere' },
      }}
    >
      {details.map(({ term, value }) => (
        <Box key={term} sx={{ display: 'contents' }}>
          <Typography component="dt" variant="body2" color="text.secondary">
            {term}
          </Typography>
          <Typography component="dd" variant="body1">
            {value}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}
