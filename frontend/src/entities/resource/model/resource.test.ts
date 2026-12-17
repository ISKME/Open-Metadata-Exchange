import type { SearchState } from '@/shared/config/routes';
import { biology, biologyItem, channelFilter, resourcesAnswer as answer, resultOf, subjectFilter } from './fixtures';
import {
  resourceIdOf,
  resourceListOf,
  resourceOf,
  resourcePath,
  resultSummary,
  searchRequest,
  searchResultOf,
  searchStatus,
} from './resource';

const NEW_SEARCH: SearchState = { query: '', channels: [], subjects: [], sort: 'newest', page: 1 };

describe('searchRequest', () => {
  test('sends the query, every channel and subject, the sort, the page and the page size', () => {
    const { url, params } = searchRequest(
      {
        query: 'cell biology',
        channels: ['ome.openstax', 'ome.odisee'],
        subjects: ['Biology'],
        sort: 'title',
        page: 2,
      },
      3,
    );
    expect(url).toBe('/api/imls/v2/resources/');
    expect(params.toString()).toBe(
      'f.search=cell+biology&sort=title&page=2&channel=ome.openstax&channel=ome.odisee&subject=Biology&per_page=3',
    );
  });

  test('sends an empty query as an empty f.search', () => {
    expect(searchRequest(NEW_SEARCH).params.toString()).toBe('f.search=&sort=newest&page=1');
  });
});

describe('resourceOf', () => {
  test('keeps only what a row of a resource shows, with the thumbnail as the logo of its channel', () => {
    expect(resourceOf(biologyItem)).toEqual(biology);
  });

  test('keeps the address of a saved card, and gives null without one', () => {
    const saved = resourceOf({ ...biologyItem, savedUrl: 'https://repo.example.org/items/1' });
    expect(saved.savedUrl).toBe('https://repo.example.org/items/1');
    expect(resourceOf({ ...biologyItem, savedUrl: null }).savedUrl).toBeNull();
  });
});

describe('resourceListOf', () => {
  test('reads the result and how many saved cards are no longer on this node', () => {
    const list = resourceListOf(answer([channelFilter, subjectFilter], [], 4, 2));
    expect(list.result.total).toBe(4);
    expect(list.notOnNode).toBe(2);
  });

  test('counts no missing cards when the answer leaves them out', () => {
    expect(resourceListOf(answer([channelFilter, subjectFilter])).notOnNode).toBe(0);
  });
});

describe('searchResultOf', () => {
  test('takes the resources, the total, the pages and both filters with their counts', () => {
    const result = searchResultOf(answer([channelFilter, subjectFilter], [], 45));
    expect(result).toEqual({
      resources: [],
      total: 45,
      page: 2,
      pageCount: 2,
      channels: [
        { slug: 'ome.openstax', name: 'OpenStax', count: 2 },
        { slug: 'ome.odisee', name: 'Odisee', count: 0 },
      ],
      subjects: [{ name: 'Biology', count: 3 }],
    });
  });

  test.each([
    ['channel', [subjectFilter]],
    ['subject', [channelFilter]],
  ])('throws when the answer has no %s filter', (keyword, filters) => {
    expect(() => searchResultOf(answer(filters))).toThrow(`no ${keyword} filter`);
  });
});

test('resourcePath names the resource by its title, with its number at the end', () => {
  expect(resourcePath({ channel: 'ome.odisee', id: 2, title: 'Accessible web design: a checklist' })).toBe(
    '/channels/ome.odisee/resources/accessible-web-design-a-checklist-2',
  );
  expect(resourcePath({ channel: 'ome.odisee', id: 3, title: '???' })).toBe('/channels/ome.odisee/resources/3');
});

test.each([
  ['accessible-web-design-a-checklist-2', '2'],
  ['python-3-15', '15'],
  ['2', '2'],
  ['biology', ''],
  ['2-or-one', ''],
  ['', ''],
])('resourceIdOf finds the number at the end of %s', (segment, id) => {
  expect(resourceIdOf(segment)).toBe(id);
});

describe('resultSummary', () => {
  test.each([
    [0, '', '0 resources'],
    [1, '', '1 resource'],
    [3, 'python', '3 resources for “python”'],
  ])('%i resources for "%s" is "%s"', (total, query, text) => {
    expect(resultSummary(resultOf([], total), query)).toBe(text);
  });

  test('names the page when there is more than one', () => {
    expect(resultSummary({ ...resultOf([], 45), page: 2, pageCount: 2 }, 'python')).toBe(
      '45 resources for “python” · page 2 of 2',
    );
  });
});

describe('searchStatus', () => {
  const result = resultOf([]);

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
