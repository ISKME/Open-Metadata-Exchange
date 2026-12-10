import { screen } from '@testing-library/react';
import { vi } from 'vitest';
import { mockQuery } from './mockQuery';
import { createTestQueryClient } from './queryClient';
import { renderRoutes, urlOf } from './renderRoutes';

test('renderRoutes opens the URL with its history state, and urlOf reads it back', () => {
  const router = renderRoutes([{ path: '/search', element: <p>Search</p> }], '/search?q=cells', { from: 'home' });
  expect(screen.getByText('Search')).toBeTruthy();
  expect(urlOf(router)).toBe('/search?q=cells');
  expect(router.state.location.state).toEqual({ from: 'home' });
});

test('a test query client does not retry, unless the test asks for it', () => {
  expect(createTestQueryClient().getDefaultOptions().queries?.retry).toBe(false);
  const retrying = createTestQueryClient({ defaultOptions: { queries: { retry: 2 } } });
  expect(retrying.getDefaultOptions().queries?.retry).toBe(2);
});

test('mockQuery answers as a loaded query with the given fields on top', () => {
  const useAnswer = vi.fn((): { data: string | undefined; isPending: boolean; isError: boolean } => ({
    data: undefined,
    isPending: true,
    isError: false,
  }));
  mockQuery(useAnswer, { data: 'loaded' });
  expect(useAnswer()).toMatchObject({ data: 'loaded', isPending: false, isError: false, error: null });
});
