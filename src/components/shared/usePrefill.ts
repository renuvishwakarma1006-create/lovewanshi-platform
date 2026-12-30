import { useEffect } from 'react';

/**
 * Somebody who is logged in finds the known boxes filled. The account is read a moment after the page appears, so the
 * boxes are filled when it arrives; a box in which something is already written is left alone.
 */
export function usePrefill<T extends object>(known: Partial<Record<keyof T, string>>, put: (change: (cur: T) => T) => void) {
  const text = JSON.stringify(known);
  useEffect(() => {
    const k = Object.entries(JSON.parse(text) as Record<string, string>).filter(([, v]) => v);
    if (k.length) put((cur) => ({ ...cur, ...Object.fromEntries(k.filter(([f]) => !(cur as Record<string, unknown>)[f])) }));
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps
}
