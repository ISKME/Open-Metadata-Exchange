import { vi } from 'vitest';
import { ApiError } from './client';
import { createQueryClient } from './queryClient';

function failingWith(error: ApiError) {
  return vi.fn(() => Promise.reject(error));
}

describe('createQueryClient', () => {
  test('a client error is not retried and is logged', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const error = new ApiError('x', { kind: 'http', status: 404, body: null });
    const queryFn = failingWith(error);
    await expect(createQueryClient().fetchQuery({ queryKey: ['a'], queryFn })).rejects.toBe(error);
    expect(queryFn).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(error);
  });

  test('a network error is tried three times in all', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const queryFn = failingWith(new ApiError('x', { kind: 'network' }));
    const client = createQueryClient();
    await expect(client.fetchQuery({ queryKey: ['b'], queryFn, retryDelay: 0 })).rejects.toBeInstanceOf(ApiError);
    expect(queryFn).toHaveBeenCalledTimes(3);
  });

  test('a mutation such as Save is sent once, also on a network error', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const mutationFn = failingWith(new ApiError('x', { kind: 'network' }));
    const mutation = createQueryClient().getMutationCache().build(createQueryClient(), { mutationFn });
    await expect(mutation.execute(undefined)).rejects.toBeInstanceOf(ApiError);
    expect(mutationFn).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalled();
  });
});
