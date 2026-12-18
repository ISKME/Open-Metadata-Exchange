import { resultOf } from '@/entities/resource/model/fixtures';
import { ALL_SUBJECTS, isFiltering, noResultsOf, subjectOptionsOf } from './channelFilters';

test('isFiltering is true with words or a subject', () => {
  expect(isFiltering('', null)).toBe(false);
  expect(isFiltering('cells', null)).toBe(true);
  expect(isFiltering('', 'Biology')).toBe(true);
});

test('noResultsOf offers other words while filtering, and says the channel is empty otherwise', () => {
  expect(noResultsOf(true)).toEqual({ hint: 'Try other words, or another subject.' });
  expect(noResultsOf(false)).toEqual({ title: 'This channel has no resources yet' });
});

describe('subjectOptionsOf', () => {
  test('offers every subject of the result after All subjects, with a capital', () => {
    expect(subjectOptionsOf(resultOf([]), ALL_SUBJECTS)).toEqual([
      { value: ALL_SUBJECTS, label: 'All subjects' },
      { value: 'Biology', label: 'Biology' },
      { value: 'Computer Science', label: 'Computer Science' },
    ]);
  });

  test('keeps the chosen subject when the result has it no longer, and works before the first result', () => {
    expect(subjectOptionsOf(undefined, 'Gone').map(({ value }) => value)).toEqual([ALL_SUBJECTS, 'Gone']);
  });
});
