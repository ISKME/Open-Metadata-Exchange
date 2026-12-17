import { displayName } from '@/entities/channel';
import type { SearchResult } from '@/entities/resource';
import type { SearchState } from '@/shared/config/routes';
import { capitalized } from '@/shared/lib';
import type { FilterOption } from '@/shared/ui';

export function channelOptions(result: SearchResult | undefined): FilterOption[] {
  return (result?.channels ?? []).map((channel) => ({
    value: channel.slug,
    label: displayName(channel),
    count: channel.count,
  }));
}

export function subjectOptions(result: SearchResult | undefined): FilterOption[] {
  return (result?.subjects ?? []).map(({ name, count }) => ({ value: name, label: capitalized(name), count }));
}

export type FilterChange = Partial<Pick<SearchState, 'channels' | 'subjects'>>;

export interface ActiveFilterItem {
  key: string;
  label: string;
  without: FilterChange;
}

export function activeFilterCount(search: SearchState): number {
  return search.channels.length + search.subjects.length;
}

export function activeFilters(search: SearchState, result: SearchResult | undefined): ActiveFilterItem[] {
  const names = new Map(channelOptions(result).map(({ value, label }) => [value, label]));
  const channels = search.channels.map((slug) => ({
    key: `channel:${slug}`,
    label: names.get(slug) ?? slug,
    without: { channels: search.channels.filter((other) => other !== slug) },
  }));
  const subjects = search.subjects.map((subject) => ({
    key: `subject:${subject}`,
    label: capitalized(subject),
    without: { subjects: search.subjects.filter((other) => other !== subject) },
  }));
  return [...channels, ...subjects];
}

export function noResultsHint(filtered: boolean): string {
  if (filtered) return 'Try other words, or search without the filters.';
  return 'Try other words, or explore the channels.';
}

export const NO_FILTERS: FilterChange = { channels: [], subjects: [] };
