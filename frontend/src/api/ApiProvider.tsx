import { QueryClientProvider } from '@tanstack/react-query';
import { createContext, use, useState, type ReactNode } from 'react';
import { createApiClient, type ApiClient } from './client';
import { createQueryClient } from './queryClient';

const ApiClientContext = createContext<ApiClient | null>(null);

export interface ApiProviderProps {
  apiUrl: string;
  children: ReactNode;
}

export function ApiProvider({ apiUrl, children }: ApiProviderProps) {
  const [client] = useState(() => createApiClient(apiUrl));
  const [queryClient] = useState(createQueryClient);
  return (
    <ApiClientContext value={client}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </ApiClientContext>
  );
}

// For the query hooks of a feature, not for components.
export function useApiClient(): ApiClient {
  const client = use(ApiClientContext);
  if (!client) throw new Error('useApiClient needs an ApiProvider above it');
  return client;
}
