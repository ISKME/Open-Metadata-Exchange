import { isNewSince } from './newSince';

const SUBSCRIBED = '2026-12-09T21:00:00Z';
const visitAt = (at: string) => ({ kind: 'at', at: new Date(at) }) as const;

test('a resource from before the subscription is never new', () => {
  expect(isNewSince('2026-12-08T10:00:00Z', SUBSCRIBED, { kind: 'first' })).toBe(false);
});

test('on the first visit, every resource since the subscription is new', () => {
  expect(isNewSince('2026-12-10T10:00:00Z', SUBSCRIBED, { kind: 'first' })).toBe(true);
});

test('a resource is new only when it came after the previous visit', () => {
  expect(isNewSince('2026-12-10T10:00:00Z', SUBSCRIBED, visitAt('2026-12-09T21:01:00Z'))).toBe(true);
  expect(isNewSince('2026-12-10T10:00:00Z', SUBSCRIBED, visitAt('2026-12-10T10:05:00Z'))).toBe(false);
});

test('without a known previous visit nothing is marked new', () => {
  expect(isNewSince('2026-12-10T10:00:00Z', SUBSCRIBED, { kind: 'unknown' })).toBe(false);
});

test('a date that cannot be read is never new', () => {
  expect(isNewSince('not a date', SUBSCRIBED, { kind: 'first' })).toBe(false);
  expect(isNewSince('2026-12-10T10:00:00Z', 'not a date', { kind: 'first' })).toBe(false);
});
