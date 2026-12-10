import { resultOf } from '@/entities/resource/model/fixtures';
import type { SearchState } from '@/shared/config/routes';
import { withChange } from '@/shared/lib';
import {
  activeFilterCount,
  activeFilters,
  channelOptions,
  NO_FILTERS,
  noResultsHint,
  subjectOptions,
} from './searchFilters';

const search: SearchState = {
  query: 'python',
  channels: ['ome.openstax', 'ome.gone'],
  subjects: ['Biology'],
  sort: 'title',
  page: 3,
};

test('the options name each channel by its name, else its slug, with the counts of the result', () => {
  expect(channelOptions(resultOf([]))).toEqual([
    { value: 'ome.openstax', label: 'OpenStax', count: 1 },
    { value: 'ome.oapen_books', label: 'ome.oapen_books', count: 1 },
  ]);
  expect(subjectOptions(resultOf([]))[0]).toEqual({ value: 'Biology', label: 'Biology', count: 1 });
});

test('a subject in lower case gets a capital in its label, not in its value', () => {
  const result = { ...resultOf([]), subjects: [{ name: 'computer science', count: 2 }] };
  expect(subjectOptions(result)).toEqual([{ value: 'computer science', label: 'Computer science', count: 2 }]);
});

test('without a result there are no options yet', () => {
  expect(channelOptions(undefined)).toEqual([]);
  expect(subjectOptions(undefined)).toEqual([]);
});

test('each active filter knows the change that removes it', () => {
  const filters = activeFilters(search, resultOf([]));
  expect(filters.map(({ label }) => label)).toEqual(['OpenStax', 'ome.gone', 'Biology']);
  expect(filters[0]?.without).toEqual({ channels: ['ome.gone'] });
  expect(filters[2]?.without).toEqual({ subjects: [] });
});

test('clearing the filters keeps the query and the sort, on the first page', () => {
  expect(withChange(search, NO_FILTERS)).toEqual({
    query: 'python',
    channels: [],
    subjects: [],
    sort: 'title',
    page: 1,
  });
});

describe('activeFilterCount', () => {
  test('counts the channels and subjects, not the query or the sort', () => {
    expect(activeFilterCount(search)).toBe(3);
    expect(activeFilterCount({ ...search, channels: [], subjects: [] })).toBe(0);
  });
});

test('noResultsHint offers a search without the filters only when there are filters', () => {
  expect(noResultsHint(true)).toBe('Try other words, or search without the filters.');
  expect(noResultsHint(false)).toBe('Try other words, or explore the channels.');
});
