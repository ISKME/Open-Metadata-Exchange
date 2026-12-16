import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';
import { ApiError } from '@/api';
import type * as ChannelModule from '@/entities/channel';
import { useChannels } from '@/entities/channel';
import type * as UseChannelsModule from '@/entities/channel/api/useChannels';
import { useNodeLibrary } from '@/entities/channel/api/useChannels';
import { oapen, openstax } from '@/entities/channel/model/fixtures';
import { AppWrapper } from '@/shared/testing/AppWrapper';
import { chooseOption } from '@/shared/testing/chooseOption';
import { ExplorePage } from './ExplorePage';

vi.mock('@/entities/channel', async (importOriginal) => ({
  ...(await importOriginal<typeof ChannelModule>()),
  useChannels: vi.fn(),
}));
vi.mock('@/entities/channel/api/useChannels', async (importOriginal) => ({
  ...(await importOriginal<typeof UseChannelsModule>()),
  useNodeLibrary: vi.fn(),
}));

type ChannelsQuery = ReturnType<typeof useChannels>;

function answering(query: Partial<ChannelsQuery>, nodeChannel = 'ome.odisee') {
  vi.mocked(useNodeLibrary).mockReturnValue({ data: { name: 'Odisee', channel: nodeChannel } } as ReturnType<
    typeof useNodeLibrary
  >);
  vi.mocked(useChannels).mockReturnValue({
    isPending: false,
    isError: false,
    refetch: vi.fn(),
    ...query,
  } as ChannelsQuery);
}

function renderExplore(url = '/explore') {
  const router = createMemoryRouter(
    [
      { path: '/explore', element: <ExplorePage /> },
      { path: '*', element: <p>Went elsewhere</p> },
    ],
    { initialEntries: [url] },
  );
  render(<RouterProvider router={router} />, { wrapper: AppWrapper });
  return router;
}

describe('ExplorePage', () => {
  test('the library of a channel links to the library page', () => {
    answering({ data: [oapen] });
    renderExplore();
    expect(screen.getByRole('link', { name: 'OAPEN' }).getAttribute('href')).toBe('/libraries/OAPEN');
  });

  test('a channel with a blank library names no library', () => {
    answering({ data: [{ ...oapen, library: ' ' }] });
    renderExplore();
    const row = within(screen.getByRole('article'));
    expect(row.getByText('No resources yet')).toBeTruthy();
    expect(row.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/channels/ome.oapen_books']);
  });

  test('lists every channel with its library, its counter and a Subscribe button', () => {
    answering({ data: [openstax, oapen] });
    renderExplore();

    expect(screen.getByRole('heading', { level: 1, name: 'Explore channels' })).toBeTruthy();
    expect(screen.getByText('2 channels')).toBeTruthy();
    const rows = screen.getAllByRole('article');
    expect(rows.map((row) => within(row).getByRole('heading', { level: 2 }).textContent)).toEqual([
      'OAPEN Library',
      'OpenStax',
    ]);
    const [oapenRow, openstaxRow] = rows;
    if (!oapenRow || !openstaxRow) throw new Error('Expected two rows');
    expect(within(openstaxRow).getByRole('heading', { level: 2 }).querySelector('a')?.getAttribute('href')).toBe(
      '/channels/ome.openstax',
    );
    expect(openstaxRow.textContent).toContain('by OpenStax · 2 resources · updated 1 Dec 2026');
    expect(oapenRow.textContent).toContain('by OAPEN · No resources yet');
    expect(screen.getByRole('button', { name: 'Subscribe to OpenStax' })).toBeTruthy();
  });

  test('the channel of this node has no Subscribe, every other channel has', () => {
    answering({ data: [openstax, oapen] }, openstax.slug);
    renderExplore();
    expect(screen.queryByRole('button', { name: 'Subscribe to OpenStax' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Subscribe to OAPEN Library' })).toBeTruthy();
  });

  test('each channel shows whether the library subscribes to it', () => {
    answering({ data: [{ ...openstax, subscribed: true }, oapen] });
    renderExplore();

    expect(screen.getByRole('button', { name: 'Subscribed to OpenStax, press to unsubscribe' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Subscribe to OAPEN Library' })).toBeTruthy();
  });

  test('the filter field narrows the list while typing, without a step in the history for each letter', async () => {
    answering({ data: [openstax, oapen] });
    const router = renderExplore();

    await userEvent.type(screen.getByRole('searchbox', { name: 'Filter channels' }), 'oapen');

    expect(router.state.location.search).toBe('?filter=oapen');
    expect(router.state.historyAction).toBe('REPLACE');
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByText('1 channel')).toBeTruthy();
  });

  test('the library, subject and sort selects put their choice in the URL', async () => {
    answering({ data: [openstax, oapen] });
    const router = renderExplore('/explore?page=2');

    await chooseOption(screen.getByRole('combobox', { name: 'Library', hidden: true }), 'OAPEN');
    expect(router.state.location.search).toBe('?library=OAPEN');
    await chooseOption(screen.getByRole('combobox', { name: 'Subject', hidden: true }), 'Mathematics');
    await chooseOption(screen.getByRole('combobox', { name: 'Sort', hidden: true }), 'Name A to Z');

    expect(router.state.location.search).toBe('?library=OAPEN&subject=Mathematics&sort=name');
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Filters (2)', hidden: true })).toBeTruthy();
  });

  test('without a match it says so and clears the filters', async () => {
    answering({ data: [openstax, oapen] });
    const router = renderExplore('/explore?filter=nothing&sort=name');

    expect(screen.getByText('No channels match these filters')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));

    expect(router.state.location.search).toBe('?sort=name');
    expect(screen.getAllByRole('article')).toHaveLength(2);
  });

  test('shows ten channels per page with links to the other pages', () => {
    const many = Array.from({ length: 12 }, (_, index) => ({ ...openstax, slug: `ome.c${index}`, name: `C${index}` }));
    answering({ data: many });
    renderExplore('/explore?page=2');

    expect(screen.getByText('12 channels · page 2 of 2')).toBeTruthy();
    expect(screen.getAllByRole('article')).toHaveLength(2);
    const pages = within(screen.getByRole('navigation', { name: 'Pages of channels' }));
    expect(pages.getByRole('link', { name: 'Previous' }).getAttribute('href')).toBe('/explore');
    expect(pages.queryByRole('link', { name: 'Next' })).toBeNull();
  });

  test('a page link moves focus to the channel count, as the link may be gone on the new page', async () => {
    const many = Array.from({ length: 12 }, (_, index) => ({ ...openstax, slug: `ome.c${index}`, name: `C${index}` }));
    answering({ data: many });
    renderExplore();

    await userEvent.click(screen.getByRole('link', { name: 'Next' }));
    expect(document.activeElement?.textContent).toBe('12 channels · page 2 of 2');
  });

  test('shows the initials of a channel without a logo, hidden from screen readers', () => {
    answering({ data: [oapen] });
    renderExplore();

    const tileText = screen.getByText('OB');
    expect(tileText.closest('[aria-hidden="true"]')).toBeTruthy();
  });

  test('says when it is loading', () => {
    answering({ isPending: true });
    renderExplore();
    expect(screen.getByRole('status').textContent).toContain('Loading channels');
  });

  test('says when there is no channel', () => {
    answering({ data: [] });
    renderExplore();
    expect(screen.getByText('No channels yet')).toBeTruthy();
    expect(screen.queryByRole('list')).toBeNull();
  });

  test('says when the channels could not be loaded and why, with a retry', async () => {
    const refetch = vi.fn();
    answering({ isError: true, error: new ApiError('offline', { kind: 'network' }), refetch });
    renderExplore();

    expect(screen.getByRole('alert').textContent).toContain('The channels could not be loaded');
    expect(screen.getByRole('alert').textContent).toContain('Check your connection');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  test('keeps the list when a refresh fails, and offers a retry', () => {
    answering({
      data: [openstax],
      isError: true,
      error: new ApiError('500', { kind: 'http', status: 500, body: null }),
    });
    renderExplore();

    expect(screen.getByRole('alert').textContent).toContain('The list could not be refreshed');
    expect(screen.getByRole('alert').textContent).toContain('The node had a problem');
    expect(screen.getByRole('heading', { level: 2, name: 'OpenStax' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});
