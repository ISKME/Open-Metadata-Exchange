import ChevronRight from '@mui/icons-material/ChevronRight';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { AppLink } from '../AppLink/AppLink';

export interface Crumb {
  label: string;
  to: string;
}

export interface BreadcrumbsProps {
  parents: Crumb[];
  current: string;
}

export function Breadcrumbs({ parents, current }: BreadcrumbsProps) {
  return (
    <Box component="nav" aria-label="Breadcrumb">
      <Box
        component="ol"
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 2,
          margin: 0,
          padding: 0,
          listStyle: 'none',
        }}
      >
        {parents.map(({ label, to }) => (
          <Box component="li" key={to} sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <Typography variant="body2" component="span">
              <AppLink to={to}>{label}</AppLink>
            </Typography>
            <ChevronRight aria-hidden fontSize="small" sx={{ color: 'text.secondary' }} />
          </Box>
        ))}
        <li>
          <Typography variant="body2" component="span" aria-current="page" sx={{ overflowWrap: 'anywhere' }}>
            {current}
          </Typography>
        </li>
      </Box>
    </Box>
  );
}
