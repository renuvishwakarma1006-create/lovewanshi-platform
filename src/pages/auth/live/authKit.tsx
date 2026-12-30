/**
 * Building blocks for the live (Supabase) sign-in system: friendly error
 * messages, "return to where I was" handling, and shared inputs
 * (password with show/hide and strength meter, form messages).
 */
import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/format';
import { likelyEmail } from '@/lib/email-typo';

/* ------------------------------------------------------------------ */
/* Configuration                                                       */
/* ------------------------------------------------------------------ */
/** Seconds before "Resend email" is allowed (matches Supabase's default 60 s limit). */
export const RESEND_SECONDS = 60;
export const MIN_PASSWORD = 8;

/* ------------------------------------------------------------------ */
/* Identifier helpers                                                  */
/* ------------------------------------------------------------------ */
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** "+91 98765 43210" style for display. */
export function prettyPhone(dial: string, digits: string) {
  if (dial === '91' && digits.length === 10) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  return `+${dial} ${digits}`;
}

/* ------------------------------------------------------------------ */
/* Errors                                                              */
/* ------------------------------------------------------------------ */
export function friendlyAuthError(raw: unknown): string {
  const msg = typeof raw === 'string' ? raw : (raw as { message?: string })?.message ?? '';
  const wait = msg.match(/after (\d+) seconds?/i);
  if (wait) return `For your security, please wait ${wait[1]} seconds before trying again.`;
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return 'No internet connection. Please check your network and try again.';
  if (/Token has expired|otp_expired|invalid.*(otp|token)|Invalid OTP/i.test(msg)) return 'This code is incorrect or has expired. Check it, or request a new code.';
  if (/Invalid login credentials/i.test(msg)) return 'The email or password is incorrect.';
  if (/Email not confirmed/i.test(msg)) return 'Please verify your email first — open the link we sent you, or request a new one below.';
  if (/User already registered|already been registered|email_exists|phone_exists/i.test(msg)) return 'An account already exists with these details. Please log in instead.';
  if (/Signups not allowed for otp|otp_disabled|user not found/i.test(msg)) return 'No account was found with these details. Please create an account first.';
  if (/Signups not allowed|signup_disabled/i.test(msg)) return 'New registrations are paused right now. Please contact us.';
  if (/Email address not authorized|not authorized/i.test(msg)) return 'We could not send an email to this address yet. Please try again later.';
  if (/Error sending (magic link|recovery|email)|email_provider_disabled/i.test(msg)) return 'We could not send the email right now. Please try again in a few minutes.';
  if (/weak_password|Password is known to be weak|pwned/i.test(msg)) return 'This password is too easy to guess. Please choose a stronger one.';
  if (/Password should be at least (\d+)/i.test(msg)) return `Your password must be at least ${msg.match(/at least (\d+)/i)?.[1]} characters long.`;
  if (/same_password|should be different/i.test(msg)) return 'Your new password must be different from the current one.';
  if (/reauthentication/i.test(msg)) return 'For your security, please confirm it’s you with the code we just sent.';
  if (/rate limit|too many/i.test(msg)) return 'Too many attempts. Please wait a minute and try again.';
  if (/Unable to validate email address|invalid format|email_address_invalid/i.test(msg)) return 'Please enter a valid email address.';
  return msg || 'Something went wrong. Please try again.';
}

/* ------------------------------------------------------------------ */
/* Where to go after signing in                                        */
/* ------------------------------------------------------------------ */
const NEXT_KEY = 'lw.auth.next';
/**
 * Only pages of this website are accepted, so a crafted link can't send people elsewhere. The browser itself reads the
 * address, because a backslash or a hidden tab in it can also lead to another website.
 */
export function safePath(p?: string | null): string | null {
  if (!p?.startsWith('/')) return null;
  try {
    const u = new URL(p, window.location.origin);
    if (u.origin !== window.location.origin || u.pathname.startsWith('//') || /^\/(login|staff-login|signup|auth)/.test(u.pathname)) return null;
    return u.pathname + u.search + u.hash;
  } catch { return null; }
}
export function rememberNext(p?: string | null) { const s = safePath(p); try { if (s) sessionStorage.setItem(NEXT_KEY, s); } catch { /* ignore */ } }
export function takeNext(): string | null { try { const v = sessionStorage.getItem(NEXT_KEY); sessionStorage.removeItem(NEXT_KEY); return safePath(v); } catch { return null; } }
export function peekNext(): string | null { try { return safePath(sessionStorage.getItem(NEXT_KEY)); } catch { return null; } }

/**
 * The page that opens after signing in. Staff and finance partners start in their dashboard; a customer starts on the home
 * page of the website (the account is in the menu at the top). A certain page that was asked for before the login is
 * opened instead, for example one enquiry from an email; the first page of the customer account does not count as one.
 */
export function landingFor(role: string, requested?: string | null) {
  const own = `/app/${role}`, home = role === 'customer' ? '/' : own;
  const r = safePath(requested);
  if (!r || (role === 'customer' && /^\/app\/customer\/?([?#]|$)/.test(r))) return home;
  if (r.startsWith('/app/')) return r.startsWith(own) ? r : home;
  return r;
}

export const callbackUrl = () => `${window.location.origin}/auth/callback`;

/** First sign-in of a brand-new account (used for the welcome message). */
export function isNewAccount(createdAt?: string) {
  return !!createdAt && Date.now() - new Date(createdAt).getTime() < 10 * 60 * 1000;
}
export function welcomeOnce(userId: string) {
  const k = `lw.welcomed.${userId}`;
  try { if (localStorage.getItem(k)) return false; localStorage.setItem(k, '1'); } catch { /* ignore */ }
  return true;
}

/* ------------------------------------------------------------------ */
/* Countdown                                                           */
/* ------------------------------------------------------------------ */
export function useCountdown(seconds: number, key: unknown) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    setLeft(seconds);
    const end = Date.now() + seconds * 1000;
    const id = window.setInterval(() => {
      const l = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(l);
      if (l === 0) window.clearInterval(id);
    }, 500);
    return () => window.clearInterval(id);
  }, [seconds, key]);
  return left;
}
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/* ------------------------------------------------------------------ */
/* Inputs                                                              */
/* ------------------------------------------------------------------ */
export function passwordStrength(p: string): { score: 0 | 1 | 2 | 3 | 4; label: string } {
  let s = 0;
  if (p.length >= MIN_PASSWORD) s++;
  if (p.length >= 12) s++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
  if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) s++;
  if (p.length < MIN_PASSWORD) s = Math.min(s, 1);
  const labels = ['Too short', 'Weak', 'Fair', 'Good', 'Strong'];
  return { score: s as 0 | 1 | 2 | 3 | 4, label: labels[s] };
}

export function PasswordInput({ value, onChange, autoComplete = 'current-password', invalid, showMeter, placeholder, id }: {
  value: string; onChange: (v: string) => void; autoComplete?: string; invalid?: boolean; showMeter?: boolean; placeholder?: string; id?: string;
}) {
  const [show, setShow] = useState(false);
  const st = passwordStrength(value);
  const colors = ['bg-red-400', 'bg-red-400', 'bg-amber-400', 'bg-emerald-500', 'bg-emerald-600'];
  return (
    <div>
      <div className="relative">
        <input id={id} type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} placeholder={placeholder}
          className={cn('input pr-11', invalid && 'input-error')} aria-invalid={invalid || undefined} />
        <button type="button" onClick={() => setShow((s) => !s)} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-ink-faint hover:text-ink" aria-label={show ? 'Hide password' : 'Show password'}>
          {show ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </div>
      {showMeter && value && (
        <div className="mt-2 flex items-center gap-2" aria-live="polite">
          <div className="flex flex-1 gap-1">{[1, 2, 3, 4].map((i) => <span key={i} className={cn('h-1.5 flex-1 rounded-full', i <= st.score ? colors[st.score] : 'bg-line')} />)}</div>
          <span className="w-16 text-right text-xs text-ink-soft">{st.label}</span>
        </div>
      )}
    </div>
  );
}

export function FormError({ text, action }: { text?: string; action?: React.ReactNode }) {
  if (!text) return null;
  return <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{text}{action && <div className="mt-1.5">{action}</div>}</div>;
}
/**
 * Asks once when an address looks mistyped (name@gamil.com): `stop` says whether to wait for the answer, `question` is the
 * box with the two answers, and `go` continues with the address the person chose.
 */
export function useEmailQuestion() {
  const [better, setBetter] = useState('');
  const right = useRef('');
  const stop = (typed: string) => { const b = right.current === typed ? null : likelyEmail(typed); setBetter(b ?? ''); return !!b; };
  // the button that was pressed can be far below the email box on a phone
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (better) box.current?.scrollIntoView({ block: 'center' }); }, [better]);
  const question = (typed: string, go: (address: string) => void) => (better ? (
    <div ref={box} role="alert" className="rounded-xl border border-gold-300 bg-gold-50 px-3.5 py-3 text-sm text-ink">
      <p>Please check your email address. Did you mean this one?</p>
      <p className="mt-1 break-all text-base font-semibold" data-no-translate>{better}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn btn-md btn-navy" onClick={() => { const b = better; setBetter(''); go(b); }}>Yes, use this one</button>
        <button type="button" className="btn btn-md btn-outline" onClick={() => { right.current = typed; setBetter(''); go(typed); }}>No, what I typed is right</button>
      </div>
    </div>
  ) : null);
  return { stop, question, clear: () => setBetter('') };
}
export function FormNote({ children }: { children: React.ReactNode }) {
  return <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">{children}</div>;
}
