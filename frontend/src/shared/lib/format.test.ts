import { counted, pageSuffix, shortDate } from './format';

describe('shortDate', () => {
  test('gives day, short month and year in UTC', () => {
    expect(shortDate('2026-11-21T23:30:00Z')).toBe('21 Nov 2026');
    expect(shortDate('2026-12-01T00:30:00+02:00')).toBe('30 Nov 2026');
  });
});

describe('counted', () => {
  test.each([
    [0, '0 channels'],
    [1, '1 channel'],
    [18, '18 channels'],
  ])('%i gives %s', (count, text) => {
    expect(counted(count, 'channel', 'channels')).toBe(text);
  });
});

describe('pageSuffix', () => {
  test('names the page only when there is more than one', () => {
    expect(pageSuffix(1, 1)).toBe('');
    expect(pageSuffix(2, 3)).toBe(' · page 2 of 3');
  });

  test('names no page past the last one', () => {
    expect(pageSuffix(7, 2)).toBe('');
  });
});
