import { describe, expect, it } from 'vitest';
import { openstax } from './fixtures';
import { lookUpInList } from './listLookup';

const bySlug = (slug: string) => (channels: (typeof openstax)[]) =>
  channels.find((known) => known.slug === slug) ?? null;

const settled = { isFetching: false, isError: false, error: null, isFresh: true };
const failure = new Error('offline');

describe('lookUpInList', () => {
  it('finds a channel of the list, also while the list refreshes or after a failed refresh', () => {
    expect(lookUpInList([openstax], bySlug(openstax.slug), settled)).toEqual({ kind: 'found', found: openstax });
    expect(
      lookUpInList([openstax], bySlug(openstax.slug), {
        isFetching: true,
        isError: true,
        error: failure,
        isFresh: true,
      }),
    ).toEqual({
      kind: 'found',
      found: openstax,
    });
  });

  it('calls a channel missing only when a fresh list does not have it', () => {
    expect(lookUpInList([openstax], bySlug('ome.gone'), settled)).toEqual({ kind: 'missing' });
  });

  it('waits for a fresh list before it calls a channel of a cached list missing', () => {
    expect(lookUpInList([openstax], bySlug('ome.new'), { ...settled, isFresh: false })).toEqual({ kind: 'loading' });
  });

  it('waits while an older list without the channel refreshes', () => {
    expect(
      lookUpInList([openstax], bySlug('ome.new'), { isFetching: true, isError: false, error: null, isFresh: true }),
    ).toEqual({
      kind: 'loading',
    });
  });

  it('says the list failed when the refresh of an older list without the channel fails', () => {
    expect(
      lookUpInList([openstax], bySlug('ome.new'), { isFetching: false, isError: true, error: failure, isFresh: true }),
    ).toEqual({
      kind: 'failed',
      error: failure,
    });
  });

  it('shows the wait again while Try again runs after a failure', () => {
    const retrying = { isFetching: true, isError: true, error: failure, isFresh: true };
    expect(lookUpInList(undefined, bySlug('ome.new'), retrying)).toEqual({ kind: 'loading' });
    expect(lookUpInList([openstax], bySlug('ome.new'), retrying)).toEqual({ kind: 'loading' });
  });

  it('loads, then fails, without any list', () => {
    expect(
      lookUpInList(undefined, bySlug('ome.new'), { isFetching: true, isError: false, error: null, isFresh: true }),
    ).toEqual({
      kind: 'loading',
    });
    expect(
      lookUpInList(undefined, bySlug('ome.new'), { isFetching: false, isError: true, error: failure, isFresh: true }),
    ).toEqual({
      kind: 'failed',
      error: failure,
    });
  });
});
