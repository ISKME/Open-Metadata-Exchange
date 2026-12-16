import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';
import { ApiError } from '@/api';
import type * as ResourceModule from '@/entities/resource';
import { useResources } from '@/entities/resource';
import { biology, python, resultOf } from '@/entities/resource/model/fixtures';
import { channelPath, type SearchState } from '@/shared/config/routes';
import { AppWrapper } from '@/shared/testing/AppWrapper';
import { SearchPage } from './SearchPage';

vi.mock('@/entities/resource', async (importOriginal) => ({
  ...(await importOriginal<typeof ResourceModule>()),
  useResources: vi.fn(),
}));

type ResourcesQuery = ReturnType<typeof useResources>;

const NEW_SEARCH: SearchState = { query: '', channels: [], subjects: [], sort: 'newest', page: 1 };

function answering(query: Partial<ResourcesQuery>) {
  vi.mocked(useResources).mockReturnValue({
    isPending: false,
    isError: false,
    refetch: vi.fn(),
    ...query,
  } as ResourcesQuery);
}

function renderSearch(url = '/search?q=python') {
  const router = createMemoryRouter([{ path: '/search', element: <SearchPage /> }], { initialEntries: [url] });
  render(<RouterProvider router={router} />, { wrapper: AppWrapper });
  return router;
}

const at = (router: ReturnType<typeof renderSearch>) => router.state.location.pathname + router.state.location.search;
const filterGroup = (legend: string) => within(screen.getByRole('group', { name: legend }));

describe('SearchPage', () => {
  test('searches for the query, the filters, the sort and the page of the URL and lists the results', () => {
    answering({ data: resultOf([biology, python]) });
    renderSearch('/search?q=python&channel=ome.openstax&subject=Biology&sort=title&page=2');

    expect(useResources).toHaveBeenCalledWith({
      query: 'python',
      channels: ['ome.openstax'],
      subjects: ['Biology'],
      sort: 'title',
      page: 2,
    });
    expect(screen.getByRole('heading', { level: 1, name: 'Search' })).toBeTruthy();
    expect(screen.getByRole<HTMLInputElement>('searchbox', { name: 'Search resources on OME' }).value).toBe('python');
    expect(screen.getByRole('status').textContent).toBe('2 resources for “python”');
    expect(screen.getByRole('link', { name: 'Biology 2e' }).getAttribute('href')).toBe(
      '/channels/ome.openstax/resources/1',
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Think Python' })).toBeTruthy();
  });

  test('each row links to its channel, by its name or else its slug', () => {
    answering({ data: resultOf([biology, python]) });
    renderSearch();
    const [first, second] = screen.getAllByRole('article');
    if (!first || !second) throw new Error('Expected two rows');
    expect(within(first).getByRole('link', { name: 'OpenStax' }).getAttribute('href')).toBe(
      channelPath('ome.openstax'),
    );
    expect(within(second).getByRole('link', { name: 'ome.oapen_books' }).getAttribute('href')).toBe(
      channelPath('ome.oapen_books'),
    );
  });

  test('a resource opened from the results remembers them, for its way back', async () => {
    answering({ data: resultOf([biology], 40) });
    const url = '/search?q=python&subject=Biology&page=2';
    const router = createMemoryRouter(
      [
        { path: '/search', element: <SearchPage /> },
        { path: '/channels/:channel/resources/:id', element: <p>Resource</p> },
      ],
      { initialEntries: [url] },
    );
    render(<RouterProvider router={router} />, { wrapper: AppWrapper });

    await userEvent.click(screen.getByRole('link', { name: 'Biology 2e' }));

    expect(router.state.location.state).toEqual({ fromSearch: url });
  });

  test('each row shows the subjects of its resource and a Save button', () => {
    answering({ data: resultOf([biology]) });
    renderSearch();
    const row = within(screen.getByRole('article'));
    expect(within(row.getByRole('list', { name: 'Subjects' })).getByText('Biology')).toBeTruthy();
    expect(row.getByRole('button', { name: 'Save: Biology 2e' })).toBeTruthy();
  });

  test('reads the query of an old f.search link', () => {
    answering({ data: resultOf([]) });
    renderSearch('/search?f.search=biology');
    expect(useResources).toHaveBeenCalledWith({ ...NEW_SEARCH, query: 'biology' });
  });

  test('names the page when there is more than one, and links to the others', () => {
    answering({ data: { ...resultOf([biology], 45), page: 2, pageCount: 3 } });
    renderSearch('/search?q=python&page=2');

    expect(screen.getByRole('status').textContent).toBe('45 resources for “python” · page 2 of 3');
    const pages = within(screen.getByRole('navigation', { name: 'Pages of results' }));
    expect(pages.getByRole('link', { name: 'Page 2' }).getAttribute('aria-current')).toBe('page');
    expect(pages.getByRole('link', { name: 'Previous' }).getAttribute('href')).toBe('/search?q=python');
    expect(pages.getByRole('link', { name: 'Next' }).getAttribute('href')).toBe('/search?q=python&page=3');
  });

  test('a page link moves focus to the result count, as the link may be gone on the new page', async () => {
    answering({ data: { ...resultOf([biology], 45), page: 2, pageCount: 3 } });
    renderSearch('/search?q=python&page=2');

    await userEvent.click(screen.getByRole('link', { name: 'Next' }));
    expect(document.activeElement).toBe(screen.getByRole('status'));
  });

  test('a page past the last one says so and links to the last page', () => {
    answering({ data: { ...resultOf([], 3), page: 9, pageCount: 1 } });
    renderSearch('/search?q=python&page=9');

    expect(screen.getByText('This page is past the last page of results')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('3 resources for “python”');
    expect(screen.queryByRole('navigation', { name: 'Pages of results' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Go to page 1' }).getAttribute('href')).toBe('/search?q=python');
  });

  test('a channel and a subject the node does not know show ticked, so they can be removed', async () => {
    answering({ data: resultOf([]) });
    const router = renderSearch('/search?q=python&channel=ome.gone&subject=Gone');

    await userEvent.click(filterGroup('Channel').getByRole('checkbox', { name: 'ome.gone 0', checked: true }));
    expect(at(router)).toBe('/search?q=python&subject=Gone');

    await userEvent.click(filterGroup('Subject area').getByRole('checkbox', { name: 'Gone 0', checked: true }));
    expect(at(router)).toBe('/search?q=python');
  });

  test('the checkboxes follow the filters of the URL, also before the new results come', () => {
    answering({ data: resultOf([biology, python]), isPlaceholderData: true });
    renderSearch('/search?q=python&channel=ome.oapen_books&subject=Biology');
    const channel = filterGroup('Channel');
    expect(channel.getByRole('checkbox', { name: 'ome.oapen_books 1' })).toHaveProperty('checked', true);
    expect(channel.getByRole('checkbox', { name: 'OpenStax 1' })).toHaveProperty('checked', false);
    expect(filterGroup('Subject area').getByRole('checkbox', { name: 'Biology 1' })).toHaveProperty('checked', true);
    expect(screen.getByRole('button', { name: 'Filters (2)', hidden: true })).toBeTruthy();
  });

  test('a checkbox adds its filter to the URL, keeps the query and goes back to the first page', async () => {
    answering({ data: resultOf([biology, python]) });
    const router = renderSearch('/search?q=python&page=3');

    await userEvent.click(filterGroup('Channel').getByRole('checkbox', { name: 'OpenStax 1' }));
    expect(at(router)).toBe('/search?q=python&channel=ome.openstax');

    await userEvent.click(filterGroup('Subject area').getByRole('checkbox', { name: 'Computer Science 1' }));
    expect(at(router)).toBe('/search?q=python&channel=ome.openstax&subject=Computer+Science');
  });

  test('each active filter is a chip that removes it, and focus goes to the count', async () => {
    answering({ data: resultOf([biology]) });
    const router = renderSearch('/search?q=python&channel=ome.openstax&subject=Biology');

    await userEvent.click(screen.getByRole('button', { name: 'Remove filter OpenStax' }));

    expect(at(router)).toBe('/search?q=python&subject=Biology');
    expect(document.activeElement).toBe(screen.getByRole('status'));
  });

  test('Clear filters shows only when a filter is active, and keeps the query and the sort', async () => {
    answering({ data: resultOf([biology]) });
    const router = renderSearch('/search?q=python&channel=ome.openstax&subject=Biology&sort=oldest');

    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));

    expect(at(router)).toBe('/search?q=python&sort=oldest');
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('status'));
  });

  test('the sort puts its choice in the URL and goes back to the first page', async () => {
    answering({ data: resultOf([biology]) });
    const router = renderSearch('/search?q=python&page=2');
    const [desktopSort] = screen.getAllByRole('combobox', { name: 'Sort', hidden: true });
    if (!desktopSort) throw new Error('Expected a sort');

    await userEvent.selectOptions(desktopSort, 'Title A to Z');

    expect(at(router)).toBe('/search?q=python&sort=title');
  });

  test('a new search keeps the filters', async () => {
    answering({ data: resultOf([]) });
    const router = renderSearch('/search?q=python&channel=ome.openstax&page=2');
    const field = screen.getByRole('searchbox', { name: 'Search resources on OME' });

    await userEvent.clear(field);
    await userEvent.type(field, 'cell biology{Enter}');

    expect(at(router)).toBe('/search?q=cell+biology&channel=ome.openstax');
    expect(document.activeElement).toBe(field);
  });

  test('an empty search shows every resource and keeps the channels', async () => {
    answering({ data: resultOf([]) });
    const router = renderSearch('/search?q=python&channel=ome.openstax');

    await userEvent.clear(screen.getByRole('searchbox', { name: 'Search resources on OME' }));
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));

    expect(at(router)).toBe('/search?channel=ome.openstax');
  });

  test('on a phone the filters and sort open behind a button that says if it is open', async () => {
    answering({ data: resultOf([biology]) });
    renderSearch();
    const toggle = screen.getByRole('button', { name: 'Filters', hidden: true });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    const panel = document.getElementById(toggle.getAttribute('aria-controls') ?? '');
    if (!panel) throw new Error('The button controls no panel');
    expect(within(panel).getAllByRole('group')).toHaveLength(2);

    await userEvent.click(toggle);

    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.textContent).toBe('Hide filters');
  });

  test('says when nothing matches', () => {
    answering({ data: resultOf([]) });
    renderSearch();
    expect(screen.getByRole('status').textContent).toBe('0 resources for “python”');
    expect(screen.getByText('No resources found')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Explore channels' }).getAttribute('href')).toBe('/explore');
    expect(screen.queryByRole('button', { name: 'Search without filters' })).toBeNull();
  });

  test('with filters and no results, a button searches again without the filters', async () => {
    answering({ data: resultOf([]) });
    const router = renderSearch('/search?q=python&channel=ome.openstax&sort=oldest');
    expect(screen.getByText('Try other words, or search without the filters.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Explore channels' }).getAttribute('href')).toBe('/explore');

    await userEvent.click(screen.getByRole('button', { name: 'Search without filters' }));

    expect(at(router)).toBe('/search?q=python&sort=oldest');
    expect(document.activeElement).toBe(screen.getByRole('status'));
  });

  test('shows that it is searching', () => {
    answering({ isPending: true });
    renderSearch();
    expect(screen.getByRole('status').textContent).toBe('Searching…');
  });

  test('a failed search says why and can try again', async () => {
    const refetch = vi.fn();
    answering({ isError: true, error: new ApiError('Network Error', { kind: 'network' }), refetch });
    renderSearch();

    expect(screen.getByText('The search could not be done')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalled();
  });

  test('says it is searching while the results of the last search stay on screen', () => {
    answering({ data: resultOf([biology]), isPlaceholderData: true });
    renderSearch();
    expect(screen.getByRole('status').textContent).toBe('Searching…');
    expect(screen.getByRole('link', { name: 'Biology 2e' })).toBeTruthy();
  });

  test('a failed refresh keeps the results on screen', () => {
    answering({ data: resultOf([biology]), isError: true, error: new ApiError('Network Error', { kind: 'network' }) });
    renderSearch();
    expect(screen.getByText('The results could not be refreshed')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Biology 2e' })).toBeTruthy();
  });
});
