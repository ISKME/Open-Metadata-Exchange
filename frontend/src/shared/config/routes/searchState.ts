import { generatePath } from 'react-router';
import { FIRST_PAGE, oneOf, pageOf, withPage, withSearch } from './params';
import { routes } from './paths';

export const SEARCH_SORTS = ['newest', 'oldest', 'title'] as const;
export type SearchSort = (typeof SEARCH_SORTS)[number];

export interface SearchState {
  query: string;
  channels: string[];
  subjects: string[];
  sort: SearchSort;
  page: number;
}

export interface ChannelSearchState {
  query: string;
  subject: string | null;
  sort: SearchSort;
  page: number;
}

const DEFAULT_SORT: SearchSort = 'newest';

const QUERY = 'q';
export const OLD_QUERY = 'f.search';
const CHANNEL = 'channel';
const SUBJECT = 'subject';
const SORT = 'sort';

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

export function searchPath(state: Partial<SearchState> = {}): string {
  return withSearch(routes.search, searchParamsOf(state));
}

export function channelSearchOf(
  slug: string,
  { query = '', subject = null, sort = DEFAULT_SORT, page = FIRST_PAGE }: Partial<ChannelSearchState> = {},
): SearchState {
  return { query, channels: [slug], subjects: subject === null ? [] : [subject], sort, page };
}

export function channelPath(slug: string, state: Partial<ChannelSearchState> = {}): string {
  const search = { ...channelSearchOf(slug, state), channels: [] };
  return withSearch(generatePath(routes.channel, { channel: slug }), searchParamsOf(search));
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

export function channelSearchStateOf(search: string): ChannelSearchState {
  const { query, subjects, sort, page } = searchStateOf(search);
  return { query, subject: subjects[0] ?? null, sort, page };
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
