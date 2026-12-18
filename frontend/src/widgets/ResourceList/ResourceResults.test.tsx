import { screen } from '@testing-library/react';
import { vi } from 'vitest';
import type { SearchResult } from '@/entities/resource';
import { biology, resultOf } from '@/entities/resource/model/fixtures';
import { renderRoutes } from '@/shared/testing/renderRoutes';
import { ResourceResults } from './ResourceResults';

function renderResults(result: SearchResult, page = 1) {
  renderRoutes([
    {
      path: '/',
      element: (
        <ResourceResults
          query={{ data: result, isPending: false, isError: false, error: null }}
          onRetry={vi.fn()}
          loading={<p>Loading…</p>}
          failedTitle="The resources could not be loaded"
          page={page}
          pathOf={(target) => `/list?page=${target}`}
          pagesLabel="Pages of resources"
          onNavigate={vi.fn()}
          noResults={{ title: 'Nothing in this list' }}
          list={{ withSave: false }}
        />
      ),
    },
  ]);
}

test('lists the resources with the pages of the list', () => {
  renderResults({ ...resultOf([biology], 40), page: 2, pageCount: 2 }, 2);
  expect(screen.getByRole('link', { name: 'Biology 2e' })).toBeTruthy();
  expect(screen.getByRole('navigation', { name: 'Pages of resources' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Page 1' }).getAttribute('href')).toBe('/list?page=1');
});

test('says when the list holds nothing', () => {
  renderResults(resultOf([]));
  expect(screen.getByText('Nothing in this list')).toBeTruthy();
  expect(screen.queryByRole('navigation', { name: 'Pages of resources' })).toBeNull();
});

test('a page past the last one leads back to the last page', () => {
  renderResults({ ...resultOf([], 40), pageCount: 2 }, 5);
  expect(screen.getByRole('link', { name: 'Go to page 2' }).getAttribute('href')).toBe('/list?page=2');
});
