import { oapen, openstax } from '@/entities/channel/model/fixtures';
import { biology, resultOf } from '@/entities/resource/model/fixtures';
import { allResourcesPath, subscribedRows, subscribedSummary } from './subscription';

const subscription = (slug: string) => ({ slug, name: slug, since: '2026-12-09T21:00:00Z' });

test('a channel on the node is listed as subscribed, one that is not is gone', () => {
  const rows = subscribedRows([subscription(openstax.slug), subscription('ome.gone')], [openstax, oapen]);
  expect(rows).toEqual([
    { kind: 'listed', channel: { ...openstax, subscribed: true } },
    { kind: 'gone', subscription: subscription('ome.gone') },
  ]);
});

test('without the channels of the node no row is called gone', () => {
  expect(subscribedRows([subscription(openstax.slug)], undefined)).toEqual([
    { kind: 'unknown', subscription: subscription(openstax.slug) },
  ]);
});

test('the summary gives the count', () => {
  expect(subscribedSummary(0)).toBe('Your library subscribes to no channels.');
  expect(subscribedSummary(1)).toBe('Your library subscribes to 1 channel.');
  expect(subscribedSummary(2)).toBe('Your library subscribes to 2 channels.');
});

test('more resources than shown lead to Search with only the channels that have resources', () => {
  const result = {
    ...resultOf([biology], 40),
    channels: [
      { slug: 'ome.openstax', name: 'OpenStax', count: 40 },
      { slug: 'ome.gone', name: 'ome.gone', count: 0 },
    ],
  };
  expect(allResourcesPath(result)).toBe('/search?channel=ome.openstax');
});

test('when every resource is shown there is no path to more', () => {
  expect(allResourcesPath(resultOf([biology]))).toBeNull();
});
