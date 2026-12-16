import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import { useId, useState, type ReactNode } from 'react';
import { Button } from '../Button/Button';
import { Collapsible } from '../Collapsible/Collapsible';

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
    <Stack>
      <Box sx={{ display: { md: 'none' } }}>
        <Button variant="secondary" fullWidth aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          {filterButtonLabel(activeCount, open)}
        </Button>
      </Box>
      <Collapsible id={id} open={open} closesBelow="md">
        <Box sx={{ paddingBlockStart: { xs: 4, md: 0 } }}>{children}</Box>
      </Collapsible>
    </Stack>
  );
}
