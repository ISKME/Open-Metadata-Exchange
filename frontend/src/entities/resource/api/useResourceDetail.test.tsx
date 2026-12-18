import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/shared/testing/mockApi';
import { withQueryClient } from '@/shared/testing/queryClient';
import { biologyPage } from '../model/fixtures';
import { useResourceDetail } from './useResourceDetail';

vi.mock('@/api', async (importOriginal) =>
  (await import('@/shared/testing/mockApi')).withMockedClient(await importOriginal()),
);

const { get } = apiClient;

describe('useResourceDetail', () => {
  beforeEach(() => get.mockResolvedValue({ data: biologyPage }));

  it('asks the node for a card by its number', async () => {
    const { result } = renderHook(() => useResourceDetail('ome.openstax', '1'), { wrapper: withQueryClient() });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(get).toHaveBeenCalledWith('/api/imls/v2/resources/ome.openstax/materials/1', expect.anything());
  });

  it('does not ask the node for an id that is no number', () => {
    const { result } = renderHook(() => useResourceDetail('ome.openstax', 'abc'), { wrapper: withQueryClient() });
    expect(result.current.fetchStatus).toBe('idle');
    expect(get).not.toHaveBeenCalled();
  });
});
