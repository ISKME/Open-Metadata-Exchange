import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';
import { ApiError } from '@/api';
import type * as ChannelModule from '@/entities/channel';
import { resourceCount, useChannels, useNodeLibrary } from '@/entities/channel';
import { openstax } from '@/entities/channel/model/fixtures';
import type * as ResourceModule from '@/entities/resource';
import { useResources } from '@/entities/resource';
import { biology, resultOf } from '@/entities/resource/model/fixtures';
import { AppWrapper } from '@/shared/testing/AppWrapper';
import { MyLibraryPage } from './MyLibraryPage';

vi.mock('@/entities/channel', async (importOriginal) => ({
  ...(await importOriginal<typeof ChannelModule>()),
  useChannels: vi.fn(),
  useNodeLibrary: vi.fn(),
}));
vi.mock('@/entities/resource', async (importOriginal) => ({
  ...(await importOriginal<typeof ResourceModule>()),
  useResources: vi.fn(),
}));

const loaded = { isPending: false, isError: false, refetch: vi.fn() };
const odisee = { name: 'Odisee', channel: 'ome.openstax' };

function answering(
  library: Partial<ReturnType<typeof useNodeLibrary>> = { data: odisee },
  resources: Partial<ReturnType<typeof useResources>> = { data: resultOf([biology], 12) },
) {
  vi.mocked(useNodeLibrary).mockReturnValue({ ...loaded, ...library } as ReturnType<typeof useNodeLibrary>);
  vi.mocked(useChannels).mockReturnValue({ ...loaded, data: [openstax] } as unknown as ReturnType<typeof useChannels>);
  vi.mocked(useResources).mockReturnValue({ ...loaded, ...resources } as ReturnType<typeof useResources>);
}

function renderLibrary(url: string) {
  const router = createMemoryRouter(
    [
      { path: '/my-library', element: <MyLibraryPage /> },
      { path: '/my-library/:section', element: <MyLibraryPage /> },
    ],
    { initialEntries: [url] },
  );
  render(<RouterProvider router={router} />, { wrapper: AppWrapper });
  return router;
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

  test('Saved says the list comes in a next version and leads to Search', () => {
    answering();
    renderLibrary('/my-library/saved');
    const saved = within(screen.getByRole('region', { name: 'Saved' }));
    expect(saved.getByText('Your saved resources will show here')).toBeTruthy();
    expect(saved.getByRole('link', { name: 'Search for resources' }).getAttribute('href')).toBe('/search');
  });

  test('Subscribed explains why it is empty and leads to Explore', () => {
    answering();
    renderLibrary('/my-library/subscribed');
    const subscribed = within(screen.getByRole('region', { name: 'Subscribed' }));
    expect(subscribed.getByText('No subscriptions yet')).toBeTruthy();
    expect(subscribed.getByRole('link', { name: 'Explore channels' }).getAttribute('href')).toBe('/explore');
  });

  test('Shared lists the newest resources of the channel of this library, with a link to the rest', () => {
    answering();
    renderLibrary('/my-library/shared');

    expect(useResources).toHaveBeenCalledWith(
      { query: '', channels: ['ome.openstax'], subjects: [], sort: 'newest', page: 1 },
      10,
    );
    const shared = within(screen.getByRole('region', { name: 'Shared by Odisee' }));
    expect(shared.getByText(`${resourceCount(openstax.numCollections)} shared in OpenStax`)).toBeTruthy();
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
    vi.mocked(useChannels).mockReturnValue({
      ...loaded,
      data: [{ ...openstax, library: ' ' }],
    } as unknown as ReturnType<typeof useChannels>);
    renderLibrary('/my-library/shared');
    expect(screen.queryByRole('link', { name: /^See the library page/ })).toBeNull();
  });

  test('an empty Shared without a library on its channel shows no action below its message', () => {
    answering({ data: odisee }, { data: resultOf([]) });
    vi.mocked(useChannels).mockReturnValue({ ...loaded, data: [{ ...openstax, library: '' }] } as unknown as ReturnType<
      typeof useChannels
    >);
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
    vi.mocked(useChannels).mockReturnValue({ ...loaded, data: undefined, isError: true } as unknown as ReturnType<
      typeof useChannels
    >);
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

  test('Shared that could not be loaded says why and can try again', async () => {
    const refetch = vi.fn();
    answering({ data: odisee }, { error: new ApiError('offline', { kind: 'network' }), isError: true, refetch });
    renderLibrary('/my-library/shared');
    expect(screen.getByText('What your library shares could not be loaded')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalled();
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
