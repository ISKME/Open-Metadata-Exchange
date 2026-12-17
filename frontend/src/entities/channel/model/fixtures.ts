import type { Channel } from './channel';

export const openstax: Channel = {
  name: 'OpenStax',
  slug: 'ome.openstax',
  library: 'OpenStax',
  subjects: ['Biology', 'Computer Science'],
  educationLevels: [],
  logo: 'https://node.example/api/imls/demo/openstax.svg',
  numResources: 2,
  lastModified: '2026-12-01T10:00:00Z',
  subscribed: false,
};

export const oapen: Channel = {
  ...openstax,
  name: 'OAPEN Library',
  slug: 'ome.oapen_books',
  library: 'OAPEN',
  subjects: ['Mathematics'],
  logo: null,
  numResources: 0,
};
