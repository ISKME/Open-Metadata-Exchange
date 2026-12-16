import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormGroup from '@mui/material/FormGroup';
import Typography from '@mui/material/Typography';
import { useId, useState } from 'react';
import { displayName } from '@/entities/channel';
import type { ChannelOption } from '@/entities/resource';
import { Button } from '@/shared/ui';

export interface ChannelFilterProps {
  channels: ChannelOption[];
  selected: string[];
  onChange: (selected: string[]) => void;
}

export function toggled(selected: string[], slug: string): string[] {
  return selected.includes(slug) ? selected.filter((other) => other !== slug) : [...selected, slug];
}

export function filterOptions(channels: ChannelOption[], selected: string[]): ChannelOption[] {
  const known = new Set(channels.map(({ slug }) => slug));
  const unknown = selected.filter((slug) => !known.has(slug)).map((slug) => ({ slug, name: '', count: 0 }));
  return [...channels, ...unknown];
}

export function ChannelFilter({ channels, selected, onChange }: ChannelFilterProps) {
  const id = useId();
  const [open, setOpen] = useState(false);

  return (
    <Box>
      <Box sx={{ display: { md: 'none' }, marginBlockEnd: 4 }}>
        <Button variant="secondary" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          {selected.length ? `Filters (${selected.length})` : 'Filters'}
        </Button>
      </Box>
      <Box
        component="fieldset"
        id={id}
        sx={{
          display: { xs: open ? 'block' : 'none', md: 'block' },
          border: 0,
          margin: 0,
          padding: 0,
          minInlineSize: 0,
        }}
      >
        <Typography component="legend" variant="subtitle1" sx={{ marginBlockEnd: 2 }}>
          Channel
        </Typography>
        <FormGroup>
          {filterOptions(channels, selected).map((channel) => (
            <FormControlLabel
              key={channel.slug}
              control={
                <Checkbox
                  checked={selected.includes(channel.slug)}
                  onChange={() => onChange(toggled(selected, channel.slug))}
                />
              }
              label={`${displayName(channel)} (${channel.count})`}
            />
          ))}
        </FormGroup>
      </Box>
    </Box>
  );
}
