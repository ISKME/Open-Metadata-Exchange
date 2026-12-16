import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { useNodeLibrary } from '@/entities/channel/api/useChannels';
import { openstax } from '@/entities/channel/model/fixtures';
import { ThemeWrapper } from '@/shared/testing/ThemeWrapper';
import { useSubscribe } from '../api/subscriptions';
import type { SubscribeState } from '../model/subscribeState';
import { SubscribeButton } from './SubscribeButton';

vi.mock('../api/subscriptions', () => ({ useSubscribe: vi.fn() }));
vi.mock('@/entities/channel/api/useChannels', () => ({ useNodeLibrary: vi.fn() }));

beforeEach(() => {
  vi.mocked(useNodeLibrary).mockReturnValue({ data: { name: 'Odisee', channel: 'ome.odisee' } } as ReturnType<
    typeof useNodeLibrary
  >);
});

function inState(state: SubscribeState, subscribed = false) {
  const setSubscribed = vi.fn();
  vi.mocked(useSubscribe).mockReturnValue({ state, setSubscribed });
  render(<SubscribeButton channel={{ ...openstax, subscribed }} />, { wrapper: ThemeWrapper });
  return setSubscribed;
}

test('the channel of this node has no Subscribe', () => {
  vi.mocked(useNodeLibrary).mockReturnValue({ data: { name: 'OpenStax', channel: openstax.slug } } as ReturnType<
    typeof useNodeLibrary
  >);
  inState({ kind: 'idle' });
  expect(screen.queryByRole('button')).toBeNull();
  expect(screen.getByText(/^Your library/)).toBeTruthy();
});

test('Subscribe subscribes to the channel', async () => {
  const setSubscribed = inState({ kind: 'idle' });
  await userEvent.click(screen.getByRole('button', { name: 'Subscribe to OpenStax' }));
  expect(setSubscribed).toHaveBeenCalledWith(true);
});

test('a subscribed channel says so, and the button unsubscribes', async () => {
  const setSubscribed = inState({ kind: 'idle' }, true);
  const button = screen.getByRole('button', { name: 'Subscribed to OpenStax, press to unsubscribe' });
  expect(button.textContent).toBe('Subscribed');
  expect(button.className).toMatch(/MuiButton-contained/);
  await userEvent.click(button);
  expect(setSubscribed).toHaveBeenCalledWith(false);
});

test('while it waits the button says so, cannot be pressed again and keeps the focus', async () => {
  const setSubscribed = inState({ kind: 'pending', subscribing: true });
  const button = screen.getByRole('button', { name: 'Subscribing… OpenStax' });
  expect(button.getAttribute('aria-disabled')).toBe('true');
  await userEvent.click(button);
  expect(setSubscribed).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(button);
});

test('after subscribing only a screen reader hears it, by the name of the channel', () => {
  inState({ kind: 'done', subscribed: true }, true);
  const status = screen.getByRole('status');
  expect(status.textContent).toBe('Subscribed to OpenStax.');
  expect(getComputedStyle(status).position).toBe('absolute');
});

test('a failure is an alert of its own and the button stays, to try again', () => {
  inState({ kind: 'failed', message: 'Subscribing failed. Try again.' });
  expect(screen.getByRole('alert').textContent).toBe('Subscribing failed. Try again.');
  expect(screen.getByRole('status').textContent).toBe('');
  expect(screen.getByRole('button', { name: 'Subscribe to OpenStax' })).toBeTruthy();
});

test('the own channel that was subscribed anyway can still be unsubscribed', () => {
  vi.mocked(useNodeLibrary).mockReturnValue({ data: { name: 'OpenStax', channel: openstax.slug } } as ReturnType<
    typeof useNodeLibrary
  >);
  inState({ kind: 'idle' }, true);
  expect(screen.getByRole('button', { name: 'Subscribed to OpenStax, press to unsubscribe' })).toBeTruthy();
  expect(screen.queryByText(/^Your library/)).toBeNull();
});

test.each<SubscribeState>([
  { kind: 'pending', subscribing: false },
  { kind: 'done', subscribed: false },
])('the own channel keeps its button while and after an unsubscribe (%o)', (state) => {
  vi.mocked(useNodeLibrary).mockReturnValue({ data: { name: 'OpenStax', channel: openstax.slug } } as ReturnType<
    typeof useNodeLibrary
  >);
  inState(state, false);
  expect(screen.getByRole('button')).toBeTruthy();
  expect(screen.queryByText(/^Your library/)).toBeNull();
});
