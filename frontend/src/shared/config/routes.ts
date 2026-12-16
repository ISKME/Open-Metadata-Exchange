import { generatePath } from 'react-router';

// The routes of the app, relative to where it is mounted (see mountOme).
export const routes = {
  home: '/',
  explore: '/explore',
  channels: '/channels',
  channel: '/channels/:channel',
  resource: '/channels/:channel/resources/:id',
  search: '/search',
  library: '/libraries/:name',
  myLibrary: '/my-library',
  myLibrarySection: '/my-library/:section',
  accessibility: '/accessibility',
  privacy: '/privacy',
  devComponents: '/dev/components',
} as const satisfies Record<string, `/${string}`>;

export const SEARCH_SORTS = ['newest', 'oldest', 'title'] as const;
export type SearchSort = (typeof SEARCH_SORTS)[number];

export const LIBRARY_SECTIONS = ['saved', 'subscribed', 'shared'] as const;
export type LibrarySection = (typeof LIBRARY_SECTIONS)[number];

export const MY_LIBRARY_START: LibrarySection = 'shared';

export function myLibraryPath(section: LibrarySection, page = FIRST_PAGE): string {
  return withSearch(
    generatePath(routes.myLibrarySection, { section }),
    withPage(new URLSearchParams(), page).toString(),
  );
}

export function libraryPath(name: string): string {
  return generatePath(routes.library, { name });
}

export interface SearchState {
  query: string;
  channels: string[];
  subjects: string[];
  sort: SearchSort;
  page: number;
}

export const FIRST_PAGE = 1;
const DEFAULT_SORT: SearchSort = 'newest';

const QUERY = 'q';
const OLD_QUERY = 'f.search';
const CHANNEL = 'channel';
const SUBJECT = 'subject';
const SORT = 'sort';
const PAGE = 'page';

export function withPage(params: URLSearchParams, page: number): URLSearchParams {
  if (page > FIRST_PAGE) params.set(PAGE, String(page));
  return params;
}

export function pageOf(params: URLSearchParams): number {
  const page = Number(params.get(PAGE));
  return Number.isInteger(page) && page > FIRST_PAGE ? page : FIRST_PAGE;
}

export function oneOf<T extends string>(options: readonly T[], value: string | null, fallback: T): T {
  return options.find((option) => option === value) ?? fallback;
}

function searchParamsOf({
  query = '',
  channels = [],
  subjects = [],
  sort = DEFAULT_SORT,
  page = FIRST_PAGE,
}: Partial<SearchState>): string {
  const params = new URLSearchParams();
  if (query) params.set(QUERY, query);
  channels.forEach((channel) => params.append(CHANNEL, channel));
  subjects.forEach((subject) => params.append(SUBJECT, subject));
  if (sort !== DEFAULT_SORT) params.set(SORT, sort);
  return withPage(params, page).toString();
}

function withSearch(path: string, search: string): string {
  return search ? `${path}?${search}` : path;
}

export function searchPath(state: Partial<SearchState> = {}): string {
  return withSearch(routes.search, searchParamsOf(state));
}

export type ChannelSearchState = Omit<SearchState, 'channels'>;

export function channelPath(slug: string, state: Partial<ChannelSearchState> = {}): string {
  return withSearch(generatePath(routes.channel, { channel: slug }), searchParamsOf({ ...state, channels: [] }));
}

export interface FromSearch {
  fromSearch: string;
}

export function fromSearchState(search: SearchState): FromSearch {
  return { fromSearch: searchPath(search) };
}

// History state is untyped and survives a reload, so only a path into Search is used as the way back
export function fromSearchOf(state: unknown): string | null {
  if (typeof state !== 'object' || state === null || !('fromSearch' in state)) return null;
  const { fromSearch } = state;
  if (typeof fromSearch !== 'string') return null;
  return fromSearch === routes.search || fromSearch.startsWith(`${routes.search}?`) ? fromSearch : null;
}

export function searchStateOf(search: string): SearchState {
  const params = new URLSearchParams(search);
  return {
    query: params.get(QUERY) ?? params.get(OLD_QUERY) ?? '',
    channels: [...new Set(params.getAll(CHANNEL))],
    subjects: [...new Set(params.getAll(SUBJECT))],
    sort: oneOf(SEARCH_SORTS, params.get(SORT), DEFAULT_SORT),
    page: pageOf(params),
  };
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

export function channelSearchStateOf(search: string): ChannelSearchState {
  const { query, subjects, sort, page } = searchStateOf(search);
  return { query, subjects: subjects.slice(0, 1), sort, page };
}
