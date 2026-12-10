import { QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { ApiError, queryKeys } from '@/api';
import { biology } from '@/entities/resource/model/fixtures';
import { apiClient } from '@/shared/testing/mockApi';
import { createTestQueryClient, withQueryClient } from '@/shared/testing/queryClient';
import { refreshAfterError, useSaveResource } from './useSaveResource';

vi.mock('@/api', async (importOriginal) =>
  (await import('@/shared/testing/mockApi')).withMockedClient(await importOriginal()),
);

const { post } = apiClient;

test('a card the library saved starts as Saved, with its link', () => {
  const { result } = renderHook(() => useSaveResource({ ...biology, savedUrl: 'https://dspace.example/items/1' }), {
    wrapper: withQueryClient(new QueryClient()),
  });
  expect(result.current.state).toEqual({ kind: 'saved', cmsUrl: 'https://dspace.example/items/1' });
});

test('a card without a saved address starts as idle', () => {
  const { result } = renderHook(() => useSaveResource({ ...biology, savedUrl: null }), {
    wrapper: withQueryClient(new QueryClient()),
  });
  expect(result.current.state).toEqual({ kind: 'idle' });
});

const listKeys = (invalidate: { mock: { calls: unknown[][] } }) =>
  invalidate.mock.calls.map(([filters]) => (filters as { queryKey?: unknown } | undefined)?.queryKey);
const EVERY_LIST = [queryKeys.resources, queryKeys.resource, queryKeys.subscribedResources, queryKeys.saved];

function renderSave() {
  const client = createTestQueryClient();
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const view = renderHook(() => useSaveResource(biology), { wrapper: withQueryClient(client) });
  return { ...view, invalidate };
}

test('after a save every list of cards loads again', async () => {
  post.mockResolvedValue({ data: { status: 'saved', cms_id: '1', cms_url: 'https://cms/1' } });
  const { result, invalidate } = renderSave();

  act(() => result.current.save());

  await waitFor(() => expect(result.current.state).toEqual({ kind: 'saved', cmsUrl: 'https://cms/1' }));
  expect(listKeys(invalidate)).toEqual(EVERY_LIST);
});

test('a card that was saved already loads every list again, any other failure does not', () => {
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  refreshAfterError(client, new ApiError('down', { kind: 'http', status: 500, body: null }));
  expect(invalidate).not.toHaveBeenCalled();
  refreshAfterError(client, new ApiError('saved', { kind: 'http', status: 409, body: null }));
  expect(listKeys(invalidate)).toEqual(EVERY_LIST);
});
