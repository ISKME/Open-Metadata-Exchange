import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, parsePath, RouterProvider } from 'react-router';
import { vi } from 'vitest';
import { ApiError } from '@/api';
import type * as ChannelModule from '@/entities/channel';
import { useChannels, useIsNodeChannel } from '@/entities/channel';
import { openstax } from '@/entities/channel/model/fixtures';
import type * as ResourceModule from '@/entities/resource';
import { useResourceDetail } from '@/entities/resource';
import { biologyPage } from '@/entities/resource/model/fixtures';
import { resourceDetailOf } from '@/entities/resource/model/resourceDetail';
import { webAddressOf } from '@/shared/lib';
import { AppWrapper } from '@/shared/testing/AppWrapper';
import { ResourcePage } from './ResourcePage';

vi.mock('@/entities/channel', async (importOriginal) => ({
  ...(await importOriginal<typeof ChannelModule>()),
  useChannels: vi.fn(),
  useIsNodeChannel: vi.fn(() => false),
}));
vi.mock('@/entities/resource', async (importOriginal) => ({
  ...(await importOriginal<typeof ResourceModule>()),
  useResourceDetail: vi.fn(),
}));

const biology = resourceDetailOf(biologyPage);
const loaded = { isPending: false, isError: false, refetch: vi.fn() };

function answering(resource: Partial<ReturnType<typeof useResourceDetail>>, channels = [openstax]) {
  vi.mocked(useChannels).mockReturnValue({ ...loaded, data: channels } as unknown as ReturnType<typeof useChannels>);
  vi.mocked(useResourceDetail).mockReturnValue({ ...loaded, ...resource } as ReturnType<typeof useResourceDetail>);
}

function renderResource(url = '/channels/ome.openstax/resources/biology-2e-1', state?: unknown) {
  const router = createMemoryRouter([{ path: '/channels/:channel/resources/:id', element: <ResourcePage /> }], {
    initialEntries: [{ ...parsePath(url), state }],
  });
  render(<RouterProvider router={router} />, { wrapper: AppWrapper });
  return router;
}

describe('ResourcePage', () => {
  beforeEach(() => vi.mocked(useIsNodeChannel).mockReturnValue(false));

  test('a resource of the own library says so under its title and has no Save', () => {
    vi.mocked(useIsNodeChannel).mockReturnValue(true);
    answering({ data: biology });
    renderResource();

    expect(screen.getByText(/^Your library/).closest('p')?.textContent).toMatch(/^Published .* · Your library/);
    expect(screen.queryByRole('button', { name: /^Save to My Library/ })).toBeNull();
  });

  test('a resource of another library has Save and no Your library', () => {
    answering({ data: biology });
    renderResource();

    expect(screen.getByRole('button', { name: /^Save to My Library/ })).toBeTruthy();
    expect(screen.queryByText(/^Your library/)).toBeNull();
  });

  test('asks for the resource by the number at the end of the URL', () => {
    answering({ data: biology });
    renderResource('/channels/ome.openstax/resources/biology-2e-7');
    expect(useResourceDetail).toHaveBeenCalledWith('ome.openstax', '7');
  });

  test('the move to the link with the title keeps the query and the hash', () => {
    answering({ data: biology });
    const router = renderResource('/channels/ome.openstax/resources/1?from=mail#updates');
    const { pathname, search, hash } = router.state.location;
    expect([pathname, search, hash]).toEqual([
      '/channels/ome.openstax/resources/biology-2e-1',
      '?from=mail',
      '#updates',
    ]);
  });

  test('a card posted to more groups keeps the channel of the URL in its link with the title', () => {
    answering({ data: { ...biology, channel: 'ome.other' } });
    const router = renderResource('/channels/ome.openstax/resources/1');
    expect(router.state.location.pathname).toBe('/channels/ome.openstax/resources/biology-2e-1');
  });

  test('an old link with the number alone moves to the link with the title, and keeps its way back', () => {
    answering({ data: biology });
    const state = { fromSearch: '/search?q=biology' };
    const router = renderResource('/channels/ome.openstax/resources/1', state);
    expect(router.state.location.pathname).toBe('/channels/ome.openstax/resources/biology-2e-1');
    expect(router.state.location.state).toEqual(state);
    expect(router.state.historyAction).toBe('REPLACE');
  });

  test('names the resource in the h1, under its library and channel, with Save', () => {
    answering({ data: biology });
    renderResource();

    expect(screen.getByRole('heading', { level: 1, name: 'Biology 2e' })).toBeTruthy();
    expect(screen.getByText('Published 1 Dec 2026')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save to My Library: Biology 2e' })).toBeTruthy();
    const breadcrumb = within(screen.getByRole('navigation', { name: 'Breadcrumb' }));
    expect(breadcrumb.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/explore',
      '/libraries/OpenStax',
      '/channels/ome.openstax',
    ]);
    expect(breadcrumb.getByText('Biology 2e').getAttribute('aria-current')).toBe('page');
  });

  test('the breadcrumb starts at Explore', () => {
    answering({ data: biology });
    renderResource();
    const breadcrumb = within(screen.getByRole('navigation', { name: 'Breadcrumb' }));
    expect(breadcrumb.getByRole('link', { name: 'Explore' }).getAttribute('href')).toBe('/explore');
    expect(breadcrumb.queryByRole('link', { name: 'Search results' })).toBeNull();
  });

  test('opened from Search, the breadcrumb leads back to its results', () => {
    answering({ data: biology });
    renderResource('/channels/ome.openstax/resources/1', { fromSearch: '/search?q=biology&subject=Biology' });
    const breadcrumb = within(screen.getByRole('navigation', { name: 'Breadcrumb' }));
    expect(breadcrumb.getByRole('link', { name: 'Search results' }).getAttribute('href')).toBe(
      '/search?q=biology&subject=Biology',
    );
    expect(breadcrumb.queryByRole('link', { name: 'Explore' })).toBeNull();
    expect(breadcrumb.getAllByRole('link', { name: 'OpenStax' }).map((link) => link.getAttribute('href'))).toEqual([
      '/libraries/OpenStax',
      '/channels/ome.openstax',
    ]);
  });

  test('links to the resource at its source in a new tab, when it has one', () => {
    answering({ data: { ...biology, sourceUrl: webAddressOf('https://openstax.org/biology') } });
    renderResource();
    const view = screen.getByRole('link', { name: 'View resource (new tab)' });
    expect(view.getAttribute('href')).toBe('https://openstax.org/biology');
    expect(view.getAttribute('target')).toBe('_blank');
  });

  test('has no View resource without a source', () => {
    answering({ data: biology });
    renderResource();
    expect(screen.queryByRole('link', { name: /^View resource/ })).toBeNull();
  });

  test('lists the facts as a description list, with the licence by its name', () => {
    answering({ data: biology });
    renderResource();

    const about = within(screen.getByRole('region', { name: 'About this resource' }));
    const terms = about.getAllByRole('term').map((term) => term.textContent);
    expect(terms).toEqual(['Author', 'Subject', 'Language', 'Channel', 'Licence']);
    expect(about.getByRole('link', { name: 'OpenStax' }).getAttribute('href')).toBe('/channels/ome.openstax');
    expect(about.getByRole('link', { name: 'CC BY 4.0 (new tab)' }).getAttribute('href')).toBe(
      'https://creativecommons.org/licenses/by/4.0/',
    );
  });

  test('says there are no updates yet', () => {
    answering({ data: biology });
    renderResource();
    const updates = within(screen.getByRole('region', { name: 'Updates' }));
    expect(updates.getByText('No updates since it was published on 1 Dec 2026.')).toBeTruthy();
  });

  test('keeps an h1 while the resource loads', () => {
    answering({ isPending: true });
    renderResource();
    expect(screen.getByRole('heading', { level: 1, name: 'Resource' })).toBeTruthy();
  });

  test('a resource the node does not have says so and leads to its channel', () => {
    answering({ error: new ApiError('gone', { kind: 'http', status: 404, body: null }), isError: true });
    renderResource();
    expect(screen.getByRole('heading', { level: 1, name: 'This resource is not on this node' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'See the other resources of OpenStax' }).getAttribute('href')).toBe(
      '/channels/ome.openstax',
    );
  });

  test('a link with an id that is not a number is not found, without asking the node', () => {
    answering({ isPending: true });
    renderResource('/channels/ome.openstax/resources/abc');
    expect(screen.getByRole('heading', { level: 1, name: 'This resource is not on this node' })).toBeTruthy();
  });

  test('the licence link shows that it opens a new tab', () => {
    answering({ data: biology });
    renderResource();
    const licence = screen.getByRole('link', { name: 'CC BY 4.0 (new tab)' });
    expect(licence.querySelector('svg[aria-hidden="true"]')).toBeTruthy();
  });

  test('a later update shows in Updates instead of being denied', () => {
    answering({ data: { ...biology, published: '2019-03-03T10:00:00Z', updated: '2026-12-01T10:00:00Z' } });
    renderResource();
    const updates = within(screen.getByRole('region', { name: 'Updates' }));
    expect(updates.getByText('Updated on 1 Dec 2026. The node does not say what changed.')).toBeTruthy();
  });

  test('without the channel list it names no slug as the channel', () => {
    vi.mocked(useChannels).mockReturnValue({ ...loaded, data: undefined, isError: true } as unknown as ReturnType<
      typeof useChannels
    >);
    vi.mocked(useResourceDetail).mockReturnValue({
      ...loaded,
      isError: true,
      error: new ApiError('gone', { kind: 'http', status: 404, body: null }),
    } as unknown as ReturnType<typeof useResourceDetail>);
    renderResource();
    expect(screen.getByRole('link', { name: 'See the other resources of this channel' })).toBeTruthy();
  });

  test('without the channel list a loaded resource names no slug, and shows the logo of the answer', () => {
    vi.mocked(useChannels).mockReturnValue({ ...loaded, data: undefined, isError: true } as unknown as ReturnType<
      typeof useChannels
    >);
    vi.mocked(useResourceDetail).mockReturnValue({
      ...loaded,
      data: { ...biology, channelLogo: webAddressOf('https://openstax.org/logo.svg') },
    } as unknown as ReturnType<typeof useResourceDetail>);
    renderResource();

    expect(screen.getByRole('heading', { level: 1, name: 'Biology 2e' })).toBeTruthy();
    expect(screen.queryByText('ome.openstax')).toBeNull();
    expect(document.querySelector('img[src="https://openstax.org/logo.svg"]')).toBeTruthy();
  });

  test('lists the history of a resource in Updates, in its order', () => {
    answering({ data: { ...biology, history: ['New edition', 'Fixed typos'] } });
    renderResource();
    const updates = within(screen.getByRole('region', { name: 'Updates' }));
    expect(updates.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['New edition', 'Fixed typos']);
    expect(updates.queryByText(/No updates since/)).toBeNull();
  });

  test('another failure says why and can try again', async () => {
    const refetch = vi.fn();
    answering({ error: new ApiError('offline', { kind: 'network' }), isError: true, refetch });
    renderResource();
    expect(screen.getByRole('heading', { level: 1, name: 'The resource could not be loaded' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalled();
  });
});
