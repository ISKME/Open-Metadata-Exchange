import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import { useId, useState, type ReactNode } from 'react';
import { Button } from '../Button/Button';

export interface FilterPanelProps {
  activeCount: number;
  children: ReactNode;
}

function filterButtonLabel(activeCount: number, open: boolean): string {
  if (open) return 'Hide filters';
  return activeCount > 0 ? `Filters (${activeCount})` : 'Filters';
}

export function FilterPanel({ activeCount, children }: FilterPanelProps) {
  const id = useId();
  const [open, setOpen] = useState(false);

  return (
    <Stack spacing={4} useFlexGap>
      <Box sx={{ display: { md: 'none' } }}>
        <Button variant="secondary" fullWidth aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          {filterButtonLabel(activeCount, open)}
        </Button>
      </Box>
      <Box id={id} sx={{ display: { xs: open ? 'block' : 'none', md: 'block' } }}>
        {children}
      </Box>
    </Stack>
  );
}
