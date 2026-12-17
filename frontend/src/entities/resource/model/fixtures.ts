import type { Schemas } from '@/api';
import type { Resource, SearchResult } from './resource';

export const biologyItem: Schemas['ResourceDetailData'] = {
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
  subjects: ['Biology'],
  messageId: '<biology-2e@openstax.test>',
};

export const biology: Resource = {
  id: 1,
  title: 'Biology 2e',
  channel: 'ome.openstax',
  channelLogo: 'https://openstax.org/logo.svg',
  timestamp: '2026-12-03T10:00:00Z',
  subjects: ['Biology'],
  savedUrl: null,
};

export const python: Resource = {
  ...biology,
  id: 2,
  title: 'Think Python',
  subjects: [],
  channel: 'ome.oapen_books',
  channelLogo: '',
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

export const biologyPage: Schemas['ResourcePageResponse'] = {
  clientInfo: { name: 'OpenStax', slug: 'ome.openstax' },
  resource: {
    id: 1,
    channel: 'ome.openstax',
    title: 'Biology 2e',
    abstract: 'A textbook.',
    authors: ['Clark, Mary Ann'],
    generalSubjects: ['biology'],
    keywords_names: [],
    levels: [],
    languages: ['en'],
    materialTypes: [],
    mediaFormats: [],
    createDate: '2026-12-01T10:00:00Z',
    updateDate: null,
    license_title: 'CC-BY-4.0',
    license_image: '',
    micrositeResourceURL: '',
    thumbnail: '',
    rating: 0,
    visits: 0,
    saves_count: 0,
    downloads_count: 0,
    history: [],
    messageId: '<biology-2e@openstax.test>',
  },
};

export const channelFilter: Schemas['Filter'] = {
  name: 'Channel',
  keyword: 'channel',
  items: [
    { name: 'OpenStax', slug: 'ome.openstax', isSelected: true, numResources: 2, level: 0, icons: [] },
    { name: 'Odisee', slug: 'ome.odisee', isSelected: false, numResources: 0, level: 0, icons: [] },
  ],
};

export const subjectFilter: Schemas['Filter'] = {
  name: 'Subject',
  keyword: 'subject',
  items: [{ name: 'Biology', slug: 'Biology', isSelected: false, numResources: 3, level: 0, icons: [] }],
};

export function resourcesAnswer(
  filters: Schemas['Filter'][] = [channelFilter, subjectFilter],
  items: Schemas['ResourceDetailData'][] = [],
  count = items.length,
  notOnNode?: number,
): Schemas['ChannelResourcesResponse'] {
  const resources = {
    items,
    filters,
    sortBy: 'newest',
    sortByOptions: [],
    pagination: { count, numPages: 2, page: 2, perPage: 30, perPageOptions: [30] },
  };
  const answer = notOnNode === undefined ? { resources } : { resources: { ...resources, notOnNode } };
  return answer as unknown as Schemas['ChannelResourcesResponse'];
}
