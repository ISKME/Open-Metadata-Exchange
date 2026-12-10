import { withoutAbortSignalAny } from '@/shared/testing/withoutAbortSignalAny';
import { eitherSignal } from './eitherSignal';

describe('eitherSignal without AbortSignal.any', () => {
  withoutAbortSignalAny();

  test('aborts with the reason of the signal that aborts first', () => {
    const first = new AbortController();
    const second = new AbortController();
    const either = eitherSignal(first.signal, second.signal);
    expect(either.aborted).toBe(false);

    second.abort('second');
    first.abort('first');

    expect(either.aborted).toBe(true);
    expect(either.reason).toBe('second');
  });

  test('is aborted at once when a signal already is', () => {
    const second = new AbortController();
    second.abort('second');
    const either = eitherSignal(new AbortController().signal, second.signal);
    expect(either.aborted).toBe(true);
    expect(either.reason).toBe('second');
  });
});
