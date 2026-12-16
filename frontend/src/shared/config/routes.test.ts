import {
  browseRedirectPath,
  channelPath,
  fromSearchOf,
  fromSearchState,
  oldRoutes,
  newPathForOldRoute,
  oldRoutePaths,
  resourcePathFromDetailUrl,
  searchPath,
  searchStateOf,
  channelSearchStateOf,
  libraryPath,
  myLibraryPath,
  type SearchState,
} from './routes';

describe('newPathForOldRoute', () => {
  test.each([
    ['/imls', '/'],
    ['/imls/', '/'],
    ['/imls/explore-oer-exchange', '/explore'],
    ['/imls/explore-oer-exchange/', '/explore'],
    ['/imls/browse', '/channels'],
    ['/imls/browse/', '/channels'],
    ['/imls/collection-details/ome.openstax/1/resources', '/channels/ome.openstax'],
    ['/collection-details/ome.openstax/0/resources/', '/channels/ome.openstax'],
    ['/imls/collection-details/My%20Channel/1/resources', '/channels/My%20Channel'],
    ['/imls/search', '/search'],
    ['/imls/asset/ome.openstax/materials/1', '/channels/ome.openstax/resources/1'],
    ['/imls/microsite/ome.odisee', '/libraries/ome.odisee'],
    ['/imls/site-collections', '/my-library'],
    ['/imls/site-collections/', '/my-library'],
    ['/imls/site-collections/shared-collections', '/my-library/shared-collections'],
    ['/imls/microsite/My%20Library', '/libraries/My%20Library'],
    ['/imls/asset/ome.odisee/materials/a%2Fb', '/channels/ome.odisee/resources/a%2Fb'],
  ])('%s moves to %s', (oldPath, newPath) => {
    expect(newPathForOldRoute(oldPath)).toBe(newPath);
  });

  // When the app is mounted under /imls, the router sees the old paths without the prefix.
  test.each([
    ['/explore-oer-exchange', '/explore'],
    ['/browse', '/channels'],
    ['/asset/ome.openstax/materials/1', '/channels/ome.openstax/resources/1'],
    ['/site-collections/shared-collections', '/my-library/shared-collections'],
  ])('%s without the prefix moves to %s', (oldPath, newPath) => {
    expect(newPathForOldRoute(oldPath)).toBe(newPath);
  });

  test('a path that cannot be decoded is not an old route', () => {
    expect(newPathForOldRoute('/imls/microsite/%E0%A4%A')).toBeNull();
  });

  test.each(['/', '/search', '/explore', '/channels/ome.openstax', '/imlsx', '/unknown'])(
    '%s is not an old route',
    (path) => {
      expect(newPathForOldRoute(path)).toBeNull();
    },
  );
});

describe('resourcePathFromDetailUrl', () => {
  test('turns the detailURL of the API into the page of the resource', () => {
    expect(resourcePathFromDetailUrl('http://node/api/imls/v2/resources/ome.openstax/materials/1')).toBe(
      '/channels/ome.openstax/resources/1',
    );
    expect(resourcePathFromDetailUrl('/api/imls/v2/resources/ome.odisee/materials/12/')).toBe(
      '/channels/ome.odisee/resources/12',
    );
  });

  test('ignores a query or a hash', () => {
    expect(resourcePathFromDetailUrl('/api/imls/v2/resources/ome.odisee/materials/12?x=1')).toBe(
      '/channels/ome.odisee/resources/12',
    );
  });

  test('no detailURL or another shape gives null', () => {
    expect(resourcePathFromDetailUrl(null)).toBeNull();
    expect(resourcePathFromDetailUrl(undefined)).toBeNull();
    expect(resourcePathFromDetailUrl('/api/imls/v2/collections/ome.odisee/1')).toBeNull();
    expect(resourcePathFromDetailUrl('')).toBeNull();
  });
});

describe('oldRoutePaths', () => {
  test('leaves the routes that still exist to the pages', () => {
    expect(oldRoutePaths).toEqual([
      'imls/*',
      'explore-oer-exchange/*',
      'browse/*',
      'collection-details/*',
      'asset/*',
      'microsite/*',
      'site-collections/*',
    ]);
  });
});

describe('oldRoutes', () => {
  test.each(oldRoutes.map((route) => [route.prefix, route]))(
    '%s: its pattern starts with its prefix',
    (prefix, route) => {
      expect(route.pattern.source.startsWith(`^\\/${prefix}`)).toBe(true);
    },
  );
});

const NEW_SEARCH: SearchState = { query: '', channels: [], subjects: [], sort: 'newest', page: 1 };

describe('searchPath', () => {
  test.each([
    [{}, '/search'],
    [{ query: 'cell biology & more' }, '/search?q=cell+biology+%26+more'],
    [
      { query: 'python', channels: ['ome.openstax', 'ome.odisee'] },
      '/search?q=python&channel=ome.openstax&channel=ome.odisee',
    ],
    [{ channels: ['ome.openstax'] }, '/search?channel=ome.openstax'],
    [{ subjects: ['Biology', 'Art & design'] }, '/search?subject=Biology&subject=Art+%26+design'],
    [{ sort: 'title' as const, page: 3 }, '/search?sort=title&page=3'],
    [{ sort: 'newest' as const, page: 1 }, '/search'],
  ])('%o gives %s', (state, path) => {
    expect(searchPath(state)).toBe(path);
  });
});

describe('searchStateOf', () => {
  test.each([
    ['', NEW_SEARCH],
    [
      '?q=python&channel=ome.openstax&channel=ome.odisee',
      { ...NEW_SEARCH, query: 'python', channels: ['ome.openstax', 'ome.odisee'] },
    ],
    ['?f.search=biology', { ...NEW_SEARCH, query: 'biology' }],
    ['?q=new&f.search=old', { ...NEW_SEARCH, query: 'new' }],
    ['?channel=ome.openstax&channel=ome.openstax', { ...NEW_SEARCH, channels: ['ome.openstax'] }],
    ['?subject=Art&subject=Art', { ...NEW_SEARCH, subjects: ['Art'] }],
    ['?sort=oldest&page=2', { ...NEW_SEARCH, sort: 'oldest', page: 2 }],
  ])('%s gives %o', (search, state) => {
    expect(searchStateOf(search)).toEqual(state);
  });

  test.each(['?sort=visits', '?sort='])('an unknown sort in %s is the newest first', (search) => {
    expect(searchStateOf(search).sort).toBe('newest');
  });

  test.each(['?page=0', '?page=-2', '?page=1.5', '?page=two', '?page='])('%s is the first page', (search) => {
    expect(searchStateOf(search).page).toBe(1);
  });

  test('reads back what searchPath writes', () => {
    const state: SearchState = {
      query: 'cell biology & more',
      channels: ['ome.openstax'],
      subjects: ['Biology'],
      sort: 'title',
      page: 4,
    };
    expect(searchStateOf(new URL(searchPath(state), 'http://x').search)).toEqual(state);
  });
});

describe('browseRedirectPath', () => {
  test.each([
    ['', '/explore'],
    ['?tenant=ome.odisee', '/channels/ome.odisee'],
    ['?tenant=ome.odisee&f.search=biology', '/search?q=biology&channel=ome.odisee'],
    ['?f.search=', '/explore'],
    ['?f.search=biology', '/search?q=biology'],
  ])('Browse with "%s" goes to %s', (search, path) => {
    expect(browseRedirectPath(search)).toBe(path);
  });
});

test('channelPath links to the channel page with the search inside it', () => {
  expect(channelPath('ome.openstax')).toBe('/channels/ome.openstax');
  expect(channelPath('ome.openstax', { query: 'cells', subjects: ['Biology'], sort: 'title', page: 2 })).toBe(
    '/channels/ome.openstax?q=cells&subject=Biology&sort=title&page=2',
  );
});

test('channelSearchStateOf keeps one subject, as the channel page can show only one', () => {
  expect(channelSearchStateOf('?subject=Biology&subject=Algebra').subjects).toEqual(['Biology']);
});

test('channelPath leaves out channels, also from a whole search state', () => {
  const search: SearchState = { query: '', channels: ['ome.other'], subjects: [], sort: 'newest', page: 1 };
  expect(channelPath('ome.openstax', search)).toBe('/channels/ome.openstax');
});

test('channelSearchStateOf reads a search without channels: the channel is in the path', () => {
  expect(channelSearchStateOf('?q=cells&channel=ome.other&subject=Biology&page=2')).toEqual({
    query: 'cells',
    subjects: ['Biology'],
    sort: 'newest',
    page: 2,
  });
});

describe('fromSearchState', () => {
  test('is a state that fromSearchOf reads back as the same search', () => {
    const state = fromSearchState({ query: 'python', channels: [], subjects: ['Biology'], sort: 'newest', page: 2 });
    expect(fromSearchOf(state)).toBe(state.fromSearch);
    expect(state.fromSearch).toMatch(/^\/search\?/);
  });
});

describe('fromSearchOf', () => {
  test('gives the results of Search a link came from', () => {
    expect(fromSearchOf({ fromSearch: '/search?q=python' })).toBe('/search?q=python');
    expect(fromSearchOf({ fromSearch: '/search' })).toBe('/search');
  });

  test.each([null, 'text', {}, { fromSearch: 3 }, { fromSearch: '/searching' }, { fromSearch: 'https://example.org' }])(
    'gives nothing for %j',
    (state) => {
      expect(fromSearchOf(state)).toBeNull();
    },
  );
});

test('myLibraryPath links to a section of My Library', () => {
  expect(myLibraryPath('shared')).toBe('/my-library/shared');
});

test('libraryPath links to the page of a library by its name', () => {
  expect(libraryPath('Odisee Hogeschool')).toBe('/libraries/Odisee%20Hogeschool');
});
