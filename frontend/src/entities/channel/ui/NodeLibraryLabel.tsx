import HomeOutlined from '@mui/icons-material/HomeOutlined';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { visuallyHidden } from '@mui/utils';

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
      <Box component="span" sx={visuallyHidden}>
        , shared by the library of this node
      </Box>
    </Typography>
  );
}
