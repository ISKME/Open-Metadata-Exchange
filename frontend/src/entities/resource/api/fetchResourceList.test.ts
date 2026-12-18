import { vi } from 'vitest';
import type { ApiClient } from '@/api';
import { biology, biologyItem, resourcesAnswer } from '../model/fixtures';
import { fetchResourceList } from './fetchResourceList';

test('asks the node for a list of resources and reads its answer', async () => {
  const get = vi.fn().mockResolvedValue({ data: resourcesAnswer(undefined, [biologyItem], 31, 1) });
  const signal = new AbortController().signal;

  const list = await fetchResourceList({ get } as unknown as ApiClient, '/api/imls/v2/resources/saved', {
    params: { page: 2 },
    signal,
  });

  expect(get).toHaveBeenCalledWith('/api/imls/v2/resources/saved', { params: { page: 2 }, signal });
  expect(list.result.resources).toEqual([biology]);
  expect(list.result.total).toBe(31);
  expect(list.notOnNode).toBe(1);
});
