import Box from '@mui/material/Box';
import type { ReactNode } from 'react';

export const visuallyHiddenSx = {
  border: 0,
  clipPath: 'inset(50%)',
  height: '1px',
  margin: '-1px',
  overflow: 'hidden',
  padding: 0,
  position: 'absolute',
  whiteSpace: 'nowrap',
  width: '1px',
} as const;

export interface VisuallyHiddenProps {
  children: ReactNode;
  component?: 'span' | 'h1' | 'h2';
  id?: string;
  role?: 'status';
}

export function VisuallyHidden({ children, component = 'span', id, role }: VisuallyHiddenProps) {
  return (
    <Box component={component} id={id} role={role} sx={visuallyHiddenSx}>
      {children}
    </Box>
  );
}
