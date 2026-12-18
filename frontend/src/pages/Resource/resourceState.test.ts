import { describe, expect, it } from 'vitest';
import { ApiError } from '@/api';
import { biologyPage } from '@/entities/resource/model/fixtures';
import { resourceDetailOf } from '@/entities/resource/model/resourceDetail';
import { resourceStateOf } from './resourceState';

const biology = resourceDetailOf(biologyPage);
const waiting = { data: undefined, isPending: true, error: null };

describe('resourceStateOf', () => {
  it('shows a loaded resource', () => {
    expect(resourceStateOf('1', { ...waiting, data: biology, isPending: false })).toEqual({
      kind: 'loaded',
      resource: biology,
    });
  });

  it('calls an id that is no number missing, although its query never leaves pending', () => {
    expect(resourceStateOf('abc', waiting)).toEqual({ kind: 'missing' });
  });

  it('calls a 404 missing and any other failure failed', () => {
    const gone = new ApiError('gone', { kind: 'http', status: 404, body: null });
    const offline = new ApiError('offline', { kind: 'network' });
    expect(resourceStateOf('1', { ...waiting, isPending: false, error: gone })).toEqual({ kind: 'missing' });
    expect(resourceStateOf('1', { ...waiting, isPending: false, error: offline })).toEqual({
      kind: 'failed',
      error: offline,
    });
  });

  it('loads while the node answers', () => {
    expect(resourceStateOf('1', waiting)).toEqual({ kind: 'loading' });
  });
});
