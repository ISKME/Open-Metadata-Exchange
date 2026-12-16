import {
  browseRedirectPath,
  channelPath,
  oldRoutes,
  newPathForOldRoute,
  oldRoutePaths,
  resourcePathFromDetailUrl,
  searchPath,
  searchStateOf,
} from './routes';

describe('newPathForOldRoute', () => {
  test.each([
    ['/imls', '/'],
    ['/imls/', '/'],
    ['/imls/explore-oer-exchange', '/explore'],
    ['/imls/explore-oer-exchange/', '/explore'],
    ['/imls/browse', '/channels'],
    ['/imls/browse/', '/channels'],
    ['/imls/collection-details/ome.openstax/1/resources', '/collection-details/ome.openstax/1/resources'],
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

  test.each(['/', '/search', '/explore', '/collection-details/ome.openstax/1/resources', '/imlsx', '/unknown'])(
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

describe('searchPath', () => {
  test.each([
    [{}, '/search'],
    [{ query: 'cell biology & more' }, '/search?q=cell+biology+%26+more'],
    [
      { query: 'python', channels: ['ome.openstax', 'ome.odisee'] },
      '/search?q=python&channel=ome.openstax&channel=ome.odisee',
    ],
    [{ channels: ['ome.openstax'] }, '/search?channel=ome.openstax'],
  ])('%o gives %s', (state, path) => {
    expect(searchPath(state)).toBe(path);
  });
});

describe('searchStateOf', () => {
  test.each([
    ['', { query: '', channels: [] }],
    [
      '?q=python&channel=ome.openstax&channel=ome.odisee',
      { query: 'python', channels: ['ome.openstax', 'ome.odisee'] },
    ],
    ['?f.search=biology', { query: 'biology', channels: [] }],
    ['?q=new&f.search=old', { query: 'new', channels: [] }],
    ['?channel=ome.openstax&channel=ome.openstax', { query: '', channels: ['ome.openstax'] }],
  ])('%s gives %o', (search, state) => {
    expect(searchStateOf(search)).toEqual(state);
  });

  test('reads back what searchPath writes', () => {
    const state = { query: 'cell biology & more', channels: ['ome.openstax'] };
    expect(searchStateOf(new URL(searchPath(state), 'http://x').search)).toEqual(state);
  });
});

describe('browseRedirectPath', () => {
  test.each([
    ['', '/explore'],
    ['?tenant=ome.odisee', '/collection-details/ome.odisee/0/resources'],
    ['?tenant=ome.odisee&f.search=biology', '/search?q=biology&channel=ome.odisee'],
    ['?f.search=', '/explore'],
    ['?f.search=biology', '/search?q=biology'],
  ])('Browse with "%s" goes to %s', (search, path) => {
    expect(browseRedirectPath(search)).toBe(path);
  });
});

test('channelPath links to the legacy channel page with the id 0', () => {
  expect(channelPath('ome.openstax')).toBe('/collection-details/ome.openstax/0/resources');
});
