import type { Resource, SearchResult } from './resource';

export const biology: Resource = {
  id: 1,
  title: 'Biology 2e',
  abstract: 'A textbook on cells and genetics.',
  channel: 'ome.openstax',
  thumbnail: 'https://openstax.org/logo.svg',
  timestamp: '2026-12-03T10:00:00Z',
  source: '',
  url: null,
  metadata: [],
  updateDate: '2026-12-03T10:00:00Z',
  detailURL: null,
  grade_sublevel: [],
  accessibility: [],
  rating: 0,
  ratings_number: 0,
  site: '',
  license: '',
  license_cou_bucket: '',
  license_types: [],
  license_bucket_title: '',
  visits: 0,
  collections: [],
  subjects: ['Biology'],
};

export const python: Resource = {
  ...biology,
  id: 2,
  title: 'Think Python',
  abstract: '',
  subjects: [],
  channel: 'ome.oapen_books',
  thumbnail: '',
};

export function resultOf(resources: Resource[], total = resources.length): SearchResult {
  return {
    resources,
    total,
    page: 1,
    pageCount: 1,
    channels: [
      { slug: 'ome.openstax', name: 'OpenStax', count: 1 },
      { slug: 'ome.oapen_books', name: '', count: 1 },
    ],
    subjects: [
      { name: 'Biology', count: 1 },
      { name: 'Computer Science', count: 1 },
    ],
  };
}
