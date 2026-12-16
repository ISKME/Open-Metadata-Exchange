import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';

export function TagList({ labels, label }: { labels: string[]; label: string }) {
  if (labels.length === 0) return null;
  return (
    <Box
      component="ul"
      aria-label={label}
      sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, margin: 0, padding: 0, paddingBlockStart: 1, listStyle: 'none' }}
    >
      {labels.map((tag) => (
        <Chip key={tag} component="li" label={tag} size="small" sx={{ backgroundColor: 'ome.surfaceMuted' }} />
      ))}
    </Box>
  );
}
