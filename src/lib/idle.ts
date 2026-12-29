/**
 * Dashboards close by themselves when nobody uses them: after 1 hour on a computer, which others may share, and after
 * 12 hours on a phone. Customers stay signed in. The time of the last use is kept per login, for all tabs together.
 */
const KEY = 'lw.auth.seen';
export const idleMinutes = () => (window.matchMedia('(pointer: coarse)').matches ? 12 * 60 : 60);

/** The login a token belongs to, so that the last use of an earlier login never closes a new one. */
function loginOf(token: string): string {
  try { return (JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { session_id?: string }).session_id ?? ''; } catch { return ''; }
}
export function markUsed(token: string) {
  try { localStorage.setItem(KEY, `${loginOf(token)} ${Date.now()}`); } catch { /* storage blocked */ }
}
/** Minutes since this login was last used; 0 when nothing is known about it. */
export function unusedMinutes(token: string): number {
  try {
    const [login, at] = (localStorage.getItem(KEY) ?? '').split(' ');
    return login && login === loginOf(token) ? Math.max(0, (Date.now() - Number(at)) / 60_000) || 0 : 0;
  } catch { return 0; }
}
export const tooLongUnused = (token: string) => unusedMinutes(token) >= idleMinutes();
