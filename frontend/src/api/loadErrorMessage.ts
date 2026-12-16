import { ApiError, isServerError } from './client';

const UNREADABLE = 'The node sent an answer OME cannot read. Try again later.';

export function loadErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return UNREADABLE;
  switch (error.kind) {
    case 'network':
    case 'cancelled':
      return 'Check your connection and try again.';
    case 'timeout':
      return 'The node took too long to answer. Try again in a moment.';
    case 'http':
      return isServerError(error) ? 'The node had a problem. Try again in a moment.' : UNREADABLE;
    case 'bad-response':
      return UNREADABLE;
    case 'unknown':
      return 'Something went wrong in OME. Try again later.';
    default: {
      const unhandled: never = error.kind;
      return unhandled;
    }
  }
}
