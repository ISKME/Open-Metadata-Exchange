import Paper, { type PaperProps } from '@mui/material/Paper';
import type { ElementType } from 'react';

export type CardHeading = 'h2' | 'h3';

export type CardProps = Omit<PaperProps, 'variant' | 'elevation'> & {
  component?: ElementType;
};

export function Card({ sx, ...props }: CardProps) {
  return <Paper variant="outlined" sx={[{ padding: 4 }, ...(Array.isArray(sx) ? sx : [sx])]} {...props} />;
}
