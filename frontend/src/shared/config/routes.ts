import { generatePath } from 'react-router';

// The routes of the app, relative to where it is mounted (see mountOme).
export const routes = {
  home: '/',
  explore: '/explore',
  channels: '/channels',
  channelPage: '/collection-details/:name/:id/resources',
  resource: '/channels/:channel/resources/:id',
  search: '/search',
  library: '/libraries/:name',
  myLibrary: '/my-library',
  accessibility: '/accessibility',
  devComponents: '/dev/components',
} as const satisfies Record<string, `/${string}`>;

const CHANNEL_ID = '0';

export function channelPath(slug: string): string {
  return generatePath(routes.channelPage, { name: slug, id: CHANNEL_ID });
}

export interface SearchState {
  query: string;
  channels: string[];
}

const QUERY = 'q';
const OLD_QUERY = 'f.search';
const CHANNEL = 'channel';

export function searchPath({ query = '', channels = [] }: Partial<SearchState> = {}): string {
  const params = new URLSearchParams();
  if (query) params.set(QUERY, query);
  channels.forEach((channel) => params.append(CHANNEL, channel));
  const search = params.toString();
  return search ? `${routes.search}?${search}` : routes.search;
}

export function searchStateOf(search: string): SearchState {
  const params = new URLSearchParams(search);
  const channels = [...new Set(params.getAll(CHANNEL))];
  return { query: params.get(QUERY) ?? params.get(OLD_QUERY) ?? '', channels };
}

export function browseRedirectPath(search: string): string {
  const params = new URLSearchParams(search);
  const query = params.get(OLD_QUERY);
  const tenant = params.get('tenant');
  if (query) return searchPath({ query, channels: tenant ? [tenant] : [] });
  if (tenant) return channelPath(tenant);
  return routes.explore;
}

// The API gives a resource as .../v2/resources/<channel>/materials/<id>, maybe with a trailing
// slash, query or hash.
const DETAIL_URL = /\/v2\/resources\/([^/]+)\/materials\/([^/?#]+)\/?(?:[?#].*)?$/;

export function resourcePathFromDetailUrl(detailUrl: string | null | undefined): string | null {
  const match = DETAIL_URL.exec(detailUrl ?? '');
  if (!match?.[1] || !match[2]) return null;
  return generatePath(routes.resource, { channel: match[1], id: match[2] });
}

interface OldRoute {
  prefix: string;
  // The old path is still a route of the app, so the router must not take it over
  stillARoute?: true;
  pattern: RegExp;
  toNewPath: (groups: string[]) => string;
}

// The routes of the OERX frontend this app comes from, without their /imls prefix.
export const oldRoutes: readonly OldRoute[] = [
  { prefix: 'explore-oer-exchange', pattern: /^\/explore-oer-exchange\/?$/, toNewPath: () => routes.explore },
  { prefix: 'browse', pattern: /^\/browse\/?$/, toNewPath: () => routes.channels },
  {
    prefix: 'collection-details',
    stillARoute: true,
    pattern: /^\/collection-details\/([^/]+)\/([^/]+)\/resources\/?$/,
    toNewPath: ([name = '', id = '']) => generatePath(routes.channelPage, { name, id }),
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
    toNewPath: ([name = '']) => generatePath(routes.library, { name }),
  },
  {
    prefix: 'site-collections',
    pattern: /^\/site-collections(\/.*)?$/,
    toNewPath: ([rest = '']) =>
      `${routes.myLibrary}${rest.replace(/\/$/, '').split('/').map(encodeURIComponent).join('/')}`,
  },
];

export const OLD_PREFIX = 'imls';
const OLD_PREFIX_PATTERN = new RegExp(`^/${OLD_PREFIX}(?=/|$)`);

// Router paths that may be an old route, with or without /imls. Without it is what the router
// sees when the app itself is mounted under /imls.
export const oldRoutePaths: readonly string[] = [
  `${OLD_PREFIX}/*`,
  ...oldRoutes.filter(({ stillARoute }) => !stillARoute).map(({ prefix }) => `${prefix}/*`),
];

function decodeGroups(groups: (string | undefined)[]): string[] | null {
  try {
    return groups.map((group) => (group === undefined ? '' : decodeURIComponent(group)));
  } catch {
    return null;
  }
}

export function newPathForOldRoute(pathname: string): string | null {
  const hadPrefix = OLD_PREFIX_PATTERN.test(pathname);
  const path = pathname.replace(OLD_PREFIX_PATTERN, '') || '/';
  if (hadPrefix && path === '/') return routes.home;
  for (const { pattern, toNewPath } of oldRoutes) {
    const match = pattern.exec(path);
    if (match) {
      // The pathname is still encoded and generatePath encodes again
      const groups = decodeGroups(match.slice(1));
      if (!groups) return null;
      const newPath = toNewPath(groups);
      // Without the prefix, a path that already is its new path is not a move: it would loop
      return hadPrefix || newPath !== path ? newPath : null;
    }
  }
  return null;
}
