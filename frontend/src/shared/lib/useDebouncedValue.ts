import { useEffect, useState } from 'react';

// Primitives only: an object rebuilt on every render would restart the timer for good
export function useDebouncedValue<T extends string | number | boolean | null | undefined>(
  value: T,
  delayMs: number,
): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}
