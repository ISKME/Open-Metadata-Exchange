import { screen } from '@testing-library/react';
import { vi } from 'vitest';
import { apiClient } from './mockApi';
import { mockQuery } from './mockQuery';
import { createTestQueryClient } from './queryClient';
import { renderRoutes, renderRoutesRecordingErrors, urlOf } from './renderRoutes';

test('renderRoutes opens the URL with its history state, and urlOf reads it back', () => {
  const router = renderRoutes([{ path: '/search', element: <p>Search</p> }], '/search?q=cells', { from: 'home' });
  expect(screen.getByText('Search')).toBeTruthy();
  expect(urlOf(router)).toBe('/search?q=cells');
  expect(router.state.location.state).toEqual({ from: 'home' });
});

test('an error thrown while a route renders is recorded, so renderRoutes can fail the test on it', () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const broken = new Error('broken page');
  function Broken(): never {
    throw broken;
  }
  const { routeErrors } = renderRoutesRecordingErrors([{ path: '/', element: <Broken /> }]);
  expect(routeErrors).toEqual([broken]);
});

test('a test query client does not retry, unless the test asks for it', () => {
  expect(createTestQueryClient().getDefaultOptions().queries?.retry).toBe(false);
  const retrying = createTestQueryClient({ defaultOptions: { queries: { retry: 2 } } });
  expect(retrying.getDefaultOptions().queries?.retry).toBe(2);
});

describe('mockQuery', () => {
  const useAnswer = vi.fn((): { data: string | undefined; isPending: boolean; isError: boolean; error: unknown } => ({
    data: undefined,
    isPending: false,
    isError: false,
    error: null,
  }));

  test('without data or an error the query is still pending', () => {
    mockQuery(useAnswer, {});
    expect(useAnswer()).toMatchObject({ data: undefined, isPending: true, isError: false, error: null });
  });

  test('with data the query has loaded', () => {
    mockQuery(useAnswer, { data: 'loaded' });
    expect(useAnswer()).toMatchObject({ data: 'loaded', isPending: false, isError: false, error: null });
  });

  test('with an error the query has failed, and keeps the data it may still have', () => {
    const down = new Error('down');
    mockQuery(useAnswer, { error: down });
    expect(useAnswer()).toMatchObject({ data: undefined, isPending: false, isError: true, error: down });
    mockQuery(useAnswer, { data: 'old', error: down });
    expect(useAnswer()).toMatchObject({ data: 'old', isPending: false, isError: true });
  });

  test('fields the test gives win', () => {
    mockQuery(useAnswer, { data: 'loaded', isPending: true });
    expect(useAnswer()).toMatchObject({ data: 'loaded', isPending: true });
  });
});

test('the mocked API client rejects a call the test did not answer', async () => {
  await expect(apiClient.get('/api/imls/v2/resources/')).rejects.toThrow(
    'unexpected API call to /api/imls/v2/resources/',
  );
  await expect(apiClient.post('/api/save')).rejects.toThrow('unexpected API call to /api/save');
});
