import { SUPABASE_KEY, SUPABASE_URL, supabase } from '@/lib/supabase';

/** Owner only: staff accounts are managed by the Edge Function `staff-admin`, which checks the caller on the server. */
export async function staffAdmin<T = { ok: boolean }>(route: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Please sign in again.');
  const r = await fetch(`${SUPABASE_URL}/functions/v1/staff-admin/${route}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` }, body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j as { error?: string }).error ?? 'Something went wrong. Please try again.');
  return j as T;
}

export interface SecurityStaff {
  code: string; name: string | null; role: 'owner' | 'manager' | 'employee'; active: boolean; two_step: boolean;
  last_login: string | null; wrong_day: number; wrong_month: number; paused: boolean;
}
export interface SignInTry { at: string; code: string; kind: 'login' | 'forgot'; ok: boolean; known_place: boolean }
/** Sign-ins of the staff for the owner; null while the database does not have this list yet. */
export async function securityOverview(): Promise<{ staff: SecurityStaff[]; recent: SignInTry[] } | null> {
  const { data, error } = await supabase.rpc('security_overview');
  if (error?.code === 'PGRST202') return null;
  if (error) throw error;
  return data as { staff: SecurityStaff[]; recent: SignInTry[] };
}
