import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';
import { ApiError } from '@/api';
import { useChannels, useNodeLibrary } from '@/entities/channel/api/useChannels';
import { oapen, openstax } from '@/entities/channel/model/fixtures';
import { libraryPath } from '@/shared/config/routes';
import { AppWrapper } from '@/shared/testing/AppWrapper';
import { LibraryPage } from './LibraryPage';

vi.mock('@/entities/channel/api/useChannels', () => ({ useChannels: vi.fn(), useNodeLibrary: vi.fn() }));

const loaded = { isPending: false, isFetching: false, isError: false, dataUpdatedAt: Infinity, refetch: vi.fn() };

function answering(
  query: Partial<ReturnType<typeof useChannels>>,
  nodeLibrary = { name: 'Odisee', channel: 'ome.odisee' },
) {
  vi.mocked(useChannels).mockReturnValue({ ...loaded, ...query } as ReturnType<typeof useChannels>);
  vi.mocked(useNodeLibrary).mockReturnValue({ isPending: false, isError: false, data: nodeLibrary } as ReturnType<
    typeof useNodeLibrary
  >);
}

function renderLibrary(url: string) {
  const router = createMemoryRouter([{ path: '/libraries/:name', element: <LibraryPage /> }], {
    initialEntries: [url],
  });
  render(<RouterProvider router={router} />, { wrapper: AppWrapper });
  return router;
}

describe('LibraryPage', () => {
  test('names the library in the h1 and lists its channels with Subscribe', () => {
    answering({ data: [openstax, oapen] });
    renderLibrary('/libraries/OAPEN');

    expect(screen.getByRole('heading', { level: 1, name: 'OAPEN' })).toBeTruthy();
    expect(screen.getByText('Library')).toBeTruthy();
    const channels = within(screen.getByRole('region', { name: 'Channels of this library' }));
    expect(channels.getAllByRole('article')).toHaveLength(1);
    expect(channels.getByRole('heading', { level: 3, name: 'OAPEN Library' })).toBeTruthy();
    expect(channels.getByRole('button', { name: 'Subscribe to OAPEN Library' })).toBeTruthy();
    expect(
      within(screen.getByRole('navigation', { name: 'Breadcrumb' }))
        .getByRole('link', { name: 'Explore' })
        .getAttribute('href'),
    ).toBe('/explore');
  });

  test('the library of this node leads to what it shares in My Library', () => {
    answering({ data: [openstax, oapen] }, { name: 'OpenStax College', channel: 'ome.openstax' });
    renderLibrary('/libraries/OpenStax');
    expect(screen.getByText(/This is the library of this node/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'See what it shares in My Library' }).getAttribute('href')).toBe(
      '/my-library/shared',
    );
  });

  test('another library does not say it is the library of this node', () => {
    answering({ data: [openstax, oapen] });
    renderLibrary('/libraries/OpenStax');
    expect(screen.queryByText(/This is the library of this node/)).toBeNull();
  });

  test('moves an old link with a channel to the page of its library', () => {
    answering({ data: [openstax, oapen] });
    const router = renderLibrary('/libraries/ome.oapen_books');
    expect(router.state.location.pathname).toBe('/libraries/OAPEN');
  });

  test('a library name with a slash or an ampersand survives the link and the redirect', () => {
    const iskme = { ...oapen, library: 'OER Commons / R&D' };
    answering({ data: [iskme] });
    renderLibrary(libraryPath('OER Commons / R&D'));
    expect(screen.getByRole('heading', { level: 1, name: 'OER Commons / R&D' })).toBeTruthy();
  });

  test('an old link with a channel of such a library lands on the library, not on missing', () => {
    const iskme = { ...oapen, library: 'OER Commons / R&D' };
    answering({ data: [iskme] });
    renderLibrary('/libraries/ome.oapen_books');
    expect(screen.getByRole('heading', { level: 1, name: 'OER Commons / R&D' })).toBeTruthy();
  });

  test('a library without channels here says so and leads to Explore', () => {
    answering({ data: [openstax] });
    renderLibrary('/libraries/Nobody');
    expect(screen.getByRole('heading', { level: 1, name: 'This library is not on this node' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Explore every channel' }).getAttribute('href')).toBe('/explore');
  });

  test('the breadcrumb says Library, not the segment of the URL, until the library is found', () => {
    answering({ data: [openstax] });
    renderLibrary('/libraries/Nobody');
    const breadcrumb = within(screen.getByRole('navigation', { name: 'Breadcrumb' }));
    expect(breadcrumb.getByText('Library').getAttribute('aria-current')).toBe('page');
    expect(breadcrumb.queryByText('Nobody')).toBeNull();
  });

  test('keeps an h1 while it loads', () => {
    answering({ isPending: true });
    renderLibrary('/libraries/OAPEN');
    expect(screen.getByRole('heading', { level: 1, name: 'Library' })).toBeTruthy();
  });

  test('an older cached list without the library is fetched again instead of saying it is missing', () => {
    const refetch = vi.fn();
    answering({ data: [oapen], dataUpdatedAt: 0, refetch });
    renderLibrary('/libraries/OpenStax');
    expect(refetch).toHaveBeenCalled();
    expect(screen.queryByText('This library is not on this node')).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Library' })).toBeTruthy();
  });

  test('a failed refresh of a list without the library says the library could not be loaded', () => {
    answering({ data: [oapen], isError: true, error: new ApiError('offline', { kind: 'network' }) });
    renderLibrary('/libraries/OpenStax');
    expect(screen.getByRole('heading', { level: 1, name: 'The library could not be loaded' })).toBeTruthy();
  });

  test('a node that fails says why and can try again', async () => {
    const refetch = vi.fn();
    answering({ isError: true, error: new ApiError('offline', { kind: 'network' }), refetch });
    renderLibrary('/libraries/OAPEN');
    expect(screen.getByRole('heading', { level: 1, name: 'The library could not be loaded' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalled();
  });
});
