import { previousVisit, type VisitStores } from './previousVisit';

function memoryStorage(): VisitStores['local'] {
  const items = new Map<string, string>();
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => void items.set(key, value) };
}

const ninth = new Date('2026-12-09T21:01:00Z');
const tenth = new Date('2026-12-10T10:05:00Z');

test('the very first visit has no previous visit', () => {
  expect(previousVisit({ local: memoryStorage(), session: memoryStorage() }, ninth)).toEqual({ kind: 'first' });
});

test('a reload in the same session keeps the same previous visit', () => {
  const local = memoryStorage();
  previousVisit({ local, session: memoryStorage() }, ninth);
  const session = memoryStorage();
  const first = previousVisit({ local, session }, tenth);
  const reload = previousVisit({ local, session }, new Date('2026-12-10T10:06:00Z'));
  expect(first).toEqual({ kind: 'at', at: ninth });
  expect(reload).toEqual(first);
});

test('the next session compares with the start of the one before', () => {
  const local = memoryStorage();
  previousVisit({ local, session: memoryStorage() }, ninth);
  previousVisit({ local, session: memoryStorage() }, tenth);
  expect(previousVisit({ local, session: memoryStorage() }, new Date('2026-12-10T15:00:00Z'))).toEqual({
    kind: 'at',
    at: tenth,
  });
});

test('a stored value that is not a date is unknown, so nothing is marked new', () => {
  const local = memoryStorage();
  local.setItem('ome:last-visit', 'yesterday');
  expect(previousVisit({ local, session: memoryStorage() }, tenth)).toEqual({ kind: 'unknown' });
});

test('when the last visit cannot be stored, the tab keeps nothing and the next read tries again', () => {
  const full = {
    getItem: () => null,
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
  };
  const session = memoryStorage();
  expect(() => previousVisit({ local: full, session }, tenth)).toThrow('QuotaExceededError');
  expect(session.getItem('ome:previous-visit')).toBeNull();
});
