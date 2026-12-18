import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderRoutes, urlOf } from '@/shared/testing/renderRoutes';
import { useUrlState, withChange } from './useUrlState';

interface ListState {
  sort: string;
  page: number;
}

const stateOf = (search: string): ListState => {
  const params = new URLSearchParams(search);
  return { sort: params.get('sort') ?? 'newest', page: Number(params.get('page') ?? 1) };
};
const pathOf = ({ sort, page }: ListState) => `/list?sort=${sort}&page=${page}`;

function List() {
  const { state, update } = useUrlState(stateOf, pathOf);
  return (
    <>
      <p>
        {state.sort} on page {state.page}
      </p>
      <button type="button" onClick={() => update({ sort: 'title' })}>
        Sort by title
      </button>
      <button type="button" onClick={() => update({ sort: 'oldest' }, { replace: true })}>
        Sort oldest first in place
      </button>
      <button type="button" onClick={() => update({ page: state.page + 1 })}>
        Next page
      </button>
    </>
  );
}

function renderList() {
  return renderRoutes([{ path: '/list', element: <List /> }], '/list?sort=newest&page=3');
}

test('withChange applies the change and starts again on the first page', () => {
  expect(withChange({ sort: 'newest', page: 3 }, { sort: 'title' })).toEqual({ sort: 'title', page: 1 });
  expect(withChange({ sort: 'newest', page: 3 }, { page: 2 })).toEqual({ sort: 'newest', page: 2 });
});

test('withChange keeps a field that the change leaves undefined', () => {
  expect(withChange({ sort: 'newest', page: 3 }, { sort: undefined, page: undefined })).toEqual({
    sort: 'newest',
    page: 1,
  });
});

test('reads the state from the URL', () => {
  renderList();
  expect(screen.getByText('newest on page 3')).toBeTruthy();
});

test('a change goes to its URL on the first page, unless it names a page', async () => {
  const router = renderList();
  await userEvent.click(screen.getByRole('button', { name: 'Sort by title' }));
  expect(urlOf(router)).toBe('/list?sort=title&page=1');
  await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
  expect(urlOf(router)).toBe('/list?sort=title&page=2');
});

test('a change can replace the current entry of the history', async () => {
  const router = renderList();
  await userEvent.click(screen.getByRole('button', { name: 'Sort oldest first in place' }));
  expect(urlOf(router)).toBe('/list?sort=oldest&page=1');
  expect(router.state.historyAction).toBe('REPLACE');
});
