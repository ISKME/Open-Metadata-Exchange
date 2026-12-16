import type { Channel } from '@/entities/channel';
import { displayName } from '@/entities/channel';
import { FIRST_PAGE, oneOf, pageOf, routes, withPage } from '@/shared/config/routes';
import type { SelectOption } from '@/shared/ui';

export const CHANNELS_PER_PAGE = 10;

export const EXPLORE_SORTS = ['updated', 'name', 'resources'] as const;
export type ExploreSort = (typeof EXPLORE_SORTS)[number];

const SORT_LABELS: Record<ExploreSort, string> = {
  updated: 'Recently updated',
  name: 'Name A to Z',
  resources: 'Most resources',
};

export const sortOptions: SelectOption<ExploreSort>[] = EXPLORE_SORTS.map((value) => ({
  value,
  label: SORT_LABELS[value],
}));

export const ALL = '';

export interface ExploreState {
  text: string;
  library: string;
  subject: string;
  sort: ExploreSort;
  page: number;
}

const DEFAULT_SORT: ExploreSort = 'updated';

export function exploreStateOf(search: string): ExploreState {
  const params = new URLSearchParams(search);
  return {
    text: params.get('filter') ?? '',
    library: params.get('library') ?? ALL,
    subject: params.get('subject') ?? ALL,
    sort: oneOf(EXPLORE_SORTS, params.get('sort'), DEFAULT_SORT),
    page: pageOf(params),
  };
}

export function explorePath({ text, library, subject, sort, page }: ExploreState): string {
  const params = new URLSearchParams();
  if (text) params.set('filter', text);
  if (library) params.set('library', library);
  if (subject) params.set('subject', subject);
  if (sort !== DEFAULT_SORT) params.set('sort', sort);
  const search = withPage(params, page).toString();
  return search ? `${routes.explore}?${search}` : routes.explore;
}

export function activeFilterCount({ library, subject }: ExploreState): number {
  return [library, subject].filter((value) => value !== ALL).length;
}

function matchesText(channel: Channel, text: string): boolean {
  const words = text.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const haystack = `${displayName(channel)} ${channel.library}`.toLocaleLowerCase();
  return words.every((word) => haystack.includes(word));
}

const byName = (a: Channel, b: Channel) => displayName(a).localeCompare(displayName(b));

const compare: Record<ExploreSort, (a: Channel, b: Channel) => number> = {
  updated: (a, b) => Date.parse(b.lastModified) - Date.parse(a.lastModified) || byName(a, b),
  name: byName,
  resources: (a, b) => b.numCollections - a.numCollections || byName(a, b),
};

export function shownChannels(channels: Channel[], { text, library, subject, sort }: ExploreState): Channel[] {
  return channels
    .filter((channel) => matchesText(channel, text))
    .filter((channel) => library === ALL || channel.library === library)
    .filter((channel) => subject === ALL || channel.subjects.includes(subject))
    .sort(compare[sort]);
}

export function pageCountOf(count: number): number {
  return Math.max(FIRST_PAGE, Math.ceil(count / CHANNELS_PER_PAGE));
}

export function onPage<T>(items: T[], page: number): { items: T[]; page: number } {
  const shownPage = Math.min(page, pageCountOf(items.length));
  const first = (shownPage - 1) * CHANNELS_PER_PAGE;
  return { items: items.slice(first, first + CHANNELS_PER_PAGE), page: shownPage };
}

function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

export function libraryOptions(channels: Channel[]): SelectOption<string>[] {
  const libraries = uniqueSorted(channels.map(({ library }) => library));
  return [{ value: ALL, label: 'All libraries' }, ...libraries.map((library) => ({ value: library, label: library }))];
}

export function subjectOptions(channels: Channel[]): SelectOption<string>[] {
  const subjects = uniqueSorted(channels.flatMap(({ subjects: channelSubjects }) => channelSubjects));
  return [{ value: ALL, label: 'All subjects' }, ...subjects.map((subject) => ({ value: subject, label: subject }))];
}

export function withValue(options: SelectOption<string>[], value: string): SelectOption<string>[] {
  if (options.some((option) => option.value === value)) return options;
  return [...options, { value, label: value }];
}
