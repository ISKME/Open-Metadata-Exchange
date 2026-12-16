import { ApiError } from './client';
import { loadErrorMessage } from './loadErrorMessage';

const UNREADABLE = 'The node sent an answer OME cannot read. Try again later.';

test.each([
  [new ApiError('offline', { kind: 'network' }), 'Check your connection and try again.'],
  [new ApiError('slow', { kind: 'timeout' }), 'The node took too long to answer. Try again in a moment.'],
  [new ApiError('500', { kind: 'http', status: 500, body: null }), 'The node had a problem. Try again in a moment.'],
  [new ApiError('404', { kind: 'http', status: 404, body: null }), UNREADABLE],
  [new ApiError('html', { kind: 'bad-response', status: 200, body: '<html>' }), UNREADABLE],
  [new Error('The Explore answer has no Microsites section'), UNREADABLE],
  [new ApiError('bug', { kind: 'unknown' }), 'Something went wrong in OME. Try again later.'],
])('%s gives "%s"', (error, message) => {
  expect(loadErrorMessage(error)).toBe(message);
});
