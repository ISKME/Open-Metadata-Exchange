import Typography from '@mui/material/Typography';
import type { ReactNode, Ref } from 'react';
import { visuallyHiddenSx } from '../VisuallyHidden/VisuallyHidden';

const LOOKS = {
  quiet: { variant: 'body2', color: 'text.secondary' },
  prominent: { variant: 'subtitle1' },
} as const;

export interface StatusLineProps {
  children: ReactNode;
  ref?: Ref<HTMLParagraphElement>;
  look?: keyof typeof LOOKS;
  visuallyHidden?: boolean;
}

// Focusable, so that a page can move the focus here after it changes the list and a screen reader reads the new count
export function StatusLine({ children, ref, look = 'quiet', visuallyHidden = false }: StatusLineProps) {
  return (
    <Typography
      ref={ref}
      role="status"
      tabIndex={-1}
      component="p"
      {...LOOKS[look]}
      sx={visuallyHidden ? visuallyHiddenSx : undefined}
    >
      {children}
    </Typography>
  );
}
