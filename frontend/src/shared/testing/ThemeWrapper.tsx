import { ThemeProvider } from '@mui/material/styles';
import type { ReactNode } from 'react';
import { createOmeTheme } from '@/shared/theme';

const theme = createOmeTheme();

export function ThemeWrapper({ children }: { children: ReactNode }) {
  return <ThemeProvider theme={theme}>{children}</ThemeProvider>;
}
