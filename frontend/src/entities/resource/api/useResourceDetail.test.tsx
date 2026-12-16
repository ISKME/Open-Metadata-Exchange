import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Api from '@/api';
import { biologyPage } from '../model/fixtures';
import { useResourceDetail } from './useResourceDetail';

const get = vi.fn();

vi.mock('@/api', async (importOriginal) => ({
  ...(await importOriginal<typeof Api>()),
  useApiClient: () => ({ get }),
}));

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('useResourceDetail', () => {
  beforeEach(() => get.mockResolvedValue({ data: biologyPage }));

  it('asks the node for a card by its number', async () => {
    const { result } = renderHook(() => useResourceDetail('ome.openstax', '1'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(get).toHaveBeenCalledWith('/api/imls/v2/resources/ome.openstax/materials/1', expect.anything());
  });

  it('does not ask the node for an id that is no number', () => {
    const { result } = renderHook(() => useResourceDetail('ome.openstax', 'abc'), { wrapper });
    expect(result.current.fetchStatus).toBe('idle');
    expect(get).not.toHaveBeenCalled();
  });
});
