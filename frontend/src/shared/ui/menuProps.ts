import Fade from '@mui/material/Fade';
import type { MenuProps } from '@mui/material/Menu';
import { keyframes } from '@mui/material/styles';
import { motion } from '@/shared/theme/tokens';

const rise = keyframes`
  from { transform: translateY(-4px) scale(0.98); }
  to { transform: none; }
`;

export const menuProps: Partial<MenuProps> = {
  // In the app and not at the end of the body: in a CMS page the body is outside the styles of OME, and
  // outside a landmark a screen reader user does not find the menu
  disablePortal: true,
  anchorOrigin: { vertical: 'bottom', horizontal: 'left' },
  transformOrigin: { vertical: 'top', horizontal: 'left' },
  slots: { transition: Fade },
  transitionDuration: { enter: motion.base, exit: motion.fast },
  slotProps: {
    paper: {
      sx: (theme) => ({
        marginBlockStart: 1,
        border: `1px solid ${theme.palette.ome.border}`,
        boxShadow: theme.shadows[4],
        transformOrigin: 'top',
        animation: `${rise} ${motion.base}ms ${motion.easing}`,
      }),
    },
  },
};
