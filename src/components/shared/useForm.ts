import { useState } from 'react';
import { isValidMobile } from '@/lib/format';

type Rules<T> = Partial<Record<keyof T, (v: string, all: T) => string | undefined>>;
export const required = (msg = 'This field is required') => (v: string) => (!String(v ?? '').trim() ? msg : undefined);
export const mobile = (msg = 'Enter a valid 10-digit mobile number') => (v: string) => (!isValidMobile(v || '') ? msg : undefined);
export const positive = (msg = 'Enter a valid amount') => (v: string) => (!(Number(v) > 0) ? msg : undefined);

/** Minimal form state + validation hook (no external dependency). */
export function useForm<T extends Record<string, string>>(initial: T, rules: Rules<T>) {
  const [values, setValues] = useState<T>(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof T, string>>>({});
  const set = (k: keyof T) => (e: { target: { value: string } }) => {
    const v = e.target.value;
    setValues((s) => ({ ...s, [k]: v }));
    if (errors[k]) setErrors((er) => ({ ...er, [k]: undefined }));
  };
  const validate = () => {
    const er: Partial<Record<keyof T, string>> = {};
    (Object.keys(rules) as (keyof T)[]).forEach((k) => {
      const m = rules[k]?.(values[k], values);
      if (m) er[k] = m;
    });
    setErrors(er);
    return Object.keys(er).length === 0;
  };
  const reset = () => { setValues(initial); setErrors({}); };
  return { values, setValues, errors, set, validate, reset };
}
