import { biologyPage } from './fixtures';
import { dateOf, isResourceId, licenceOf, resourceDetailOf } from './resourceDetail';

describe('isResourceId', () => {
  it('takes the number of a card only', () => {
    expect(isResourceId('12')).toBe(true);
    expect(isResourceId('abc')).toBe(false);
    expect(isResourceId('1x')).toBe(false);
    expect(isResourceId('')).toBe(false);
  });
});

test('resourceDetailOf keeps the logo of the channel from the answer', () => {
  const answer = { ...biologyPage, resource: { ...biologyPage.resource, thumbnail: 'https://x.example/logo.png' } };
  expect(resourceDetailOf(answer).channelLogo).toBe('https://x.example/logo.png');
});

describe('dateOf', () => {
  it('keeps a date that can be read, and drops the rest', () => {
    expect(dateOf('2026-11-21T10:00:00Z')).toBe('2026-11-21T10:00:00Z');
    expect(dateOf('21/11/2026')).toBeNull();
    expect(dateOf('')).toBeNull();
    expect(dateOf(null)).toBeNull();
  });
});

test('resourceDetailOf drops a date that cannot be read, so the page can still show', () => {
  const answer = { ...biologyPage, resource: { ...biologyPage.resource, createDate: '21/11/2026' } };
  expect(resourceDetailOf(answer).published).toBeNull();
});

describe('licenceOf', () => {
  test.each([
    ['CC-BY-4.0', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
    ['CC-BY-NC-SA-4.0', 'CC BY-NC-SA 4.0', 'https://creativecommons.org/licenses/by-nc-sa/4.0/'],
    ['cc-by-nd-3.0', 'CC BY-ND 3.0', 'https://creativecommons.org/licenses/by-nd/3.0/'],
    ['CC0-1.0', 'CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/'],
  ])('names %s as a reader knows it, with a link to its terms', (spdx, name, url) => {
    expect(licenceOf(spdx)).toEqual({ name, url });
  });

  test('keeps another licence as it is, without a link', () => {
    expect(licenceOf('MIT')).toEqual({ name: 'MIT', url: null });
  });

  test('a card without a licence has none', () => {
    expect(licenceOf('  ')).toBeNull();
  });
});

test('resourceDetailOf takes what the page shows from the answer', () => {
  expect(resourceDetailOf(biologyPage)).toEqual({
    id: 1,
    channel: 'ome.openstax',
    title: 'Biology 2e',
    abstract: 'A textbook.',
    authors: ['Clark, Mary Ann'],
    subjects: ['biology'],
    levels: [],
    languages: ['en'],
    materialTypes: [],
    published: '2026-12-01T10:00:00Z',
    updated: null,
    licence: { name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
    sourceUrl: null,
    history: [],
    channelLogo: null,
    savedUrl: null,
  });
});

test('resourceDetailOf keeps the address of a saved card', () => {
  const saved = { ...biologyPage, resource: { ...biologyPage.resource, savedUrl: 'https://dspace.example/items/1' } };
  expect(resourceDetailOf(saved).savedUrl).toBe('https://dspace.example/items/1');
});
