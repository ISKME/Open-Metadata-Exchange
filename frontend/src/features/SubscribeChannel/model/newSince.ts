import type { Resource } from '@/entities/resource';
import type { PreviousVisit } from '@/shared/lib';
import type { Subscription } from './subscription';

export function isNewSince(published: string, subscribedSince: string, visit: PreviousVisit): boolean {
  const at = Date.parse(published);
  const since = Date.parse(subscribedSince);
  if (visit.kind === 'unknown' || Number.isNaN(at) || Number.isNaN(since) || at <= since) return false;
  return visit.kind === 'first' || at > visit.at.getTime();
}

export function newResourcesSince(
  subscriptions: Pick<Subscription, 'slug' | 'since'>[],
  visit: PreviousVisit,
): (resource: Pick<Resource, 'channel' | 'timestamp'>) => boolean {
  const since = new Map(subscriptions.map(({ slug, since: subscribedAt }) => [slug, subscribedAt]));
  return ({ channel, timestamp }) => {
    const subscribedAt = since.get(channel);
    return subscribedAt !== undefined && isNewSince(timestamp, subscribedAt, visit);
  };
}
