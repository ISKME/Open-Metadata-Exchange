import { ApiError } from '@/api';
import {
  buttonName,
  buttonText,
  doneMessage,
  failureMessage,
  isNoDatabase,
  NO_DATABASE_MESSAGE,
} from './subscribeState';

const httpError = (status: number) => new ApiError('failed', { kind: 'http', status, body: null });

describe('failureMessage', () => {
  test('a channel gone from the node and a node without a database get their own message', () => {
    expect(failureMessage(httpError(404), true)).toBe('This channel is no longer on this node.');
    expect(failureMessage(httpError(503), true)).toMatch(/^This node cannot keep subscriptions/);
  });

  test('any other failure asks to try again, for what was asked', () => {
    expect(failureMessage(httpError(500), true)).toBe('Subscribing failed. Try again.');
    expect(failureMessage(new ApiError('offline', { kind: 'network' }), false)).toBe(
      'Unsubscribing failed. Try again.',
    );
  });
});

describe('the button', () => {
  test('says what it will do, and what it is doing while it waits', () => {
    expect(buttonText(false, { kind: 'idle' })).toBe('Subscribe');
    expect(buttonText(true, { kind: 'idle' })).toBe('Subscribed');
    expect(buttonText(false, { kind: 'pending', subscribing: true })).toBe('Subscribing…');
    expect(buttonText(true, { kind: 'pending', subscribing: false })).toBe('Unsubscribing…');
  });

  test('its name holds its visible text and the channel', () => {
    expect(buttonName(false, { kind: 'idle' }, 'OpenStax')).toBe('Subscribe to OpenStax');
    expect(buttonName(true, { kind: 'idle' }, 'OpenStax')).toBe('Subscribed to OpenStax, press to unsubscribe');
    expect(buttonName(false, { kind: 'pending', subscribing: true }, 'OpenStax')).toBe('Subscribing… OpenStax');
  });

  test('after a change it names the channel, for a screen reader', () => {
    expect(doneMessage(true, 'OpenStax')).toBe('Subscribed to OpenStax.');
    expect(doneMessage(false, 'OpenStax')).toBe('Unsubscribed from OpenStax.');
  });
});

test('only a 503 means the node has no database, with one message for every view', () => {
  expect(isNoDatabase(httpError(503))).toBe(true);
  expect(isNoDatabase(httpError(500))).toBe(false);
  expect(isNoDatabase(new ApiError('offline', { kind: 'network' }))).toBe(false);
  expect(failureMessage(httpError(503), false)).toBe(NO_DATABASE_MESSAGE);
});
