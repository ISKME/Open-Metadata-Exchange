import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { vi } from 'vitest';
import { ApiError } from '@/api';
import type * as ChannelModule from '@/entities/channel';
import { resourceCount, useChannels, useNodeLibrary } from '@/entities/channel';
import { openstax } from '@/entities/channel/model/fixtures';
import type * as ResourceModule from '@/entities/resource';
import { useResources } from '@/entities/resource';
import { biology, resultOf } from '@/entities/resource/model/fixtures';
import type * as SaveModule from '@/features/SaveResource';
import { useSavedResources } from '@/features/SaveResource';
import type * as SubscribeModule from '@/features/SubscribeChannel';
import { useSubscriptions } from '@/features/SubscribeChannel';
import { AppWrapper } from '@/shared/testing/AppWrapper';
import { mockQuery } from '@/shared/testing/mockQuery';
import { renderRoutes } from '@/shared/testing/renderRoutes';
import { MyLibraryPage } from './MyLibraryPage';

vi.mock('@/entities/channel', async (importOriginal) => ({
  ...(await importOriginal<typeof ChannelModule>()),
  useChannels: vi.fn(),
  useNodeLibrary: vi.fn(),
}));
vi.mock('@/features/SaveResource', async (importOriginal) => ({
  ...(await importOriginal<typeof SaveModule>()),
  useSavedResources: vi.fn(),
}));
vi.mock('@/features/SubscribeChannel', async (importOriginal) => ({
  ...(await importOriginal<typeof SubscribeModule>()),
  useSubscriptions: vi.fn(),
}));
vi.mock('@/entities/resource', async (importOriginal) => ({
  ...(await importOriginal<typeof ResourceModule>()),
  useResources: vi.fn(),
}));

const odisee = { name: 'Odisee', channel: 'ome.openstax' };

function answering(
  library: Partial<ReturnType<typeof useNodeLibrary>> = { data: odisee },
  resources: Partial<ReturnType<typeof useResources>> = { data: resultOf([biology], 12) },
) {
  mockQuery(useNodeLibrary, { ...library });
  mockQuery(useChannels, { data: [openstax] });
  mockQuery(useResources, { ...resources });
  mockQuery(useSubscriptions, { data: [] });
}

function renderLibrary(url: string) {
  return renderRoutes(
    [
      { path: '/my-library', element: <MyLibraryPage /> },
      { path: '/my-library/:section', element: <MyLibraryPage /> },
    ],
    url,
  );
}

const sections = () => within(screen.getByRole('navigation', { name: 'My Library' }));

describe('MyLibraryPage', () => {
  test('opens on Shared, and each section is a link with its own URL', () => {
    answering();
    const router = renderLibrary('/my-library');

    expect(router.state.location.pathname).toBe('/my-library/shared');
    expect(screen.getByRole('heading', { level: 1, name: 'My Library' })).toBeTruthy();
    expect(sections().getByRole('link', { name: 'Shared by Odisee' }).getAttribute('aria-current')).toBe('page');
    expect(sections().getByRole('link', { name: 'Saved' }).getAttribute('href')).toBe('/my-library/saved');
    expect(screen.getByText(/What Odisee saved from OME/)).toBeTruthy();
  });

  const savedAnswer = (answer: Partial<ReturnType<typeof useSavedResources>>) =>
    mockQuery(useSavedResources, { ...answer });
  const savedRegion = () => within(screen.getByRole('region', { name: 'Saved' }));

  test('Saved without saved resources says how to save one and leads to Search', () => {
    answering();
    savedAnswer({ data: { result: resultOf([], 0), notOnNode: 0 } });
    renderLibrary('/my-library/saved');
    expect(savedRegion().getByText('Nothing saved yet')).toBeTruthy();
    expect(savedRegion().getByRole('link', { name: 'Search for resources' }).getAttribute('href')).toBe('/search');
  });

  test('Saved lists the saved resources with their count, each with its link to the library', () => {
    answering();
    const saved = { ...biology, savedUrl: 'https://dspace.example/items/1' };
    savedAnswer({ data: { result: resultOf([saved], 12), notOnNode: 2 } });
    renderLibrary('/my-library/saved?page=2');
    expect(useSavedResources).toHaveBeenCalledWith(2, 10);
    expect(savedRegion().getByText('12 resources saved').getAttribute('role')).toBe('status');
    expect(
      savedRegion().getByText('2 saved resources are no longer on this node. They are still in your library.'),
    ).toBeTruthy();
    expect(
      savedRegion()
        .getByRole('link', { name: /^Saved/ })
        .getAttribute('href'),
    ).toBe('https://dspace.example/items/1');
  });

  test('Saved past its last page says so and leads back to the last page', () => {
    answering();
    savedAnswer({ data: { result: { ...resultOf([], 12), page: 5, pageCount: 2 }, notOnNode: 0 } });
    renderLibrary('/my-library/saved?page=5');
    expect(savedRegion().getByText('This page is past the last page of results')).toBeTruthy();
    expect(savedRegion().getByRole('link', { name: 'Go to page 2' }).getAttribute('href')).toBe(
      '/my-library/saved?page=2',
    );
  });

  test('Saved on a node without a database says so and offers no retry', () => {
    answering();
    savedAnswer({
      data: undefined,
      isError: true,
      error: new ApiError('no database', {
        kind: 'http',
        status: 503,
        body: { detail: 'This node runs without a database' },
      }),
    });
    renderLibrary('/my-library/saved');
    expect(savedRegion().getByText('No list of saved resources on this node')).toBeTruthy();
    expect(savedRegion().getByText(/Saving still works/)).toBeTruthy();
    expect(savedRegion().queryByRole('button', { name: /Try again/ })).toBeNull();
  });

  test('Saved that could not be loaded can try again', () => {
    answering();
    savedAnswer({ data: undefined, isError: true, error: new ApiError('down', { kind: 'network' }) });
    renderLibrary('/my-library/saved');
    expect(savedRegion().getByText('Your saved resources could not be loaded')).toBeTruthy();
    expect(savedRegion().getByRole('button', { name: /Try again/ })).toBeTruthy();
  });

  test('Subscribed without subscriptions says how to subscribe and leads to Explore', () => {
    answering();
    renderLibrary('/my-library/subscribed');
    const subscribed = within(screen.getByRole('region', { name: 'Subscribed' }));
    expect(subscribed.getByText('No subscriptions yet')).toBeTruthy();
    expect(subscribed.getByText(/Nothing goes into your library until you save it/)).toBeTruthy();
    expect(subscribed.getByRole('link', { name: 'Explore channels' }).getAttribute('href')).toBe('/explore');
  });

  const subscription = (slug: string, name = slug) => ({ slug, name, since: '2026-12-09T21:00:00Z' });
  const subscribedTo = (...subscriptions: ReturnType<typeof subscription>[]) =>
    mockQuery(useSubscriptions, { data: subscriptions });
  const subscribedPage = () => (
    <MemoryRouter initialEntries={['/my-library/subscribed']}>
      <Routes>
        <Route path="/my-library/:section" element={<MyLibraryPage />} />
      </Routes>
    </MemoryRouter>
  );
  const subscribedRegion = () => within(screen.getByRole('region', { name: 'Subscribed' }));

  test('Subscribed lists every subscription, each with unsubscribe, and says when a channel is gone', () => {
    answering({ data: { name: 'Odisee', channel: 'ome.odisee' } });
    subscribedTo(subscription('ome.openstax', 'OpenStax'), subscription('ome.gone', 'Gone Library'));
    renderLibrary('/my-library/subscribed');

    const subscribed = subscribedRegion();
    expect(subscribed.getByText(/^Your library subscribes to 2 channels/).getAttribute('role')).toBe('status');
    expect(subscribed.getAllByRole('heading', { level: 3 }).map((title) => title.textContent)).toEqual([
      'OpenStax',
      'Gone Library',
    ]);
    expect(subscribed.getByText('No longer on this node')).toBeTruthy();
    expect(subscribed.queryByRole('link', { name: 'Gone Library' })).toBeNull();
    expect(subscribed.getAllByRole('button', { name: /press to unsubscribe$/ })).toHaveLength(2);
  });

  test('Subscribed keeps every row with unsubscribe when the channels of the node cannot be loaded', () => {
    answering({ data: { name: 'Odisee', channel: 'ome.odisee' } });
    mockQuery(useChannels, { data: undefined, isError: true, error: new ApiError('down', { kind: 'network' }) });
    subscribedTo(subscription('ome.openstax', 'OpenStax'));
    renderLibrary('/my-library/subscribed');

    const subscribed = subscribedRegion();
    expect(subscribed.getByText('The list could not be refreshed')).toBeTruthy();
    expect(subscribed.getByRole('button', { name: 'Subscribed to OpenStax, press to unsubscribe' })).toBeTruthy();
    expect(subscribed.queryByText('No longer on this node')).toBeNull();
  });

  test('Subscribed on a node without a database says so and offers no retry', () => {
    answering();
    mockQuery(useSubscriptions, {
      data: undefined,
      isError: true,
      error: new ApiError('no database', {
        kind: 'http',
        status: 503,
        body: { detail: 'This node runs without a database' },
      }),
    });
    renderLibrary('/my-library/subscribed');

    const subscribed = subscribedRegion();
    expect(subscribed.getByText('Subscriptions are off on this node')).toBeTruthy();
    expect(subscribed.queryByRole('button', { name: /Try again/ })).toBeNull();
  });

  test('after an unsubscribe the focus moves to the line with the new count', () => {
    answering({ data: { name: 'Odisee', channel: 'ome.odisee' } });
    subscribedTo(subscription('ome.a'), subscription('ome.b'));
    const { rerender } = render(subscribedPage(), { wrapper: AppWrapper });
    screen.getAllByRole('button', { name: /press to unsubscribe$/ })[1]?.focus();

    subscribedTo(subscription('ome.a'));
    rerender(subscribedPage());

    const countLine = subscribedRegion().getByText(/^Your library subscribes to 1 channel\./);
    expect(countLine.getAttribute('role')).toBe('status');
    expect(document.activeElement).toBe(countLine);
  });

  test('the focus stays where it is when the list loads or grows', () => {
    answering({ data: { name: 'Odisee', channel: 'ome.odisee' } });
    mockQuery(useSubscriptions, { isPending: true, data: undefined });
    const { rerender } = render(subscribedPage(), { wrapper: AppWrapper });
    const tab = sections().getByRole('link', { name: 'Subscribed' });
    tab.focus();

    subscribedTo(subscription('ome.a'));
    rerender(subscribedPage());
    expect(document.activeElement).toBe(tab);

    subscribedTo(subscription('ome.a'), subscription('ome.b'));
    rerender(subscribedPage());
    expect(document.activeElement).toBe(tab);
  });

  test('Shared lists the newest resources of the channel of this library, with a link to the rest', () => {
    answering();
    renderLibrary('/my-library/shared');

    expect(useResources).toHaveBeenCalledWith(
      { query: '', channels: ['ome.openstax'], subjects: [], sort: 'newest', page: 1 },
      10,
    );
    const shared = within(screen.getByRole('region', { name: 'Shared by Odisee' }));
    expect(shared.getByText(`${resourceCount(openstax.numResources)} shared in OpenStax`)).toBeTruthy();
    expect(shared.getByRole('heading', { level: 3, name: 'Biology 2e' })).toBeTruthy();
    expect(shared.queryByRole('button', { name: /^Save/ })).toBeNull();
    expect(shared.getByRole('link', { name: 'See every resource in OpenStax' }).getAttribute('href')).toBe(
      '/channels/ome.openstax',
    );
    expect(shared.getByRole('link', { name: 'See the library page of OpenStax' }).getAttribute('href')).toBe(
      '/libraries/OpenStax',
    );
  });

  test('Shared has no link to a library page when the channel names no library', () => {
    answering();
    mockQuery(useChannels, { data: [{ ...openstax, library: ' ' }] });
    renderLibrary('/my-library/shared');
    expect(screen.queryByRole('link', { name: /^See the library page/ })).toBeNull();
  });

  test('an empty Shared without a library on its channel shows no action below its message', () => {
    answering({ data: odisee }, { data: resultOf([]) });
    mockQuery(useChannels, { data: [{ ...openstax, library: '' }] });
    renderLibrary('/my-library/shared');
    const shared = within(screen.getByRole('region', { name: 'Shared by Odisee' }));
    expect(shared.getByText('Your library shares nothing yet')).toBeTruthy();
    expect(shared.queryAllByRole('link')).toHaveLength(0);
    expect(shared.queryAllByRole('button')).toHaveLength(0);
  });

  test('Shared says when the library shares nothing yet', () => {
    answering({ data: odisee }, { data: resultOf([]) });
    renderLibrary('/my-library/shared');
    expect(screen.getByText('Your library shares nothing yet')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'See the library page of OpenStax' })).toBeTruthy();
  });

  test('Shared leaves the count out without the channel list, instead of the count of the newest cards', () => {
    answering();
    mockQuery(useChannels, { data: undefined, isError: true });
    renderLibrary('/my-library/shared');
    const shared = within(screen.getByRole('region', { name: 'Shared by Odisee' }));
    expect(shared.queryByText(/shared in/)).toBeNull();
    expect(shared.getByRole('link', { name: 'See every resource in OpenStax' })).toBeTruthy();
  });

  test('Shared says when this node does not have the channel of the library, instead of an empty library', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    answering({ data: { name: 'Odisee', channel: 'ome.odisee' } }, { data: resultOf([]) });
    renderLibrary('/my-library/shared');
    expect(screen.getByText('The channel of your library is not on this node')).toBeTruthy();
    expect(screen.queryByText('Your library shares nothing yet')).toBeNull();
    expect(screen.queryByRole('link', { name: /^See the library page/ })).toBeNull();
    expect(consoleError).toHaveBeenCalledWith('The channel of Odisee, ome.odisee, is not on this node');
    consoleError.mockRestore();
  });

  test('Shared says when the library of the node could not be loaded, and Try again asks for it again', async () => {
    const refetch = vi.fn();
    answering({ error: new ApiError('offline', { kind: 'network' }), isError: true, refetch });
    renderLibrary('/my-library/shared');
    expect(screen.getByText('What your library shares could not be loaded')).toBeTruthy();
    expect(screen.getByText('Check your connection and try again.')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalled();
  });

  test('Shared that could not be loaded says why and can try again', async () => {
    const refetch = vi.fn();
    answering({ data: odisee }, { error: new ApiError('offline', { kind: 'network' }), isError: true, refetch });
    renderLibrary('/my-library/shared');
    expect(screen.getByText('What your library shares could not be loaded')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalled();
  });

  test('a failed refresh of Shared keeps its resources and says so, like every other list', () => {
    answering(
      { data: odisee },
      { data: resultOf([biology], 12), isError: true, error: new ApiError('offline', { kind: 'network' }) },
    );
    renderLibrary('/my-library/shared');
    const shared = within(screen.getByRole('region', { name: 'Shared by Odisee' }));
    expect(shared.getByRole('alert').textContent).toContain('The list could not be refreshed');
    expect(shared.getByRole('link', { name: 'Biology 2e' })).toBeTruthy();
  });

  test('a failed refresh of the library keeps the resources, says so, and Try again refreshes both', async () => {
    const libraryRefetch = vi.fn();
    const resourcesRefetch = vi.fn();
    answering(
      { data: odisee, isError: true, error: new ApiError('offline', { kind: 'network' }), refetch: libraryRefetch },
      { data: resultOf([biology], 12), refetch: resourcesRefetch },
    );
    renderLibrary('/my-library/shared');
    const shared = within(screen.getByRole('region', { name: 'Shared by Odisee' }));
    expect(shared.getByRole('alert').textContent).toContain('The list could not be refreshed');
    expect(shared.getByRole('link', { name: 'Biology 2e' })).toBeTruthy();
    await userEvent.click(shared.getByRole('button', { name: 'Try again' }));
    expect(libraryRefetch).toHaveBeenCalled();
    expect(resourcesRefetch).toHaveBeenCalled();
  });

  test('when the library and its resources both fail to refresh, Shared shows one banner', () => {
    const offline = new ApiError('offline', { kind: 'network' });
    answering(
      { data: odisee, isError: true, error: offline },
      { data: resultOf([biology], 12), isError: true, error: offline },
    );
    renderLibrary('/my-library/shared');
    const shared = within(screen.getByRole('region', { name: 'Shared by Odisee' }));
    expect(shared.getAllByRole('alert')).toHaveLength(1);
  });

  test('without the name of the library the page still works', () => {
    answering({ isPending: true });
    renderLibrary('/my-library/shared');
    expect(sections().getByRole('link', { name: 'Shared' })).toBeTruthy();
    expect(screen.getByText('Loading what your library shares…')).toBeTruthy();
    expect(screen.getByText(/^What your library saved from OME/)).toBeTruthy();
  });

  test('an old sub-page moves to its section', () => {
    answering();
    const router = renderLibrary('/my-library/shared-collections');
    expect(router.state.location.pathname).toBe('/my-library/shared');
  });

  test('an unknown sub-page says so and leads to My Library', () => {
    answering();
    renderLibrary('/my-library/settings');
    expect(screen.getByRole('heading', { level: 1, name: 'My Library has no such page' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open My Library' }).getAttribute('href')).toBe('/my-library/shared');
  });
});
