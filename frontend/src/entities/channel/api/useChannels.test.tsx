import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type * as Api from '@/api';
import { openstax } from '../model/fixtures';
import { useChannels, useNodeLibrary } from './useChannels';

const get = vi.fn();

vi.mock('@/api', async (importOriginal) => ({
  ...(await importOriginal<typeof Api>()),
  useApiClient: () => ({ get }),
}));

function withCache(onError: (error: Error) => void) {
  const client = new QueryClient({
    queryCache: new QueryCache({ onError }),
    defaultOptions: { queries: { retry: false } },
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

const clientInfo = { name: 'OpenStax', slug: 'ome.openstax' };

describe('useChannels and useNodeLibrary', () => {
  it('read their part of one answer', async () => {
    get.mockResolvedValue({ data: { clientInfo, sections: [{ type: 'channels', data: [openstax] }] } });
    const wrapper = withCache(vi.fn());
    const channels = renderHook(() => useChannels(), { wrapper });
    const library = renderHook(() => useNodeLibrary(), { wrapper });
    await waitFor(() => expect(channels.result.current.data).toEqual([openstax]));
    await waitFor(() => expect(library.result.current.data).toEqual({ name: 'OpenStax', channel: 'ome.openstax' }));
  });

  it('let an answer without channels reach the error log of the cache', async () => {
    get.mockResolvedValue({ data: { clientInfo, sections: [] } });
    const onError = vi.fn();
    const { result } = renderHook(() => useChannels(), { wrapper: withCache(onError) });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining('channels section') }),
      expect.anything(),
    );
  });
});
