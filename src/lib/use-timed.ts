import { useEffect, useState } from 'react';

/**
 * A value that clears itself `ms` after each set (revealed numbers, short notices).
 * Unmounting (leaving the screen or locking) drops it too.
 */
export function useTimed<T>(ms: number) {
  const [value, setValue] = useState<{ v: T } | null>(null);
  useEffect(() => {
    if (!value) return;
    const t = setTimeout(() => {
      setValue(null);
    }, ms);
    return () => {
      clearTimeout(t);
    };
  }, [value, ms]);
  return [
    value?.v ?? null,
    (v: T | null) => {
      setValue(v === null ? null : { v });
    },
  ] as const;
}
