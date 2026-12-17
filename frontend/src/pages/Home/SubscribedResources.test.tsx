import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { ApiError } from '@/api';
import { biology, python, resultOf } from '@/entities/resource/model/fixtures';
import type * as SubscribeModule from '@/features/SubscribeChannel';
import { useSubscribedResources, useSubscriptions } from '@/features/SubscribeChannel';
import type * as LibModule from '@/shared/lib';
import { usePreviousVisit } from '@/shared/lib';
import { mockQuery } from '@/shared/testing/mockQuery';
import { renderRoutes } from '@/shared/testing/renderRoutes';
import { SubscribedResources } from './SubscribedResources';

vi.mock('@/features/SubscribeChannel', async (importOriginal) => ({
  ...(await importOriginal<typeof SubscribeModule>()),
  useSubscriptions: vi.fn(),
  useSubscribedResources: vi.fn(),
}));
vi.mock('@/shared/lib', async (importOriginal) => ({
  ...(await importOriginal<typeof LibModule>()),
  usePreviousVisit: vi.fn(),
}));
vi.mock('@/entities/channel/api/useChannels', () => ({ useNodeLibrary: () => ({ data: undefined }) }));

const subscribedOn9th = [
  { slug: 'ome.openstax', name: 'OpenStax', since: '2026-12-01T00:00:00Z' },
  { slug: 'ome.oapen_books', name: 'OAPEN', since: '2026-12-09T21:00:00Z' },
];

function answering(
  subscriptions: Partial<ReturnType<typeof useSubscriptions>>,
  resources: Partial<ReturnType<typeof useSubscribedResources>> = { data: resultOf([]) },
) {
  mockQuery(useSubscriptions, { ...subscriptions });
  mockQuery(useSubscribedResources, { ...resources });
}

function renderSection() {
  renderRoutes([{ path: '/', element: <SubscribedResources rows={3} /> }]);
}

beforeEach(() => {
  vi.mocked(usePreviousVisit).mockReturnValue({ kind: 'at', at: new Date('2026-12-05T00:00:00Z') });
});

test('without subscriptions it says how to subscribe, and that nothing is imported', () => {
  answering({ data: [] });
  renderSection();
  expect(screen.getByText('No subscriptions yet')).toBeTruthy();
  expect(screen.getByText(/Nothing goes into your library until you save it/)).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Explore channels' }).getAttribute('href')).toBe('/explore');
});

test('lists the newest resources and marks only what is new since the subscription and the last visit', () => {
  const recent = { ...python, timestamp: '2026-12-10T10:00:00Z' };
  answering({ data: subscribedOn9th }, { data: resultOf([recent, biology]) });
  renderSection();
  const titles = screen.getAllByRole('heading', { level: 3 }).map((title) => title.closest('article')?.textContent);
  expect(titles[0]).toMatch(/Think Python.*New/);
  expect(titles[1]).toMatch(/Biology 2e/);
  expect(titles[1]).not.toMatch(/New/);
  expect(screen.getAllByRole('button', { name: /^Save to My Library/ })).toHaveLength(2);
});

test('subscriptions without resources get their own message', () => {
  answering({ data: subscribedOn9th });
  renderSection();
  expect(screen.getByText('Your subscriptions have no resources yet')).toBeTruthy();
});

test('a failure can be retried, and Try again asks for the subscriptions and their resources again', async () => {
  const subscriptionsRefetch = vi.fn();
  const resourcesRefetch = vi.fn();
  answering(
    { data: undefined, isError: true, error: new ApiError('down', { kind: 'network' }), refetch: subscriptionsRefetch },
    { data: resultOf([]), refetch: resourcesRefetch },
  );
  renderSection();
  expect(screen.getByText('The resources of your subscriptions could not be loaded')).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: /Try again/ }));
  expect(subscriptionsRefetch).toHaveBeenCalled();
  expect(resourcesRefetch).toHaveBeenCalled();
});

test('a node without a database says subscriptions are off, with no retry', () => {
  answering(
    {
      data: undefined,
      isError: true,
      error: new ApiError('no database', {
        kind: 'http',
        status: 503,
        body: { detail: 'This node runs without a database' },
      }),
    },
    {
      data: undefined,
      isError: true,
      error: new ApiError('no database', {
        kind: 'http',
        status: 503,
        body: { detail: 'This node runs without a database' },
      }),
    },
  );
  renderSection();
  expect(screen.getByText('Subscriptions are off on this node')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Try again/ })).toBeNull();
});

test('more resources than fit lead to Search with every subscribed channel as filter', () => {
  answering({ data: subscribedOn9th }, { data: resultOf([python, biology], 40) });
  renderSection();
  expect(screen.getByRole('link', { name: 'See all 40 resources' }).getAttribute('href')).toBe(
    '/search?channel=ome.openstax&channel=ome.oapen_books',
  );
});

test('when every resource fits, there is no link to see more', () => {
  answering({ data: subscribedOn9th }, { data: resultOf([python, biology]) });
  renderSection();
  expect(screen.queryByRole('link', { name: /^See all/ })).toBeNull();
});
