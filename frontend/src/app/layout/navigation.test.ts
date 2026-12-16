import { activeTab, documentTitle, pageFor } from './navigation';

describe('pageFor', () => {
  test.each([
    ['/', 'Home', 'home'],
    ['/explore', 'Explore', 'explore'],
    ['/channels/ome.openstax', 'Channel', 'explore'],
    ['/channels/ome.openstax/resources/1', 'Resource', 'explore'],
    ['/libraries/ome.odisee', 'Library', 'explore'],
    ['/search', 'Search', 'home'],
    ['/my-library', 'My Library', 'myLibrary'],
    ['/my-library/shared', 'My Library', 'myLibrary'],
    ['/my-library/shared/old', 'Page not found', null],
    ['/accessibility', 'Accessibility statement', null],
    ['/privacy', 'Privacy statement', null],
    ['/does-not-exist', 'Page not found', null],
  ])('%s is %s, under tab %s', (pathname, title, tab) => {
    expect(pageFor(pathname)).toMatchObject({ title, tab });
  });

  test('a sub-path of My Library is still the My Library page', () => {
    expect(pageFor('/my-library/shared').path).toBe('/my-library');
    expect(pageFor('/libraries/ome.odisee').path).toBe('/libraries/ome.odisee');
  });
});

describe('activeTab', () => {
  const resource = pageFor('/channels/ome.openstax/resources/1');

  test('is the tab of the page', () => {
    expect(activeTab(resource, null)).toBe('explore');
    expect(activeTab(resource, { fromSearch: 'https://example.org' })).toBe('explore');
  });

  test('is Home for a resource opened from the results of Search', () => {
    expect(activeTab(resource, { fromSearch: '/search?q=python' })).toBe('home');
  });

  test('stays the tab of another page that carries the state of Search', () => {
    expect(activeTab(pageFor('/explore'), { fromSearch: '/search?q=python' })).toBe('explore');
  });
});

test('documentTitle names the page and OME', () => {
  expect(documentTitle('Explore')).toBe('Explore · OME');
});
