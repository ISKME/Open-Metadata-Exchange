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

interface HiddenText {
  component?: 'span';
  role?: 'status';
}

interface HiddenHeading {
  component: 'h1' | 'h2';
  role?: never;
}

export type VisuallyHiddenProps = (HiddenText | HiddenHeading) & {
  children: ReactNode;
  id?: string;
};

export function VisuallyHidden({ children, component = 'span', id, role }: VisuallyHiddenProps) {
  return (
    <Box component={component} id={id} role={role} sx={visuallyHiddenSx}>
      {children}
    </Box>
  );
}
