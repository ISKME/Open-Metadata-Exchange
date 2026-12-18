import ChevronRight from '@mui/icons-material/ChevronRight';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { Link as RouterLink } from 'react-router';
import { focusRing } from '@/shared/theme';

export interface TaskLinkProps {
  title: string;
  description: string;
  to: string;
}

export function TaskLink({ title, description, to }: TaskLinkProps) {
  return (
    <Box
      component={RouterLink}
      to={to}
      sx={(theme) => ({
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        paddingBlock: 3,
        paddingInline: 4,
        color: 'text.primary',
        textDecoration: 'none',
        '&:hover': { backgroundColor: theme.palette.ome.surfaceMuted },
        '&:hover .task-title': { textDecoration: 'underline' },
        '&:focus-visible': { ...focusRing, outlineOffset: -2 },
      })}
    >
      <Stack spacing={1} sx={{ flexGrow: 1, minInlineSize: 0 }}>
        <Typography className="task-title" variant="subtitle1" component="span">
          {title}
        </Typography>
        <Typography variant="body2" color="text.secondary" component="span">
          {description}
        </Typography>
      </Stack>
      <ChevronRight aria-hidden sx={{ color: 'text.secondary' }} />
    </Box>
  );
}
