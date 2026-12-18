export function withoutAbortSignalAny(): void {
  const any = Object.getOwnPropertyDescriptor(AbortSignal, 'any');
  beforeEach(() => {
    Reflect.deleteProperty(AbortSignal, 'any');
  });
  afterEach(() => {
    if (any) Object.defineProperty(AbortSignal, 'any', any);
  });
}
