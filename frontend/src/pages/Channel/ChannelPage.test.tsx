import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';
import { ApiError } from '@/api';
import { useChannels, useNodeLibrary } from '@/entities/channel/api/useChannels';
import { oapen, openstax } from '@/entities/channel/model/fixtures';
import type * as ResourceModule from '@/entities/resource';
import { useResources } from '@/entities/resource';
import { biology, resultOf } from '@/entities/resource/model/fixtures';
import { AppWrapper } from '@/shared/testing/AppWrapper';
import { chooseOption } from '@/shared/testing/chooseOption';
import { ChannelPage } from './ChannelPage';

vi.mock('@/entities/channel/api/useChannels', () => ({ useChannels: vi.fn(), useNodeLibrary: vi.fn() }));
vi.mock('@/entities/resource', async (importOriginal) => ({
  ...(await importOriginal<typeof ResourceModule>()),
  useResources: vi.fn(),
}));

const loaded = { isPending: false, isFetching: false, isError: false, dataUpdatedAt: Infinity, refetch: vi.fn() };

function answering(
  channels: Partial<ReturnType<typeof useChannels>>,
  resources: Partial<ReturnType<typeof useResources>> = { data: resultOf([biology]) },
  nodeLibrary = { name: 'Odisee', channel: 'ome.odisee' },
) {
  vi.mocked(useNodeLibrary).mockReturnValue({ data: nodeLibrary } as ReturnType<typeof useNodeLibrary>);
  vi.mocked(useChannels).mockReturnValue({ ...loaded, ...channels } as ReturnType<typeof useChannels>);
  vi.mocked(useResources).mockReturnValue({ ...loaded, ...resources } as ReturnType<typeof useResources>);
}

function renderChannel(url = '/channels/ome.openstax') {
  const router = createMemoryRouter([{ path: '/channels/:channel', element: <ChannelPage /> }], {
    initialEntries: [url],
  });
  render(<RouterProvider router={router} />, { wrapper: AppWrapper });
  return router;
}

const at = (router: ReturnType<typeof renderChannel>) => router.state.location.pathname + router.state.location.search;

describe('ChannelPage', () => {
  test('the channel of this node says Your library instead of Subscribe and Save, and leads to My Library', () => {
    answering({ data: [openstax, oapen] }, undefined, { name: 'OpenStax College', channel: 'ome.openstax' });
    renderChannel();

    expect(screen.queryByRole('button', { name: /^Subscribe/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Save to My Library/ })).toBeNull();
    expect(screen.getAllByText(/^Your library/)).toHaveLength(1);
    expect(screen.getByText(/The library of this node shares its resources in this channel/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'See what it shares in My Library' }).getAttribute('href')).toBe(
      '/my-library/shared',
    );
  });

  test('names the channel in the header, with its library, counter and Subscribe', () => {
    answering({ data: [openstax, oapen] });
    renderChannel();

    expect(screen.getByRole('heading', { level: 1, name: 'OpenStax' })).toBeTruthy();
    expect(screen.getByText('2 resources · updated 1 Dec 2026', { exact: false })).toBeTruthy();
    const libraryLinks = screen
      .getAllByRole('link', { name: 'OpenStax' })
      .filter((link) => !link.closest('nav'))
      .map((link) => link.getAttribute('href'));
    expect(libraryLinks).toEqual(['/libraries/OpenStax']);
    expect(screen.getByRole('button', { name: 'Subscribe to OpenStax' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Save to My Library/ }).length).toBeGreaterThan(0);
    expect(screen.queryByText(/^Your library/)).toBeNull();
    const breadcrumb = within(screen.getByRole('navigation', { name: 'Breadcrumb' }));
    expect(breadcrumb.getByRole('link', { name: 'Explore' }).getAttribute('href')).toBe('/explore');
    expect(breadcrumb.getByRole('link', { name: 'OpenStax' }).getAttribute('href')).toBe('/libraries/OpenStax');
    expect(
      screen.getByRole('navigation', { name: 'Breadcrumb' }).querySelector('[aria-current="page"]')?.textContent,
    ).toBe('OpenStax');
  });

  test('searches the resources of this channel with the search of the URL', () => {
    answering({ data: [openstax] });
    renderChannel('/channels/ome.openstax?q=cells&subject=Biology&sort=title&page=2&channel=ome.other');

    expect(useResources).toHaveBeenCalledWith({
      query: 'cells',
      channels: ['ome.openstax'],
      subjects: ['Biology'],
      sort: 'title',
      page: 2,
    });
    const resources = within(screen.getByRole('region', { name: 'Resources' }));
    expect(resources.getByRole('heading', { level: 3, name: 'Biology 2e' })).toBeTruthy();
    expect(resources.getByRole('status').textContent).toBe('1 resource for “cells”');
    expect(screen.getByRole('button', { name: 'Filters (1)', hidden: true })).toBeTruthy();
  });

  test('a row leaves out the channel, as every row has the same one', () => {
    answering({ data: [openstax] });
    renderChannel();
    expect(within(screen.getByRole('article')).getByText('3 Dec 2026')).toBeTruthy();
  });

  test('the filter field searches inside the channel while typing, without a step in the history per letter', async () => {
    answering({ data: [openstax] });
    const router = renderChannel('/channels/ome.openstax?page=2');

    await userEvent.type(screen.getByRole('searchbox', { name: 'Filter this channel' }), 'cell');

    expect(at(router)).toBe('/channels/ome.openstax?q=cell');
    expect(router.state.historyAction).toBe('REPLACE');
  });

  test('the filter asks the node once the typing stops, not on every key', async () => {
    answering({ data: [openstax] });
    renderChannel();
    const asked = () => vi.mocked(useResources).mock.calls.map(([search]) => search.query);

    await userEvent.type(screen.getByRole('searchbox', { name: 'Filter this channel' }), 'cell');

    expect(asked()).not.toContain('c');
    expect(asked()).not.toContain('cel');
    await waitFor(() => expect(asked()).toContain('cell'));
  });

  test('the subject and sort selects put their choice in the URL', async () => {
    answering({ data: [openstax] });
    const router = renderChannel();

    await chooseOption(screen.getByRole('combobox', { name: 'Subject', hidden: true }), 'Biology');
    expect(at(router)).toBe('/channels/ome.openstax?subject=Biology');
    await chooseOption(screen.getByRole('combobox', { name: 'Subject', hidden: true }), 'All subjects');
    await chooseOption(screen.getByRole('combobox', { name: 'Sort', hidden: true }), 'Oldest first');
    expect(at(router)).toBe('/channels/ome.openstax?sort=oldest');
  });

  test('links to the other pages of resources', () => {
    answering({ data: [openstax] }, { data: { ...resultOf([biology], 45), page: 1, pageCount: 2 } });
    renderChannel();
    const pages = within(screen.getByRole('navigation', { name: 'Pages of resources' }));
    expect(pages.getByRole('link', { name: 'Next' }).getAttribute('href')).toBe('/channels/ome.openstax?page=2');
  });

  test('a page link keeps the filter, subject and sort of the reader', () => {
    answering({ data: [openstax] }, { data: { ...resultOf([biology], 45), page: 1, pageCount: 2 } });
    renderChannel('/channels/ome.openstax?q=cells&subject=Biology&sort=title');
    const pages = within(screen.getByRole('navigation', { name: 'Pages of resources' }));
    expect(pages.getByRole('link', { name: 'Next' }).getAttribute('href')).toBe(
      '/channels/ome.openstax?q=cells&subject=Biology&sort=title&page=2',
    );
  });

  test('a page link moves focus to the resource count, as the link may be gone on the new page', async () => {
    answering({ data: [openstax] }, { data: { ...resultOf([biology], 45), page: 1, pageCount: 2 } });
    renderChannel();
    await userEvent.click(screen.getByRole('link', { name: 'Next' }));
    expect(document.activeElement).toBe(within(screen.getByRole('region', { name: 'Resources' })).getByRole('status'));
  });

  test('a page past the last one links to the last page', () => {
    answering({ data: [openstax] }, { data: { ...resultOf([], 3), page: 4, pageCount: 1 } });
    renderChannel('/channels/ome.openstax?page=4');
    expect(screen.getByRole('link', { name: 'Go to page 1' }).getAttribute('href')).toBe('/channels/ome.openstax');
  });

  test('a channel the node does not have says so and leads to Explore', () => {
    answering({ data: [oapen] });
    renderChannel();
    expect(screen.getByRole('heading', { level: 1, name: 'This channel is not on this node' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Explore every channel' }).getAttribute('href')).toBe('/explore');
    expect(screen.queryByRole('region', { name: 'Resources' })).toBeNull();
  });

  test('while the channel loads the page keeps its h1, the resources load too and the breadcrumb says Channel, not the slug', () => {
    answering({ isPending: true }, { isPending: true });
    renderChannel();
    const breadcrumb = within(screen.getByRole('navigation', { name: 'Breadcrumb' }));
    expect(breadcrumb.getByText('Channel').getAttribute('aria-current')).toBe('page');
    expect(breadcrumb.queryByText('ome.openstax')).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Channel' })).toBeTruthy();
    expect(screen.getByText('Loading the resources…')).toBeTruthy();
  });

  test('a channel that could not be loaded says why and can try again', async () => {
    const refetch = vi.fn();
    answering({ isError: true, error: new ApiError('offline', { kind: 'network' }), refetch });
    renderChannel();

    expect(screen.getByRole('heading', { level: 1, name: 'The channel could not be loaded' })).toBeTruthy();
    await userEvent.click(screen.getAllByRole('button', { name: 'Try again' })[0] as HTMLElement);
    expect(refetch).toHaveBeenCalled();
  });

  test('resources that could not be loaded say why', () => {
    answering({ data: [openstax] }, { isError: true, error: new ApiError('offline', { kind: 'network' }) });
    renderChannel();
    expect(screen.getByText('The resources could not be loaded')).toBeTruthy();
  });

  test('says when nothing in the channel matches', () => {
    answering({ data: [openstax] }, { data: resultOf([]) });
    renderChannel('/channels/ome.openstax?q=nothing');
    expect(screen.getByText('No resources found')).toBeTruthy();
    expect(screen.getByText('Try other words, or another subject.')).toBeTruthy();
  });

  test('an empty channel without a filter says so, without asking for other words', () => {
    answering({ data: [openstax] }, { data: resultOf([]) });
    renderChannel();
    expect(screen.getByText('This channel has no resources yet')).toBeTruthy();
    expect(screen.queryByText('Try other words, or another subject.')).toBeNull();
  });

  test('a cached list from before the page opened is fetched again before the channel counts as missing', () => {
    const refetch = vi.fn();
    answering({ data: [oapen], dataUpdatedAt: 0, refetch });
    renderChannel();
    expect(refetch).toHaveBeenCalled();
    expect(screen.queryByText('This channel is not on this node')).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Channel' })).toBeTruthy();
  });

  test('an older list without the channel waits for its refresh instead of saying the channel is missing', () => {
    answering({ data: [oapen], isFetching: true });
    renderChannel();
    expect(screen.getByRole('heading', { level: 1, name: 'Channel' })).toBeTruthy();
    expect(screen.queryByText('This channel is not on this node')).toBeNull();
  });

  test('a failed refresh of an older list without the channel says the channel could not be loaded', () => {
    answering({ data: [oapen], isError: true, error: new ApiError('offline', { kind: 'network' }) });
    renderChannel();
    expect(screen.getByRole('heading', { level: 1, name: 'The channel could not be loaded' })).toBeTruthy();
    expect(screen.queryByText('This channel is not on this node')).toBeNull();
  });
});
