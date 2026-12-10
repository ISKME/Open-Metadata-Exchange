import { vi } from 'vitest';
import type * as Api from '@/api';

export const apiClient = { get: vi.fn(), post: vi.fn() };

beforeEach(() => {
  apiClient.get.mockReset();
  apiClient.post.mockReset();
});

// For vi.mock('@/api', ...): the real module, with a client whose get and post a test controls
export function withMockedClient(api: typeof Api): typeof Api {
  const client = apiClient as unknown as ReturnType<typeof Api.useApiClient>;
  return { ...api, useApiClient: vi.fn(() => client) };
}
