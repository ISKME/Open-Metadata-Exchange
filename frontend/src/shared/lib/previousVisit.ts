import { useState } from 'react';

export type PreviousVisit = { kind: 'first' } | { kind: 'at'; at: Date } | { kind: 'unknown' };

export interface VisitStores {
  local: Pick<Storage, 'getItem' | 'setItem'>;
  session: Pick<Storage, 'getItem' | 'setItem'>;
}

const LAST_VISIT_KEY = 'ome:last-visit';
const TAB_VISIT_KEY = 'ome:previous-visit';
const FIRST_VISIT = 'first';

function visitOf(stored: string): PreviousVisit {
  if (stored === FIRST_VISIT) return { kind: 'first' };
  const at = new Date(stored);
  return Number.isNaN(at.getTime()) ? { kind: 'unknown' } : { kind: 'at', at };
}

// The previous visit is kept in sessionStorage, so it stays the same for the life of this tab and
// a reload still marks the same resources as new. The first read in a tab moves the last visit in
// localStorage to now, so the next tab compares with this moment. localStorage is written first:
// when that write fails, the tab keeps no visit and the next read tries again.
export function previousVisit({ local, session }: VisitStores, now: Date): PreviousVisit {
  const kept = session.getItem(TAB_VISIT_KEY);
  if (kept !== null) return visitOf(kept);
  const last = local.getItem(LAST_VISIT_KEY) ?? FIRST_VISIT;
  local.setItem(LAST_VISIT_KEY, now.toISOString());
  session.setItem(TAB_VISIT_KEY, last);
  return visitOf(last);
}

function readPreviousVisit(): PreviousVisit {
  try {
    return previousVisit({ local: localStorage, session: sessionStorage }, new Date());
  } catch (error) {
    console.warn('The previous visit cannot be kept, so no resource is marked new', error);
    return { kind: 'unknown' };
  }
}

export function usePreviousVisit(): PreviousVisit {
  const [visit] = useState(readPreviousVisit);
  return visit;
}
