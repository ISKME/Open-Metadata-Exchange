import Box from '@mui/material/Box';
import type { Breakpoint } from '@mui/material/styles';
import type { ReactNode } from 'react';
import { transition } from '@/shared/theme';
import { motion } from '@/shared/theme/tokens';

export interface CollapsibleProps {
  id: string;
  open: boolean;
  closesBelow: Breakpoint;
  children: ReactNode;
}

export function Collapsible({ id, open, closesBelow, children }: CollapsibleProps) {
  // visibility: hidden keeps closed links out of the tab order. It switches only after the slide, as hiding at
  // once would skip the closing animation.
  const visibilityDelay = open ? 0 : motion.slow;
  return (
    <Box
      id={id}
      sx={(theme) => ({
        display: 'grid',
        gridTemplateRows: '1fr',
        [theme.breakpoints.down(closesBelow)]: {
          gridTemplateRows: open ? '1fr' : '0fr',
          visibility: open ? 'visible' : 'hidden',
          transition: `${transition(['grid-template-rows'], motion.slow)}, visibility 0s linear ${visibilityDelay}ms`,
        },
      })}
    >
      <Box
        sx={(theme) => ({
          minBlockSize: 0,
          [theme.breakpoints.down(closesBelow)]: { overflow: 'hidden', margin: -1, padding: 1 },
        })}
      >
        {children}
      </Box>
    </Box>
  );
}
