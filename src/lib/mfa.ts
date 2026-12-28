/**
 * Two-step login with an authenticator app (Supabase Auth, TOTP).
 * This file only decides what the website shows. The database insists on the code itself
 * once supabase/proposed/20261228000028_owner_two_step.sql is applied.
 */
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

export interface CodePhone { id: string; name: string; addedAt: string }

const verified = (u: User | null | undefined) => (u?.factors ?? []).filter((f) => f.factor_type === 'totp' && f.status === 'verified');

/** This account uses two-step login and the code has not been entered in this session yet. */
export async function secondStepMissing(user: User): Promise<boolean> {
  if (!verified(user).length) return false;
  const { data } = await supabase.auth.getSession();
  try {
    const part = data.session!.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return (JSON.parse(atob(part)) as { aal?: string }).aal !== 'aal2';
  } catch { return true; }
}

export async function listPhones(): Promise<CodePhone[]> {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;
  return verified(data.user).map((f) => ({ id: f.id, name: f.friendly_name || 'Phone', addedAt: f.created_at }));
}

const LAST_KEY = 'lw.auth.phone'; // which of the set-up phones was used last on this device (its id only)

/** Checks the code against the phones of this account. The one used last is tried first. */
export async function enterCode(code: string): Promise<void> {
  const { data } = await supabase.auth.getUser();
  let last: string | null = null;
  try { last = localStorage.getItem(LAST_KEY); } catch { /* storage blocked */ }
  const phones = verified(data.user).sort((a, b) => Number(b.id === last) - Number(a.id === last));
  let err: { message: string; code?: string } | null = { message: 'No phone is set up' };
  for (const f of phones) {
    const r = await supabase.auth.mfa.challengeAndVerify({ factorId: f.id, code });
    if (!r.error) { try { localStorage.setItem(LAST_KEY, f.id); } catch { /* storage blocked */ } return; }
    err = r.error;
    if (r.error.code !== 'mfa_verification_failed') break; // too many attempts, no connection …: another phone would not help
  }
  throw err;
}

/** Starts adding a phone: the picture to scan, and the same key as text. */
export async function startPhone(name: string): Promise<{ id: string; qr: string; secret: string }> {
  // set-ups that were never finished would block a second try
  const { data: u } = await supabase.auth.getUser();
  for (const f of (u.user?.factors ?? []).filter((x) => x.status !== 'verified')) await supabase.auth.mfa.unenroll({ factorId: f.id });
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: name, issuer: 'Lovewanshi' });
  if (error) throw error;
  return { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}
export async function finishPhone(id: string, code: string): Promise<void> {
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: id, code });
  if (error) throw error;
  try { localStorage.setItem(LAST_KEY, id); } catch { /* storage blocked */ }
}
export async function removePhone(id: string): Promise<void> {
  const { error } = await supabase.auth.mfa.unenroll({ factorId: id });
  if (error) throw error;
  await supabase.auth.refreshSession();
}

export function codeError(raw: unknown): string {
  const e = raw as { message?: string; code?: string };
  if (e?.code === 'mfa_verification_failed' || /invalid totp/i.test(e?.message ?? '')) return 'This code is not correct. Wait for the next code in the app and try again.';
  if (e?.code === 'over_request_rate_limit' || /rate limit|too many/i.test(e?.message ?? '')) return 'Too many attempts. Please wait a few minutes and try again.';
  if (e?.code === 'mfa_totp_enroll_not_enabled') return 'Two-step login is switched off in Supabase. Turn on “App Authenticator (TOTP)” under Authentication → Multi-Factor.';
  if (e?.code === 'mfa_factor_name_conflict') return 'A phone with this name is already set up. Choose another name.';
  if (e?.code === 'insufficient_aal') return 'Please log out, sign in again with the code, and then try once more.';
  if (/fetch|network/i.test(e?.message ?? '')) return 'No internet connection. Please check your network and try again.';
  return e?.message || 'Something went wrong. Please try again.';
}
