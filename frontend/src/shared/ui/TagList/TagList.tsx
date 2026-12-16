import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import { capitalized } from '@/shared/lib';
import { pillHeight, radius } from '@/shared/theme/tokens';

export function TagList({ labels, label }: { labels: string[]; label: string }) {
  if (labels.length === 0) return null;
  return (
    <Box
      component="ul"
      aria-label={label}
      sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, margin: 0, padding: 0, paddingBlockStart: 1, listStyle: 'none' }}
    >
      {labels.map((tag) => (
        <Chip
          key={tag}
          component="li"
          label={capitalized(tag)}
          sx={(theme) => ({
            minBlockSize: pillHeight.tag,
            height: 'auto',
            borderRadius: `${radius.full}px`,
            border: `1px solid ${theme.palette.ome.border}`,
            backgroundColor: theme.palette.ome.surfaceMuted,
            color: theme.palette.ome.textMuted,
            ...theme.typography.body2,
            fontWeight: 500,
            '& .MuiChip-label': { paddingInline: 3 },
          })}
        />
      ))}
    </Box>
  );
}
