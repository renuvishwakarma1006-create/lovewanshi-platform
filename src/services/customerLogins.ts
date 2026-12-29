/**
 * Owner only: customer logins that look like somebody the office already knows, and what was decided about them.
 * The database checks everything again; nothing is joined without the owner's decision.
 */
import { supabase } from '@/lib/supabase';
import { publicError } from '@/lib/errors';

export interface CustomerCard {
  id: string; name: string; phone: string; email: string | null; father_name: string | null; location: string; address: string | null;
  since: string; source: string; status: string; employee: string | null; requests: number; sales: number; notes: number; last_contact: string | null;
}
export interface LoginMatch {
  login: { id: string; name: string | null; email: string | null; phone: string | null; since: string; email_confirmed: boolean; phone_confirmed: boolean };
  /** the record the login made for itself by sending a request; null when it has none yet */
  own: CustomerCard | null;
  office: CustomerCard;
  same_phone: boolean; same_email: boolean;
}
export interface LoginDecision {
  id: string; decision: 'joined' | 'different'; how: string | null; at: string; by: string | null; two_records: boolean;
  login: { name: string | null; email: string | null; phone: string | null }; record: { id: string; name: string; phone: string };
}
export interface CustomerLogins { waiting: LoginMatch[]; decided: LoginDecision[] }

/** null while the database does not have this feature yet: then the page is not in the menu. */
export async function fetchCustomerLogins(): Promise<CustomerLogins | null> {
  const { data, error } = await supabase.rpc('customer_login_list');
  if (error?.code === 'PGRST202' || error?.code === '42883') return null;
  if (error) throw new Error(publicError(error));
  return data as CustomerLogins;
}
async function call(fn: string, args: Record<string, unknown>): Promise<void> {
  const { error } = await supabase.rpc(fn, args);
  if (error) throw new Error(publicError(error));
}
export const joinLogin = (loginId: string, customerId: string, how: string) => call('join_customer_login', { p_profile: loginId, p_customer: customerId, p_how_checked: how });
export const markDifferent = (loginId: string, customerId: string) => call('mark_customer_login_different', { p_profile: loginId, p_customer: customerId });
export const undoDecision = (id: string) => call('undo_customer_login', { p_id: id });
