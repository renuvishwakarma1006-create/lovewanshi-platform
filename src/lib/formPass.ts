/**
 * Bot check for the public forms (Cloudflare Turnstile). Set-up: docs/SECURITY_FIX_IMPLEMENTATION_PLAN.md.
 *
 * OFF until VITE_TURNSTILE_SITE_KEY is set: then no script is loaded and nothing is added to a request.
 * When on, a form asks Cloudflare for a check while it is being sent, the form-pass Edge Function verifies it with the
 * secret key, and the database accepts the returned one-time pass. Most visitors see nothing; a suspicious one gets a
 * checkbox. If the check cannot run, the request is sent without a pass and the database decides.
 */
import { SUPABASE_KEY, SUPABASE_URL } from './supabase';

const SITE_KEY: string = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() ?? '';
export const botCheckEnabled = /^[0-9]x[A-Za-z0-9_-]{16,60}$/.test(SITE_KEY);

export type GuardedForm = 'vehicle_enquiry' | 'finance_enquiry' | 'service_booking' | 'spare_part' | 'gold_loan' | 'review' | 'service_feedback';
interface Turnstile {
  render(el: HTMLElement, o: Record<string, unknown>): string;
  execute(id: string): void;
  remove(id: string): void;
}
const getTurnstile = () => (window as unknown as { turnstile?: Turnstile }).turnstile;

let script: Promise<void> | null = null;
const loadScript = () => (script ??= new Promise<void>((resolve, reject) => {
  const s = document.createElement('script');
  s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  s.async = true;
  s.onload = () => resolve();
  s.onerror = () => { script = null; s.remove(); reject(new Error('bot check not available')); };
  document.head.appendChild(s);
}));

function check(form: GuardedForm): Promise<string> {
  return new Promise((resolve, reject) => {
    const t = getTurnstile();
    if (!t) { reject(new Error('bot check not available')); return; }
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;left:50%;bottom:88px;transform:translateX(-50%);z-index:80';
    document.body.appendChild(box);
    let id = '';
    const timer = window.setTimeout(() => done(() => reject(new Error('bot check timed out'))), 60_000);
    const done = (f: () => void) => { window.clearTimeout(timer); try { if (id) t.remove(id); } catch { /* already gone */ } box.remove(); f(); };
    id = t.render(box, {
      sitekey: SITE_KEY, action: form, execution: 'execute', appearance: 'interaction-only',
      callback: (token: string) => done(() => resolve(token)),
      'error-callback': () => { done(() => reject(new Error('bot check failed'))); return true; },
      'unsupported-callback': () => done(() => reject(new Error('bot check not supported'))),
    });
    t.execute(id);
  });
}

async function getPass(form: GuardedForm): Promise<string> {
  try {
    await loadScript();
    const token = await check(form);
    const r = await fetch(`${SUPABASE_URL}/functions/v1/form-pass`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY }, body: JSON.stringify({ form, token }),
    });
    const pass = r.ok ? ((await r.json()) as { pass?: string }).pass : '';
    return pass && /^[0-9a-f]{48}$/.test(pass) ? pass : '';
  } catch { return ''; }
}

/** Sends a form request with a pass when the bot check is on; otherwise sends it unchanged. */
export async function guarded<T>(form: GuardedForm, request: PromiseLike<T> & { setHeader(name: string, value: string): PromiseLike<T> }): Promise<T> {
  if (!botCheckEnabled) return request;
  const pass = await getPass(form);
  return pass ? request.setHeader('x-form-pass', pass) : request;
}
