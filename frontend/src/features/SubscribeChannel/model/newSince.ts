import type { PreviousVisit } from '@/shared/lib';

export function isNewSince(published: string, subscribedSince: string, visit: PreviousVisit): boolean {
  const at = Date.parse(published);
  const since = Date.parse(subscribedSince);
  if (visit.kind === 'unknown' || Number.isNaN(at) || Number.isNaN(since) || at <= since) return false;
  return visit.kind === 'first' || at > visit.at.getTime();
}
