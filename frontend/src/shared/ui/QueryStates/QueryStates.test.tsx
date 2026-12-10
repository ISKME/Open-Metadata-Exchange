import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { ApiError } from '@/api';
import { ThemeWrapper } from '@/shared/testing/ThemeWrapper';
import type { QueryView } from './queryState';
import { QueryStates, type QueryStatesProps } from './QueryStates';

const down = new ApiError('down', { kind: 'network' });
const noDatabase = new ApiError('no database', {
  kind: 'http',
  status: 503,
  body: { detail: 'This node runs without a database' },
});

function renderStates(query: Partial<QueryView<string[]>>, props: Partial<QueryStatesProps<string[]>> = {}) {
  const onRetry = vi.fn();
  render(
    <QueryStates
      query={{ data: undefined, isPending: false, isError: false, error: null, ...query }}
      onRetry={onRetry}
      loading={<p>Loading the list…</p>}
      failedTitle="The list could not be loaded"
      {...props}
    >
      {(items) => <p>{items.join(', ')}</p>}
    </QueryStates>,
    { wrapper: ThemeWrapper },
  );
  return onRetry;
}

test('shows the loading state while the query has no answer', () => {
  renderStates({ isPending: true });
  expect(screen.getByText('Loading the list…')).toBeTruthy();
});

test('a failed query says why, and Try again retries', async () => {
  const onRetry = renderStates({ isError: true, error: down });
  const alert = screen.getByRole('alert');
  expect(alert.textContent).toContain('The list could not be loaded');
  expect(alert.textContent).toContain('Check your connection and try again.');
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(onRetry).toHaveBeenCalledOnce();
});

test('a node without a database shows the empty state the page gives for it', () => {
  renderStates(
    { isError: true, error: noDatabase },
    { noDatabase: { title: 'Lists are off on this node', message: 'Ask the administrator.' } },
  );
  expect(screen.getByText('Lists are off on this node')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
});

test('a node without a database is a failure when the page gives no empty state for it', () => {
  renderStates({ isError: true, error: noDatabase });
  expect(screen.getByRole('alert').textContent).toContain('The list could not be loaded');
});

test('shows the data, and the empty state when the data holds nothing', () => {
  const empty = (items: string[]) => (items.length === 0 ? { title: 'Nothing here yet' } : null);
  renderStates({ data: ['a', 'b'] }, { empty });
  expect(screen.getByText('a, b')).toBeTruthy();
  expect(screen.queryByText('Nothing here yet')).toBeNull();
});

test('data that holds nothing shows the empty state instead', () => {
  renderStates({ data: [] }, { empty: () => ({ title: 'Nothing here yet' }) });
  expect(screen.getByText('Nothing here yet')).toBeTruthy();
});

test('a failed refresh keeps the data and says so above it', () => {
  renderStates(
    { data: ['a'], isError: true, error: down },
    { refreshFailedTitle: 'The results could not be refreshed' },
  );
  expect(screen.getByRole('alert').textContent).toContain('The results could not be refreshed');
  expect(screen.getByText('a')).toBeTruthy();
});

test('a query that does not report a failed refresh shows only its data', () => {
  renderStates({ data: ['a'], isError: true, error: down }, { reportRefreshFailure: false });
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByText('a')).toBeTruthy();
});

test('a failed refresh of a list that was empty says so above the empty state', () => {
  renderStates({ data: [], isError: true, error: down }, { empty: () => ({ title: 'Nothing here yet' }) });
  expect(screen.getByRole('alert').textContent).toContain('The list could not be refreshed');
  expect(screen.getByText('Nothing here yet')).toBeTruthy();
});

test('a failed refresh has a title of its own by default', () => {
  renderStates({ data: ['a'], isError: true, error: down });
  expect(screen.getByRole('alert').textContent).toContain('The list could not be refreshed');
});
