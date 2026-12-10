import { generatePath } from 'react-router';
import { libraryPath, routes } from './paths';
import { channelPath, OLD_QUERY, searchPath } from './searchState';

interface OldRoute {
  prefix: string;
  // The old path is still a route of the app, so the router must not take it over
  stillARoute?: true;
  pattern: RegExp;
  toNewPath: (groups: string[]) => string;
}

// Paths that old links and bookmarks may still hold, without their /imls prefix.
export const oldRoutes: readonly OldRoute[] = [
  { prefix: 'explore-oer-exchange', pattern: /^\/explore-oer-exchange\/?$/, toNewPath: () => routes.explore },
  { prefix: 'browse', pattern: /^\/browse\/?$/, toNewPath: () => routes.channels },
  {
    prefix: 'collection-details',
    pattern: /^\/collection-details\/([^/]+)\/[^/]+\/resources\/?$/,
    toNewPath: ([name = '']) => channelPath(name),
  },
  { prefix: 'search', stillARoute: true, pattern: /^\/search\/?$/, toNewPath: () => routes.search },
  {
    prefix: 'asset',
    pattern: /^\/asset\/([^/]+)\/materials\/([^/]+)\/?$/,
    toNewPath: ([channel = '', id = '']) => generatePath(routes.resource, { channel, id }),
  },
  {
    prefix: 'microsite',
    pattern: /^\/microsite\/([^/]+)\/?$/,
    toNewPath: ([name = '']) => libraryPath(name),
  },
  {
    prefix: 'site-collections',
    pattern: /^\/site-collections(\/.*)?$/,
    toNewPath: ([rest = '']) =>
      `${routes.myLibrary}${rest.replace(/\/$/, '').split('/').map(encodeURIComponent).join('/')}`,
  },
];

export function browseRedirectPath(search: string): string {
  const params = new URLSearchParams(search);
  const query = params.get(OLD_QUERY);
  const tenant = params.get('tenant');
  if (query) return searchPath({ query, channels: tenant ? [tenant] : [] });
  if (tenant) return channelPath(tenant);
  return routes.explore;
}
