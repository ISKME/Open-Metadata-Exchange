import type { Schemas } from '@/api';
import {
  resourcePath,
  resultSummary,
  searchRequest,
  searchResultOf,
  searchStatus,
  updatedOn,
  type Resource,
} from './resource';

function answer(filters: Schemas['Filter'][], items: Resource[] = [], count = items.length) {
  return {
    resources: {
      items,
      filters,
      sortBy: 'timestamp',
      sortByOptions: [],
      pagination: { count, numPages: 1, page: 1, perPage: 30, perPageOptions: [30] },
    },
  } as unknown as Schemas['ChannelResourcesResponse'];
}

const channelFilter: Schemas['Filter'] = {
  name: 'Channel',
  keyword: 'channel',
  items: [
    { name: 'OpenStax', slug: 'ome.openstax', isSelected: true, numResources: 2, level: 0, icons: [] },
    { name: 'Odisee', slug: 'ome.odisee', isSelected: false, numResources: 0, level: 0, icons: [] },
  ],
};

describe('searchRequest', () => {
  test('sends the query, every channel and the page size', () => {
    const { url, params } = searchRequest({ query: 'cell biology', channels: ['ome.openstax', 'ome.odisee'] }, 3);
    expect(url).toBe('/api/imls/v2/resources/');
    expect(params.toString()).toBe('f.search=cell+biology&channel=ome.openstax&channel=ome.odisee&per_page=3');
  });

  test('sends an empty query as an empty f.search', () => {
    expect(searchRequest({ query: '', channels: [] }).params.toString()).toBe('f.search=');
  });
});

describe('searchResultOf', () => {
  test('takes the resources, the total and the channels with their counts', () => {
    const result = searchResultOf(answer([channelFilter], [], 45));
    expect(result.total).toBe(45);
    expect(result.channels).toEqual([
      { slug: 'ome.openstax', name: 'OpenStax', count: 2 },
      { slug: 'ome.odisee', name: 'Odisee', count: 0 },
    ]);
  });

  test('throws when the answer has no channel filter', () => {
    expect(() => searchResultOf(answer([]))).toThrow('no channel filter');
  });
});

test('resourcePath links to the resource page', () => {
  expect(resourcePath({ channel: 'ome.openstax', id: 1 })).toBe('/channels/ome.openstax/resources/1');
});

test('updatedOn gives the day of the card in UTC', () => {
  expect(updatedOn('2026-12-03T23:30:00Z')).toBe('Updated Dec 3, 2026');
});

test.each([
  [0, 0, '', '0 resources'],
  [1, 1, '', '1 resource'],
  [3, 3, 'python', '3 resources for “python”'],
  [45, 30, 'python', '30 of 45 resources for “python”'],
])('resultSummary of %i total, %i shown, "%s" is "%s"', (total, shown, query, text) => {
  expect(resultSummary(total, shown, query)).toBe(text);
});

describe('searchStatus', () => {
  const result = { resources: [], total: 0, channels: [] };

  test('says it is searching, also while the old results stay on screen', () => {
    expect(searchStatus({ query: 'python', result, searching: true })).toBe('Searching…');
  });

  test('gives the summary of the results', () => {
    expect(searchStatus({ query: 'python', result, searching: false })).toBe('0 resources for “python”');
  });

  test('is empty when the search failed', () => {
    expect(searchStatus({ query: 'python', result: undefined, searching: false })).toBe('');
  });
});
