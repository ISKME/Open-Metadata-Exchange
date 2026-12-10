import { vi } from 'vitest';
import type * as Api from '@/api';

const unexpectedCall = (url: string): Promise<unknown> => Promise.reject(new Error(`unexpected API call to ${url}`));

export const apiClient = { get: vi.fn(unexpectedCall), post: vi.fn(unexpectedCall) };

beforeEach(() => {
  apiClient.get.mockReset();
  apiClient.post.mockReset();
});

// For vi.mock('@/api', ...): the real module, with a client whose get and post a test controls
export function withMockedClient(api: typeof Api): typeof Api {
  const client = apiClient as unknown as ReturnType<typeof Api.useApiClient>;
  return { ...api, useApiClient: vi.fn(() => client) };
}
