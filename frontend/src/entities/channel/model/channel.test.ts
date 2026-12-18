import { tile } from '@/shared/theme/tokens';
import {
  channelCount,
  channelsOf,
  displayName,
  initials,
  isNodeChannel,
  channelParents,
  libraryCrumb,
  nodeLibraryOf,
  resourceCount,
  tileOf,
  withSubscribed,
  type Channel,
} from './channel';
import { channelSection, exploreAnswer } from './fixtures';

const openstax: Channel = {
  name: 'OpenStax',
  slug: 'ome.openstax',
  library: 'Odisee',
  subjects: [],
  educationLevels: [],
  logo: null,
  numResources: 2,
  lastModified: '2026-12-01T10:00:00Z',
  subscribed: false,
};

describe('channelsOf', () => {
  test('takes the channels from the channel section, in the order of the API', () => {
    const odisee = { ...openstax, name: 'Odisee', slug: 'ome.odisee' };
    const answer = exploreAnswer([channelSection([odisee, openstax])]);
    expect(channelsOf(answer)).toEqual([odisee, openstax]);
  });

  test('gives no channels for an empty channel section', () => {
    expect(channelsOf(exploreAnswer([channelSection([])]))).toEqual([]);
  });

  test('throws when the API has no channel section', () => {
    expect(() => channelsOf(exploreAnswer([]))).toThrow('no channels section');
  });
});

test.each([
  [0, 'No resources yet'],
  [1, '1 resource'],
  [12, '12 resources'],
])('resourceCount(%i) is "%s"', (count, text) => {
  expect(resourceCount(count)).toBe(text);
});

test.each([
  [1, '1 channel'],
  [4, '4 channels'],
])('channelCount(%i) is "%s"', (count, text) => {
  expect(channelCount(count)).toBe(text);
});

test.each([
  ['ome.openstax', 'OP'],
  ['ome.mit_opencourseware', 'MO'],
  ['ome.oapen_books', 'OB'],
  ['odisee', 'OD'],
])('initials of %s are %s', (slug, letters) => {
  expect(initials(slug)).toBe(letters);
});

test.each([
  ['Metadata from MIT OpenCourseWare courses https://ocw.mit.edu', 'Metadata from MIT OpenCourseWare courses'],
  ['Metadata from a DSpace repository', 'Metadata from a DSpace repository'],
  ['Books https://a.example and https://b.example/x', 'Books and'],
  ['https://ocw.mit.edu', 'ome.example'],
  ['', 'ome.example'],
])('displayName of "%s" is "%s"', (name, shown) => {
  expect(displayName({ name, slug: 'ome.example' })).toBe(shown);
});

test('tileOf gives a channel always the same tile', () => {
  expect(tileOf('ome.openstax')).toBe(tileOf('ome.openstax'));
  expect(tile).toContain(tileOf('ome.openstax'));
});

test('nodeLibraryOf names the library of this node and the channel it shares in', () => {
  expect(nodeLibraryOf(exploreAnswer([]))).toEqual({ name: 'Odisee', channel: 'ome.odisee' });
});

test('nodeLibraryOf refuses an answer without a channel for the library', () => {
  const answer = exploreAnswer([]);
  expect(() => nodeLibraryOf({ ...answer, clientInfo: { ...answer.clientInfo, slug: ' ' } })).toThrow(
    'names no channel',
  );
});

test('isNodeChannel is true only for the channel the library of this node shares in', () => {
  const node = { name: 'Odisee', channel: 'ome.odisee' };
  expect(isNodeChannel('ome.odisee', node)).toBe(true);
  expect(isNodeChannel('ome.openstax', node)).toBe(false);
  expect(isNodeChannel('ome.odisee', undefined)).toBe(false);
});

test('channelParents starts at Explore, or at the given crumb, and adds the library when there is one', () => {
  const search = { label: 'Search results', to: '/search?q=cells' };
  expect(channelParents(openstax)).toEqual([
    { label: 'Explore', to: '/explore' },
    { label: 'Odisee', to: '/libraries/Odisee' },
  ]);
  expect(channelParents({ ...openstax, library: '' }, search)).toEqual([search]);
  expect(channelParents(undefined)).toEqual([{ label: 'Explore', to: '/explore' }]);
});

test('libraryCrumb leads to the library of a channel, and is left out without one', () => {
  expect(libraryCrumb(openstax)).toEqual({ label: 'Odisee', to: '/libraries/Odisee' });
  expect(libraryCrumb({ ...openstax, library: ' ' })).toBeNull();
  expect(libraryCrumb(undefined)).toBeNull();
});

describe('subscriptions', () => {
  test('withSubscribed changes only the channel it names', () => {
    const channels = [openstax, { ...openstax, slug: 'ome.other' }];
    expect(withSubscribed(channels, 'ome.other', true).map(({ subscribed }) => subscribed)).toEqual([false, true]);
  });
});
