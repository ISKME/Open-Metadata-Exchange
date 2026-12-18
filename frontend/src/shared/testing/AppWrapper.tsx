import type { ReactNode } from 'react';
import { ApiProvider } from '@/api';
import { ThemeWrapper } from './ThemeWrapper';

export function AppWrapper({ children }: { children: ReactNode }) {
  return (
    <ApiProvider apiUrl="https://node.example">
      <ThemeWrapper>{children}</ThemeWrapper>
    </ApiProvider>
  );
}
