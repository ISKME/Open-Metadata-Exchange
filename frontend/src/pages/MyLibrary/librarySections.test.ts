import { libraryDescription, librarySectionOf, sectionLabel } from './librarySections';

describe('librarySectionOf', () => {
  test.each(['saved', 'subscribed', 'shared'] as const)('reads the section %s', (section) => {
    expect(librarySectionOf(section)).toBe(section);
  });

  test.each([
    ['main', 'saved'],
    ['subscribed-collections', 'subscribed'],
    ['subscribed-updates', 'subscribed'],
    ['subscribed-preferences', 'subscribed'],
    ['shared-collections', 'shared'],
    ['shared-updates', 'shared'],
    ['shared-preferences', 'shared'],
  ])('moves the old sub-page %s to %s', (old, section) => {
    expect(librarySectionOf(old)).toBe(section);
  });

  test('knows no other section', () => {
    expect(librarySectionOf('settings')).toBeNull();
    expect(librarySectionOf('constructor')).toBeNull();
    expect(librarySectionOf('__proto__')).toBeNull();
  });
});

test('sectionLabel names the library that shares, once it is known', () => {
  expect(sectionLabel('shared', 'Odisee')).toBe('Shared by Odisee');
  expect(sectionLabel('shared', undefined)).toBe('Shared');
  expect(sectionLabel('saved', 'Odisee')).toBe('Saved');
});

test('libraryDescription names the library, or speaks of your library without its name', () => {
  expect(libraryDescription('Odisee')).toBe('What Odisee saved from OME, the channels it follows and what it shares.');
  expect(libraryDescription(undefined)).toBe(
    'What your library saved from OME, the channels it follows and what it shares.',
  );
});
