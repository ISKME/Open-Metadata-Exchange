import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';
import { ApiError } from '@/api';
import type * as ResourceModule from '@/entities/resource';
import { useResources } from '@/entities/resource';
import { biology, python, resultOf } from '@/entities/resource/model/fixtures';
import { ThemeWrapper } from '@/shared/testing/ThemeWrapper';
import { SearchPage } from './SearchPage';

vi.mock('@/entities/resource', async (importOriginal) => ({
  ...(await importOriginal<typeof ResourceModule>()),
  useResources: vi.fn(),
}));

type ResourcesQuery = ReturnType<typeof useResources>;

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
  render(<RouterProvider router={router} />, { wrapper: ThemeWrapper });
  return router;
}

const at = (router: ReturnType<typeof renderSearch>) => router.state.location.pathname + router.state.location.search;

describe('SearchPage', () => {
  test('searches for the query and the channels in the URL and lists the results', () => {
    answering({ data: resultOf([biology, python]) });
    renderSearch('/search?q=python&channel=ome.openstax');

    expect(useResources).toHaveBeenCalledWith({ query: 'python', channels: ['ome.openstax'] });
    expect(screen.getByRole('heading', { level: 1, name: 'Search' })).toBeTruthy();
    expect(screen.getByRole<HTMLInputElement>('searchbox', { name: 'Search resources on OME' }).value).toBe('python');
    expect(screen.getByRole('status').textContent).toBe('2 resources for “python”');
    expect(screen.getByRole('link', { name: 'Biology 2e' }).getAttribute('href')).toBe(
      '/channels/ome.openstax/resources/1',
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Think Python' })).toBeTruthy();
  });

  test('a channel the node does not know shows ticked, so it can be removed', async () => {
    answering({ data: resultOf([]) });
    const router = renderSearch('/search?q=python&channel=ome.gone');

    await userEvent.click(screen.getByRole('checkbox', { name: 'ome.gone (0)', checked: true }));

    expect(at(router)).toBe('/search?q=python');
  });

  test('reads the query of an old f.search link', () => {
    answering({ data: resultOf([]) });
    renderSearch('/search?f.search=biology');
    expect(useResources).toHaveBeenCalledWith({ query: 'biology', channels: [] });
  });

  test('names each channel by its name, else by its slug, and links the card to its channel', () => {
    answering({ data: resultOf([biology, python]) });
    renderSearch();
    const [first, second] = screen.getAllByRole('article');
    if (!first || !second) throw new Error('Expected two cards');
    expect(within(first).getByRole('link', { name: 'OpenStax' }).getAttribute('href')).toBe(
      '/collection-details/ome.openstax/0/resources',
    );
    expect(within(second).getByRole('link', { name: 'ome.oapen_books' })).toBeTruthy();
  });

  test('says how many it shows when there are more results than fit', () => {
    answering({ data: resultOf([biology], 45) });
    renderSearch();
    expect(screen.getByRole('status').textContent).toBe('1 of 45 resources for “python”');
  });

  test('the checkboxes follow the channels of the URL, also before the new results come', () => {
    answering({ data: resultOf([biology, python]), isPlaceholderData: true });
    renderSearch('/search?q=python&channel=ome.oapen_books');
    expect(screen.getByRole('checkbox', { name: 'ome.oapen_books (1)' })).toHaveProperty('checked', true);
    expect(screen.getByRole('checkbox', { name: 'OpenStax (1)' })).toHaveProperty('checked', false);
    expect(screen.getByRole('button', { name: 'Filters (1)', hidden: true })).toBeTruthy();
  });

  test('a channel checkbox adds the channel to the URL and keeps the query', async () => {
    answering({ data: resultOf([biology, python]) });
    const router = renderSearch();
    const channel = within(screen.getByRole('group', { name: 'Channel' }));

    await userEvent.click(channel.getByRole('checkbox', { name: 'OpenStax (1)' }));

    expect(at(router)).toBe('/search?q=python&channel=ome.openstax');
  });

  test('Clear filters shows only when a channel is selected, and keeps the query', async () => {
    answering({ data: resultOf([biology]) });
    const router = renderSearch('/search?q=python&channel=ome.openstax');

    expect(screen.getByRole('checkbox', { name: 'OpenStax (1)' })).toHaveProperty('checked', true);
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));

    expect(at(router)).toBe('/search?q=python');
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('status'));
  });

  test('a new search keeps the selected channels', async () => {
    answering({ data: resultOf([]) });
    const router = renderSearch('/search?q=python&channel=ome.openstax');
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

  test('on a phone the filter opens behind a button that says if it is open', async () => {
    answering({ data: resultOf([biology]) });
    renderSearch();
    const toggle = screen.getByRole('button', { name: 'Filters', hidden: true });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(document.getElementById(toggle.getAttribute('aria-controls') ?? '')?.tagName).toBe('FIELDSET');

    await userEvent.click(toggle);

    expect(toggle.getAttribute('aria-expanded')).toBe('true');
  });

  test('says when nothing matches', () => {
    answering({ data: resultOf([]) });
    renderSearch();
    expect(screen.getByRole('status').textContent).toBe('0 resources for “python”');
    expect(screen.getByText('No resources found')).toBeTruthy();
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
