import { generatePath } from 'react-router';
import type { paths, Schemas } from '@/api';
import { routes, SEARCH_SORTS, type SearchSort, type SearchState } from '@/shared/config/routes';
import { counted, pageSuffix, slugOf } from '@/shared/lib';

export interface Resource {
  id: number;
  channel: string;
  title: string;
  timestamp: string;
  subjects: string[];
  channelLogo: string | null;
  savedUrl: string | null;
}

export interface ChannelOption {
  slug: string;
  name: string;
  count: number;
}

export interface SubjectOption {
  name: string;
  count: number;
}

export interface SearchResult {
  resources: Resource[];
  total: number;
  page: number;
  pageCount: number;
  channels: ChannelOption[];
  subjects: SubjectOption[];
}

const SORT_LABELS: Record<SearchSort, string> = {
  newest: 'Newest first',
  oldest: 'Oldest first',
  title: 'Title A to Z',
};

export const sortOptions: { value: SearchSort; label: string }[] = SEARCH_SORTS.map((value) => ({
  value,
  label: SORT_LABELS[value],
}));

const SEARCH_URL = '/api/imls/v2/resources/';

// Fails the typecheck when the sorts of the app and of the API drift apart
type ApiSearchSort = NonNullable<NonNullable<paths['/api/imls/v2/resources/']['get']['parameters']['query']>['sort']>;
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sortsMatch: Same<SearchSort, ApiSearchSort> = true;
void sortsMatch;

const CHANNEL_FILTER = 'channel';
const SUBJECT_FILTER = 'subject';

export function searchRequest(
  { query, channels, subjects, sort, page }: SearchState,
  perPage?: number,
): { url: string; params: URLSearchParams } {
  const params = new URLSearchParams({ 'f.search': query, sort, page: String(page) });
  channels.forEach((channel) => params.append('channel', channel));
  subjects.forEach((subject) => params.append('subject', subject));
  if (perPage) params.set('per_page', String(perPage));
  return { url: SEARCH_URL, params };
}

type ApiFilter = Schemas['Filter'];

function filterOf(filters: ApiFilter[], keyword: string): ApiFilter {
  const found = filters.find((filter) => filter.keyword === keyword);
  if (!found) throw new Error(`The search answer has no ${keyword} filter`);
  return found;
}

export function resourceOf(item: Schemas['ResourceDetailData']): Resource {
  return {
    id: item.id,
    channel: item.channel,
    title: item.title,
    timestamp: item.timestamp,
    subjects: item.subjects,
    channelLogo: item.thumbnail,
    savedUrl: item.savedUrl ?? null,
  };
}

export function searchResultOf(answer: Schemas['ChannelResourcesResponse']): SearchResult {
  const { items, filters, pagination } = answer.resources;
  return {
    resources: items.map(resourceOf),
    total: pagination.count,
    page: pagination.page,
    pageCount: pagination.numPages,
    channels: filterOf(filters, CHANNEL_FILTER).items.map(({ slug, name, numResources }) => ({
      slug,
      name,
      count: numResources,
    })),
    subjects: filterOf(filters, SUBJECT_FILTER).items.map(({ name, numResources }) => ({ name, count: numResources })),
  };
}

export interface FetchedResources {
  result: SearchResult;
  notOnNode: number;
}

export function resourceListOf(answer: Schemas['ChannelResourcesResponse']): FetchedResources {
  return { result: searchResultOf(answer), notOnNode: answer.resources.notOnNode ?? 0 };
}

// The title is only there for a reader: the number at the end finds the resource, so a link keeps
// working when the title changes, and an old link with the number alone works too
export function resourcePath({ channel, id, title }: Pick<Resource, 'channel' | 'id' | 'title'>): string {
  const slug = slugOf(title);
  return generatePath(routes.resource, { channel, id: slug ? `${slug}-${id}` : String(id) });
}

export function resourceIdOf(segment: string): string {
  return /(?:^|-)(\d+)$/.exec(segment)?.[1] ?? '';
}

export function resultSummary({ total, page, pageCount }: SearchResult, query: string): string {
  const resources = counted(total, 'resource', 'resources');
  const found = query ? `${resources} for “${query}”` : resources;
  return `${found}${pageSuffix(page, pageCount)}`;
}

export interface SearchProgress {
  query: string;
  result: SearchResult | undefined;
  searching: boolean;
}

export function searchStatus({ query, result, searching }: SearchProgress): string {
  if (searching) return 'Searching…';
  if (!result) return '';
  return resultSummary(result, query);
}
