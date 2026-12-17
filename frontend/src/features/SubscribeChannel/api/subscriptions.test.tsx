import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import type * as Api from '@/api';
import { ApiError } from '@/api';
import { useChannels } from '@/entities/channel';
import { oapen, openstax } from '@/entities/channel/model/fixtures';
import { useSubscribe, useSubscribedResources, useSubscriptions } from './subscriptions';

const get = vi.fn();
const post = vi.fn();

vi.mock('@/api', async (importOriginal) => ({
  ...(await importOriginal<typeof Api>()),
  useApiClient: () => ({ get, post }),
}));

const clientInfo = { name: 'Odisee', slug: 'ome.odisee' };
const explore = (subscribed: boolean) => ({
  data: { clientInfo, sections: [{ type: 'channels', data: [{ ...openstax, subscribed }, oapen] }] },
});

function withCache() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

function useSubscribeAndChannels() {
  return { subscribe: useSubscribe(openstax.slug), channels: useChannels() };
}

beforeEach(() => {
  get.mockReset();
  post.mockReset();
});

test('subscribing posts to the channel and marks it subscribed everywhere', async () => {
  get.mockResolvedValueOnce(explore(false)).mockResolvedValue(explore(true));
  post.mockResolvedValue({ data: { channel: openstax.slug, subscribed: true, since: '2026-12-09T21:00:00Z' } });
  const { result } = renderHook(useSubscribeAndChannels, { wrapper: withCache() });
  await waitFor(() => expect(result.current.channels.data).toBeDefined());

  act(() => result.current.subscribe.setSubscribed(true));

  await waitFor(() => expect(result.current.subscribe.state).toEqual({ kind: 'done', subscribed: true }));
  expect(post).toHaveBeenCalledWith('/api/imls/v2/channels/ome.openstax/subscribe');
  expect(result.current.channels.data?.map(({ slug, subscribed }) => [slug, subscribed])).toEqual([
    [openstax.slug, true],
    [oapen.slug, false],
  ]);
});

test('a failed unsubscribe says what failed and keeps the channel subscribed', async () => {
  get.mockResolvedValue(explore(true));
  post.mockRejectedValue(new ApiError('down', { kind: 'http', status: 500, body: null }));
  const { result } = renderHook(useSubscribeAndChannels, { wrapper: withCache() });
  await waitFor(() => expect(result.current.channels.data).toBeDefined());

  act(() => result.current.subscribe.setSubscribed(false));

  await waitFor(() =>
    expect(result.current.subscribe.state).toEqual({ kind: 'failed', message: 'Unsubscribing failed. Try again.' }),
  );
  expect(post).toHaveBeenCalledWith('/api/imls/v2/channels/ome.openstax/unsubscribe');
});

test('the subscriptions are read page after page', async () => {
  const page = (slug: string, numPages: number) => ({
    data: {
      items: [{ slug, name: slug, since: '2026-12-09T21:00:00Z' }],
      pagination: { numPages },
    },
  });
  get.mockResolvedValueOnce(page('ome.a', 2)).mockResolvedValueOnce(page('ome.b', 2));
  const { result } = renderHook(() => useSubscriptions(), { wrapper: withCache() });
  await waitFor(() => expect(result.current.data?.map(({ slug }) => slug)).toEqual(['ome.a', 'ome.b']));
  expect(get).toHaveBeenCalledTimes(2);
});

const SUBSCRIBED_URL = '/api/imls/v2/channels/subscribed';
const listOf = (...slugs: string[]) => ({
  data: {
    items: slugs.map((slug) => ({ slug, name: slug, since: '2026-12-09T21:00:00Z' })),
    pagination: { numPages: 1 },
  },
});
const noResources = {
  data: {
    resources: {
      items: [],
      filters: [
        { name: 'Channel', keyword: 'channel', items: [] },
        { name: 'Subject', keyword: 'subject', items: [] },
      ],
      pagination: { count: 0, page: 1, numPages: 1 },
    },
  },
};

function useEverything() {
  return {
    subscribe: useSubscribe(openstax.slug),
    channels: useChannels(),
    subscriptions: useSubscriptions(),
    resources: useSubscribedResources(3),
  };
}

test('an unsubscribe takes the channel off the list at once and loads both lists again', async () => {
  let unsubscribed = false;
  get.mockImplementation((url: string) => {
    if (url === SUBSCRIBED_URL) return Promise.resolve(unsubscribed ? listOf() : listOf(openstax.slug));
    if (url === '/api/imls/v2/resources/subscribed') return Promise.resolve(noResources);
    return Promise.resolve(explore(!unsubscribed));
  });
  post.mockImplementation(() => {
    unsubscribed = true;
    return Promise.resolve({ data: { channel: openstax.slug, subscribed: false, since: null } });
  });
  const { result } = renderHook(useEverything, { wrapper: withCache() });
  await waitFor(() => expect(result.current.subscriptions.data).toHaveLength(1));
  await waitFor(() => expect(result.current.resources.data).toBeDefined());
  const listReads = () => get.mock.calls.filter(([url]) => url === SUBSCRIBED_URL).length;
  const resourceReads = () => get.mock.calls.filter(([url]) => url === '/api/imls/v2/resources/subscribed').length;
  const before = { list: listReads(), resources: resourceReads() };

  act(() => result.current.subscribe.setSubscribed(false));

  await waitFor(() => expect(result.current.subscriptions.data).toEqual([]));
  await waitFor(() => expect(listReads()).toBe(before.list + 1));
  await waitFor(() => expect(resourceReads()).toBe(before.resources + 1));
});

test('the button is done as soon as the node answers, without waiting for Explore to load again', async () => {
  let exploreReads = 0;
  get.mockImplementation((url: string) => {
    if (url === SUBSCRIBED_URL) return Promise.resolve(listOf());
    exploreReads += 1;
    return exploreReads === 1 ? Promise.resolve(explore(false)) : new Promise(() => {});
  });
  post.mockResolvedValue({ data: { channel: openstax.slug, subscribed: true, since: '2026-12-09T21:00:00Z' } });
  const { result } = renderHook(useSubscribeAndChannels, { wrapper: withCache() });
  await waitFor(() => expect(result.current.channels.data).toBeDefined());

  act(() => result.current.subscribe.setSubscribed(true));

  await waitFor(() => expect(result.current.subscribe.state).toEqual({ kind: 'done', subscribed: true }));
  expect(result.current.channels.data?.[0]?.subscribed).toBe(true);
});

const channelGone = new ApiError('gone', {
  kind: 'http',
  status: 404,
  body: { detail: `Channel ${openstax.slug} not found` },
});

test('a channel that is gone when subscribing loads the channels again', async () => {
  get.mockResolvedValue(explore(false));
  post.mockRejectedValue(channelGone);
  const { result } = renderHook(useSubscribeAndChannels, { wrapper: withCache() });
  await waitFor(() => expect(result.current.channels.data).toBeDefined());
  const reads = get.mock.calls.length;

  act(() => result.current.subscribe.setSubscribed(true));

  await waitFor(() =>
    expect(result.current.subscribe.state).toEqual({
      kind: 'failed',
      message: 'This channel is no longer on this node.',
    }),
  );
  await waitFor(() => expect(get.mock.calls.length).toBe(reads + 1));
});

test.each([
  [
    'another 404 on subscribe',
    true,
    new ApiError('moved', { kind: 'http', status: 404, body: { detail: 'Not Found' } }),
  ],
  ['the channel_not_found answer on unsubscribe', false, channelGone],
])('%s does not load the channels again', async (_name, subscribe, error) => {
  get.mockResolvedValue(explore(!subscribe));
  post.mockRejectedValue(error);
  const { result } = renderHook(useSubscribeAndChannels, { wrapper: withCache() });
  await waitFor(() => expect(result.current.channels.data).toBeDefined());
  const reads = get.mock.calls.length;

  act(() => result.current.subscribe.setSubscribed(subscribe));

  const general = subscribe ? 'Subscribing failed. Try again.' : 'Unsubscribing failed. Try again.';
  await waitFor(() => expect(result.current.subscribe.state).toEqual({ kind: 'failed', message: general }));
  expect(get.mock.calls.length).toBe(reads);
});

test('a node without a database is asked once, not again and again', async () => {
  get.mockRejectedValue(
    new ApiError('no database', { kind: 'http', status: 503, body: { detail: 'This node runs without a database' } }),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: 2, retryDelay: 0 } } });
  const { result } = renderHook(() => useSubscriptions(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(get).toHaveBeenCalledOnce();
});
