import Box from '@mui/material/Box';
import { keyframes } from '@mui/material/styles';
import { motion, radius } from '@/shared/theme/tokens';

const BOX_SIZE = 20;
const BORDER_WIDTH = 2;
const CHECK_PATH = 'M5.5 10l3 3 6-6';
const CHECK_LENGTH = 13;
const CHECK_STROKE = 2.4;

const fill = keyframes`
  from { transform: scale(0.7); }
  to { transform: scale(1); }
`;

const draw = keyframes`
  from { stroke-dashoffset: ${CHECK_LENGTH}; }
  to { stroke-dashoffset: 0; }
`;

export function CheckboxIcon({ checked }: { checked: boolean }) {
  return (
    <Box
      component="span"
      sx={(theme) => ({
        position: 'relative',
        display: 'block',
        flexShrink: 0,
        boxSizing: 'border-box',
        inlineSize: BOX_SIZE,
        blockSize: BOX_SIZE,
        borderRadius: `${radius.sm}px`,
        border: `${BORDER_WIDTH}px solid ${checked ? theme.palette.ome.brand : theme.palette.ome.borderStrong}`,
        backgroundColor: checked ? theme.palette.ome.brand : theme.palette.ome.surface,
        animation: checked ? `${fill} ${motion.base}ms ${motion.easing}` : 'none',
      })}
    >
      {checked && (
        <Box
          component="svg"
          viewBox="0 0 20 20"
          aria-hidden
          sx={{ position: 'absolute', inset: -BORDER_WIDTH, inlineSize: BOX_SIZE, blockSize: BOX_SIZE }}
        >
          <Box
            component="path"
            d={CHECK_PATH}
            fill="none"
            stroke="currentColor"
            strokeWidth={CHECK_STROKE}
            strokeLinecap="round"
            strokeLinejoin="round"
            sx={(theme) => ({
              color: theme.palette.ome.onBrand,
              strokeDasharray: CHECK_LENGTH,
              animation: `${draw} ${motion.slow}ms ${motion.easing} both`,
            })}
          />
        </Box>
      )}
    </Box>
  );
}
