import type { SearchResult } from '@/entities/resource';
import { capitalized } from '@/shared/lib';
import { withValue, type SelectOption } from '@/shared/ui';

export const ALL_SUBJECTS = '';

export function isFiltering(query: string, subject: string | null): boolean {
  return Boolean(query) || subject !== null;
}

export function noResultsOf(filtering: boolean): { title?: string; hint?: string } {
  if (filtering) return { hint: 'Try other words, or another subject.' };
  return { title: 'This channel has no resources yet' };
}

export function subjectOptionsOf(result: SearchResult | undefined, subject: string): SelectOption<string>[] {
  const subjects = (result?.subjects ?? []).map(({ name }) => ({ value: name, label: capitalized(name) }));
  return withValue([{ value: ALL_SUBJECTS, label: 'All subjects' }, ...subjects], subject);
}
