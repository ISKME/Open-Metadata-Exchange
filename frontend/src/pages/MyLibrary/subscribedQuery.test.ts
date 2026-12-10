import { ApiError } from '@/api';
import { openstax } from '@/entities/channel/model/fixtures';
import type { QueryView } from '@/shared/ui';
import { subscribedQuery } from './subscribedQuery';

const subscription = { slug: 'ome.openstax', name: 'OpenStax', since: '2026-12-09T21:00:00Z' };
const down = new ApiError('down', { kind: 'network' });

function view<Data>(fields: Partial<QueryView<Data>>): QueryView<Data> {
  return { data: undefined, isPending: false, isError: false, error: null, ...fields };
}

test('has data as soon as the subscriptions are there, with or without the channels', () => {
  expect(subscribedQuery(view({ data: [subscription] }), view({ data: [openstax] })).data).toEqual({
    subscriptions: [subscription],
    channels: [openstax],
  });
  expect(subscribedQuery(view({ data: [subscription] }), view({ isError: true, error: down })).data).toEqual({
    subscriptions: [subscription],
    channels: undefined,
  });
});

test('waits for the channels while they load, but not after they failed', () => {
  expect(subscribedQuery(view({ data: [] }), view({ isPending: true })).isPending).toBe(true);
  expect(subscribedQuery(view({ data: [] }), view({ isPending: true, isError: true, error: down })).isPending).toBe(
    false,
  );
});

test('a failure of either list counts, with the error of the subscriptions first', () => {
  const other = new ApiError('other', { kind: 'timeout' });
  expect(subscribedQuery(view({ isError: true, error: down }), view({ isError: true, error: other }))).toMatchObject({
    data: undefined,
    isError: true,
    error: down,
  });
  expect(subscribedQuery(view({ data: [] }), view({ isError: true, error: other }))).toMatchObject({
    isError: true,
    error: other,
  });
});
