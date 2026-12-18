import type { Channel } from '@/entities/channel';
import { oapen, openstax } from '@/entities/channel/model/fixtures';
import {
  activeFilterCount,
  CHANNELS_PER_PAGE,
  explorePath,
  exploreStateOf,
  hasFilters,
  libraryOptions,
  onPage,
  pageCountOf,
  shownChannels,
  subjectOptions,
  type ExploreState,
} from './exploreState';

const EVERYTHING: ExploreState = { text: '', library: '', subject: '', sort: 'updated', page: 1 };

const mit: Channel = {
  ...openstax,
  name: 'Metadata from MIT OpenCourseWare https://ocw.mit.edu',
  slug: 'ome.mit',
  library: 'MIT',
  subjects: ['Mathematics', 'Physics'],
  numResources: 9,
  lastModified: '2026-12-05T10:00:00Z',
};
const channels = [openstax, oapen, mit];
const slugs = (list: Channel[]) => list.map(({ slug }) => slug);

describe('exploreStateOf and explorePath', () => {
  test('a new Explore has no query', () => {
    expect(exploreStateOf('')).toEqual(EVERYTHING);
    expect(explorePath(EVERYTHING)).toBe('/explore');
  });

  test('read back what they write', () => {
    const state: ExploreState = {
      text: 'open books',
      library: 'OAPEN',
      subject: 'Art & design',
      sort: 'name',
      page: 2,
    };
    const path = explorePath(state);
    expect(path).toBe('/explore?filter=open+books&library=OAPEN&subject=Art+%26+design&sort=name&page=2');
    expect(exploreStateOf(new URL(path, 'http://x').search)).toEqual(state);
  });

  test('an unknown sort and a page that is not a page give the defaults', () => {
    expect(exploreStateOf('?sort=visits&page=0')).toEqual(EVERYTHING);
  });
});

describe('shownChannels', () => {
  test('sorts the most recently updated first by default, then by name', () => {
    expect(slugs(shownChannels(channels, EVERYTHING))).toEqual(['ome.mit', 'ome.oapen_books', 'ome.openstax']);
  });

  test('compares the moments of the updates, not their text, when the offsets differ', () => {
    const earlier = { ...mit, slug: 'ome.earlier', lastModified: '2026-12-05T11:00:00+02:00' };
    const later = { ...mit, slug: 'ome.later', lastModified: '2026-12-05T10:00:00Z' };
    expect(slugs(shownChannels([earlier, later], EVERYTHING))).toEqual(['ome.later', 'ome.earlier']);
  });

  test.each([
    ['name', ['ome.mit', 'ome.oapen_books', 'ome.openstax']],
    ['resources', ['ome.mit', 'ome.openstax', 'ome.oapen_books']],
  ] as const)('sorts by %s', (sort, expected) => {
    expect(slugs(shownChannels(channels, { ...EVERYTHING, sort }))).toEqual(expected);
  });

  test('the text matches every word in the name or the library, in any case, but not the URL of the name', () => {
    expect(slugs(shownChannels(channels, { ...EVERYTHING, text: 'OPEN' }))).toEqual(['ome.mit', 'ome.openstax']);
    expect(slugs(shownChannels(channels, { ...EVERYTHING, text: 'mit courseware' }))).toEqual(['ome.mit']);
    expect(slugs(shownChannels(channels, { ...EVERYTHING, text: 'ocw.mit.edu' }))).toEqual([]);
  });

  test('keeps the channels of the library and of the subject', () => {
    expect(slugs(shownChannels(channels, { ...EVERYTHING, library: 'OAPEN' }))).toEqual(['ome.oapen_books']);
    expect(slugs(shownChannels(channels, { ...EVERYTHING, subject: 'Mathematics' }))).toEqual([
      'ome.mit',
      'ome.oapen_books',
    ]);
  });

  test('does not change the list it gets', () => {
    const copy = [...channels];
    shownChannels(channels, { ...EVERYTHING, sort: 'name' });
    expect(channels).toEqual(copy);
  });
});

describe('pages', () => {
  const many = Array.from({ length: CHANNELS_PER_PAGE * 2 + 1 }, (_, index) => index);

  test('count at least one page', () => {
    expect(pageCountOf(0)).toBe(1);
    expect(pageCountOf(many.length)).toBe(3);
  });

  test('show the channels of the page', () => {
    expect(onPage(many, 2)).toEqual({ items: many.slice(CHANNELS_PER_PAGE, CHANNELS_PER_PAGE * 2), page: 2 });
  });

  test('a page past the last shows the last page', () => {
    expect(onPage(many, 9)).toEqual({ items: [many.length - 1], page: 3 });
    expect(onPage([], 4)).toEqual({ items: [], page: 1 });
  });
});

describe('select options', () => {
  test('list each library and subject once, A to Z, after All', () => {
    expect(libraryOptions([...channels, openstax]).map(({ label }) => label)).toEqual([
      'All libraries',
      'MIT',
      'OAPEN',
      'OpenStax',
    ]);
    expect(subjectOptions(channels).map(({ label }) => label)).toEqual([
      'All subjects',
      'Biology',
      'Computer Science',
      'Mathematics',
      'Physics',
    ]);
  });
});

describe('activeFilterCount', () => {
  test('counts the library and the subject, not the text or the sort', () => {
    expect(activeFilterCount(EVERYTHING)).toBe(0);
    expect(activeFilterCount({ ...EVERYTHING, text: 'open', sort: 'name' })).toBe(0);
    expect(activeFilterCount({ ...EVERYTHING, library: 'OpenStax' })).toBe(1);
    expect(activeFilterCount({ ...EVERYTHING, library: 'OpenStax', subject: 'Biology' })).toBe(2);
  });
});

test('hasFilters is true with words, a library or a subject, and not for the sort alone', () => {
  const none = exploreStateOf('?sort=name');
  expect(hasFilters(none)).toBe(false);
  expect(hasFilters({ ...none, text: 'stax' })).toBe(true);
  expect(hasFilters({ ...none, library: 'OpenStax' })).toBe(true);
  expect(hasFilters({ ...none, subject: 'biology' })).toBe(true);
});
