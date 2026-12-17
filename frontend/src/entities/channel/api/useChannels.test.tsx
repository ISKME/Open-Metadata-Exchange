import { QueryCache } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/shared/testing/mockApi';
import { createTestQueryClient, withQueryClient } from '@/shared/testing/queryClient';
import { channelSection, exploreAnswer, openstax } from '../model/fixtures';
import { useChannels, useNodeLibrary } from './useChannels';

vi.mock('@/api', async (importOriginal) =>
  (await import('@/shared/testing/mockApi')).withMockedClient(await importOriginal()),
);

const { get } = apiClient;

function withCache(onError: (error: Error) => void) {
  return withQueryClient(createTestQueryClient({ queryCache: new QueryCache({ onError }) }));
}

const clientInfo = { name: 'OpenStax', slug: 'ome.openstax' };

describe('useChannels and useNodeLibrary', () => {
  it('read their part of one answer', async () => {
    get.mockResolvedValue({ data: exploreAnswer([channelSection([openstax])], clientInfo) });
    const wrapper = withCache(vi.fn());
    const channels = renderHook(() => useChannels(), { wrapper });
    const library = renderHook(() => useNodeLibrary(), { wrapper });
    await waitFor(() => expect(channels.result.current.data).toEqual([openstax]));
    await waitFor(() => expect(library.result.current.data).toEqual({ name: 'OpenStax', channel: 'ome.openstax' }));
  });

  it('let an answer without channels reach the error log of the cache', async () => {
    get.mockResolvedValue({ data: exploreAnswer([], clientInfo) });
    const onError = vi.fn();
    const { result } = renderHook(() => useChannels(), { wrapper: withCache(onError) });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining('channels section') }),
      expect.anything(),
    );
  });
});
