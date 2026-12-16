import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';
import { ApiError } from '@/api';
import type * as ChannelModule from '@/entities/channel';
import { useChannels, type Channel } from '@/entities/channel';
import { openstax } from '@/entities/channel/model/fixtures';
import type * as ResourceModule from '@/entities/resource';
import { useResources } from '@/entities/resource';
import { biology, python, resultOf } from '@/entities/resource/model/fixtures';
import { searchStateOf } from '@/shared/config/routes';
import { AppWrapper } from '@/shared/testing/AppWrapper';
import { HomePage } from './HomePage';
import { SubscribedResources } from './SubscribedResources';

vi.mock('@/entities/channel', async (importOriginal) => ({
  ...(await importOriginal<typeof ChannelModule>()),
  useChannels: vi.fn(),
}));
vi.mock('./SubscribedResources', () => ({ SubscribedResources: vi.fn(() => <p>Subscribed resources</p>) }));
vi.mock('@/entities/resource', async (importOriginal) => ({
  ...(await importOriginal<typeof ResourceModule>()),
  useResources: vi.fn(),
}));

const channel = (slug: string): Channel => ({ ...openstax, name: slug, slug });

function answering(
  resources: Partial<ReturnType<typeof useResources>>,
  channels: Partial<ReturnType<typeof useChannels>> = { data: [] },
) {
  const query = { isPending: false, isError: false, refetch: vi.fn() };
  vi.mocked(useResources).mockReturnValue({ ...query, ...resources } as ReturnType<typeof useResources>);
  vi.mocked(useChannels).mockReturnValue({ ...query, ...channels } as ReturnType<typeof useChannels>);
}

function renderHome() {
  const router = createMemoryRouter([
    { path: '/', element: <HomePage /> },
    { path: '*', element: <p>Elsewhere</p> },
  ]);
  render(<RouterProvider router={router} />, { wrapper: AppWrapper });
  return router;
}

const section = (name: string) => within(screen.getByRole('region', { name }));

describe('HomePage', () => {
  test('shows the newest three resources of every channel', () => {
    answering({ data: resultOf([biology, python]) });
    renderHome();

    expect(useResources).toHaveBeenCalledWith(searchStateOf(''), 3);
    expect(screen.getByRole('heading', { level: 1, name: 'New in OME' })).toBeTruthy();
    const newResources = section('New resources');
    expect(newResources.getAllByRole('heading', { level: 3 }).map((title) => title.textContent)).toEqual([
      'Biology 2e',
      'Think Python',
    ]);
    expect(newResources.getByRole('link', { name: 'Search all resources' }).getAttribute('href')).toBe('/search');
  });

  test('shows three channels and a link to all of them', () => {
    answering({ data: resultOf([]) }, { data: ['a', 'b', 'c', 'd'].map((slug) => channel(`ome.${slug}`)) });
    renderHome();

    const channels = section('Channels');
    expect(channels.getAllByRole('article')).toHaveLength(3);
    expect(channels.getAllByRole('button', { name: /^Subscribe to / })).toHaveLength(3);
    expect(channels.getByRole('link', { name: 'All channels' }).getAttribute('href')).toBe('/explore');
  });

  test('shows the resources of the subscriptions, with a link to all of them', () => {
    answering({ data: resultOf([]) });
    renderHome();

    const subscriptions = section('From your subscriptions');
    expect(subscriptions.getByText('Subscribed resources')).toBeTruthy();
    expect(vi.mocked(SubscribedResources).mock.calls[0]?.[0]).toEqual({ rows: 3 });
    expect(subscriptions.getByRole('link', { name: 'All subscriptions' }).getAttribute('href')).toBe(
      '/my-library/subscribed',
    );
  });

  test('a search opens Search with the query', async () => {
    answering({ data: resultOf([]) });
    const router = renderHome();

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search resources on OME' }), 'cell biology{Enter}');

    expect(router.state.location.pathname + router.state.location.search).toBe('/search?q=cell+biology');
  });

  test('Get started with OME links to the page of each task', () => {
    answering({ data: resultOf([]) });
    renderHome();

    const tasks = section('Get started with OME');
    const hrefOf = (title: string) => tasks.getByRole('link', { name: new RegExp(`^${title}`) }).getAttribute('href');
    expect(tasks.getAllByRole('link')).toHaveLength(4);
    expect(hrefOf('Search for resources')).toBe('/search');
    expect(hrefOf('Discover channels')).toBe('/explore');
    expect(hrefOf('Manage what you share')).toBe('/my-library/shared');
    expect(hrefOf('Stay updated')).toBe('/my-library/subscribed');
  });

  test('says when no resources or channels are shared yet', () => {
    answering({ data: resultOf([]) }, { data: [] });
    renderHome();
    expect(screen.getByText('No resources yet')).toBeTruthy();
    expect(screen.getByText('No channels yet')).toBeTruthy();
  });

  test('a failed refresh keeps the resources and the channels on screen', () => {
    const offline = new ApiError('offline', { kind: 'network' });
    answering(
      { data: resultOf([biology]), isError: true, error: offline },
      { data: [channel('ome.a')], isError: true, error: offline },
    );
    renderHome();
    expect(section('New resources').getByText('The list could not be refreshed')).toBeTruthy();
    expect(section('New resources').getByRole('link', { name: 'Biology 2e' })).toBeTruthy();
    expect(section('Channels').getByText('The list could not be refreshed')).toBeTruthy();
    expect(section('Channels').getAllByRole('article')).toHaveLength(1);
  });

  test('a failed load says why per section and can try again', async () => {
    const refetch = vi.fn();
    answering({ isError: true, error: new ApiError('offline', { kind: 'network' }), refetch }, { data: [] });
    renderHome();

    expect(screen.getByText('The newest resources could not be loaded')).toBeTruthy();
    await userEvent.click(section('New resources').getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalled();
    expect(screen.getByText('No channels yet')).toBeTruthy();
  });
});
