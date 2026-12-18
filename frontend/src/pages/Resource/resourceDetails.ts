import type { ResourceDetail } from '@/entities/resource';
import { capitalized, shortDate } from '@/shared/lib';

type Dates = Pick<ResourceDetail, 'published' | 'updated'>;

function laterUpdate({ published, updated }: Dates): string | null {
  if (!updated) return null;
  if (published && shortDate(updated) === shortDate(published)) return null;
  return updated;
}

export function publishedLine({ published, updated }: Dates): string {
  const parts: string[] = [];
  if (published) parts.push(`Published ${shortDate(published)}`);
  const later = laterUpdate({ published, updated });
  if (later) parts.push(published ? `updated ${shortDate(later)}` : `Updated ${shortDate(later)}`);
  return parts.join(' · ');
}

export function updatesText({ history, published, updated }: Pick<ResourceDetail, 'history'> & Dates): string | null {
  if (history.length > 0) return null;
  const later = laterUpdate({ published, updated });
  if (later) return `Updated on ${shortDate(later)}. The node does not say what changed.`;
  if (published) return `No updates since it was published on ${shortDate(published)}.`;
  return 'The node does not say when it changed.';
}

export interface TextDetail {
  term: string;
  values: string[];
}

export function textDetails(resource: ResourceDetail): TextDetail[] {
  const details: TextDetail[] = [
    { term: resource.authors.length === 1 ? 'Author' : 'Authors', values: resource.authors },
    { term: 'Subject', values: resource.subjects.map(capitalized) },
    { term: 'Education level', values: resource.levels },
    { term: 'Language', values: resource.languages },
    { term: 'Type', values: resource.materialTypes },
  ];
  return details.filter(({ values }) => values.length > 0);
}
