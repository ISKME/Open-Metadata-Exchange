import { oapen, openstax } from '@/entities/channel/model/fixtures';
import { channelNameOf, otherResourcesLabel, resourceParents } from './resourceNavigation';

describe('resourceParents', () => {
  test('lead back through Explore, the library and the channel', () => {
    expect(resourceParents(null, 'ome.openstax', openstax)).toEqual([
      { label: 'Explore', to: '/explore' },
      { label: 'OpenStax', to: '/libraries/OpenStax' },
      { label: 'OpenStax', to: '/channels/ome.openstax' },
    ]);
  });

  test('start at the search the reader came from', () => {
    const parents = resourceParents({ fromSearch: '/search?q=cells' }, 'ome.openstax', openstax);
    expect(parents[0]).toEqual({ label: 'Search results', to: '/search?q=cells' });
  });

  test('ignore a way back that does not lead into Search', () => {
    expect(resourceParents({ fromSearch: 'https://elsewhere.example' }, 'ome.openstax', openstax)[0]).toEqual({
      label: 'Explore',
      to: '/explore',
    });
  });

  test('without the channel list name no slug, and leave the library out', () => {
    expect(resourceParents(null, 'ome.openstax', undefined)).toEqual([
      { label: 'Explore', to: '/explore' },
      { label: 'Channel', to: '/channels/ome.openstax' },
    ]);
  });
});

test('channelNameOf names a known channel, and an unknown one only as a channel', () => {
  expect(channelNameOf(oapen)).toBe('OAPEN Library');
  expect(channelNameOf(undefined)).toBe('Channel');
});

test('otherResourcesLabel names the channel when it is known', () => {
  expect(otherResourcesLabel(openstax)).toBe('See the other resources of OpenStax');
  expect(otherResourcesLabel(undefined)).toBe('See the other resources of this channel');
});
