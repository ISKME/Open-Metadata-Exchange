import type { Schemas } from '@/api';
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

const ODISEE = { name: 'Odisee', slug: 'ome.odisee' };

export function channelSection(channels: Channel[]): Schemas['ExploreSection'] {
  return { type: 'channels', name: 'By Channels', data: channels };
}

export function exploreAnswer(sections: Schemas['ExploreSection'][], clientInfo = ODISEE): Schemas['ExploreSummary'] {
  return {
    sections,
    response: { code: 200, message: 'Successful Operation' },
    userInfo: { email: '', isAuthenticated: true, name: '' },
    clientInfo,
  };
}
