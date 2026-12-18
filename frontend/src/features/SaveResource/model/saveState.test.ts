import { ApiError } from '@/api';
import { savedState, stateAfterError } from './saveState';

const httpError = (status: number, body: unknown = null) =>
  new ApiError(`answered ${status}`, { kind: 'http', status, body });

describe('savedState', () => {
  test('keeps the address of the item in the library', () => {
    expect(savedState({ cms_id: '1', cms_url: 'https://dspace.example/items/1', status: 'saved' })).toEqual({
      kind: 'saved',
      cmsUrl: 'https://dspace.example/items/1',
    });
  });

  test('an empty address is no address', () => {
    expect(savedState({ cms_id: '1', cms_url: '', status: 'saved' })).toEqual({ kind: 'saved', cmsUrl: null });
  });
});

describe('stateAfterError', () => {
  test('a resource the library has already is saved, with its address', () => {
    const error = httpError(409, { detail: { cms_id: '1', cms_url: 'https://dspace.example/items/1' } });
    expect(stateAfterError(error)).toEqual({ kind: 'saved', cmsUrl: 'https://dspace.example/items/1' });
  });

  test('a 409 without an item is still saved', () => {
    expect(stateAfterError(httpError(409, { detail: 'exists' }))).toEqual({ kind: 'saved', cmsUrl: null });
  });

  test.each([401, 403, 404, 422, 501])(
    '%i says why and offers no retry, as a retry gives the same answer',
    (status) => {
      const state = stateAfterError(httpError(status));
      expect(state).toMatchObject({ kind: 'failed', canRetry: false });
    },
  );

  test('a library that did not answer can be tried again, and says which side failed', () => {
    expect(stateAfterError(httpError(502))).toEqual({
      kind: 'failed',
      message: 'Your library did not answer. Try again later.',
      canRetry: true,
    });
  });

  test.each([
    ['a server error', httpError(500)],
    ['no answer', new ApiError('offline', { kind: 'network' })],
  ])('%s can be tried again', (_case, error) => {
    expect(stateAfterError(error)).toEqual({ kind: 'failed', message: 'Saving failed. Try again.', canRetry: true });
  });
});
