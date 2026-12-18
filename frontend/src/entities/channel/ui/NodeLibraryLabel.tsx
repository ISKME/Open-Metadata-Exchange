import HomeOutlined from '@mui/icons-material/HomeOutlined';
import Typography from '@mui/material/Typography';
import { VisuallyHidden } from '@/shared/ui';

export function NodeLibraryLabel() {
  return (
    <Typography
      component="span"
      variant="body2"
      color="text.secondary"
      sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, whiteSpace: 'nowrap', verticalAlign: 'bottom' }}
    >
      <HomeOutlined aria-hidden fontSize="small" />
      Your library
      <VisuallyHidden>, shared by the library of this node</VisuallyHidden>
    </Typography>
  );
}
