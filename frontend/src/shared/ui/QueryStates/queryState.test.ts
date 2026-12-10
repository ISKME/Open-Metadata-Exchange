import { ApiError, isNoDatabase } from '@/api';
import { bothQueries, queryStateOf, type QueryView } from './queryState';

const down = new ApiError('down', { kind: 'network' });

function view<Data>(fields: Partial<QueryView<Data>>): QueryView<Data> {
  return { data: undefined, isPending: false, isError: false, error: null, ...fields };
}

describe('queryStateOf', () => {
  test('a query without an answer yet is loading', () => {
    expect(queryStateOf(view({ isPending: true }))).toEqual({ kind: 'loading' });
  });

  test('a query that failed without data has failed, with its error', () => {
    expect(queryStateOf(view({ isError: true, error: down }))).toEqual({ kind: 'failed', error: down });
  });

  test('a query with data is loaded, and says when its refresh failed', () => {
    expect(queryStateOf(view({ data: ['a'] }))).toEqual({
      kind: 'loaded',
      data: ['a'],
      refreshFailed: false,
      error: null,
    });
    expect(queryStateOf(view({ data: ['a'], isError: true, error: down }))).toEqual({
      kind: 'loaded',
      data: ['a'],
      refreshFailed: true,
      error: down,
    });
  });

  test('data that is falsy still counts as loaded', () => {
    expect(queryStateOf(view({ data: 0 })).kind).toBe('loaded');
  });
});

describe('bothQueries', () => {
  test('has data only when both queries have it', () => {
    expect(bothQueries(view({ data: 1 }), view({ data: 'two' })).data).toEqual([1, 'two']);
    expect(bothQueries(view({ data: 1 }), view<string>({})).data).toBeUndefined();
    expect(bothQueries(view<number>({}), view({ data: 'two' })).data).toBeUndefined();
  });

  test('is pending or failed when either query is, with the first error it finds', () => {
    const other = new ApiError('other', { kind: 'timeout' });
    expect(bothQueries(view({ isPending: true }), view({})).isPending).toBe(true);
    expect(bothQueries(view({}), view({ isPending: true })).isPending).toBe(true);
    const failed = bothQueries(view({ isError: true, error: down }), view({ isError: true, error: other }));
    expect(failed).toMatchObject({ isError: true, error: down });
    expect(bothQueries(view({}), view({ isError: true, error: other }))).toMatchObject({ isError: true, error: other });
  });

  test('takes the error of the query that has no data before the one that only failed to refresh', () => {
    const noDatabase = new ApiError('no database', {
      kind: 'http',
      status: 503,
      body: { detail: 'This node runs without a database' },
    });
    const failed = bothQueries(
      view({ data: 1, isError: true, error: down }),
      view<string>({ isError: true, error: noDatabase }),
    );
    expect(failed.error).toBe(noDatabase);
    expect(isNoDatabase(failed.error)).toBe(true);
  });
});
