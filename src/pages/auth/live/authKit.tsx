/**
 * Building blocks for the live (Supabase) sign-in system:
 * identifier detection, phone formatting, friendly error messages,
 * "return to where I was" handling, and shared inputs (country code,
 * OTP boxes, password with strength meter, Google button).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { SUPABASE_KEY, SUPABASE_URL, supabase } from '@/lib/supabase';
import { cn } from '@/lib/format';

/* ------------------------------------------------------------------ */
/* Configuration                                                       */
/* ------------------------------------------------------------------ */
/** Seconds before "Resend code" is allowed (matches Supabase's default 60 s limit). */
export const RESEND_SECONDS = 60;
/**
 * How long a code stays valid, shown to the user. Keep this equal to
 * Supabase → Authentication → Providers → Email/Phone → "OTP expiry" (set it to 600).
 */
export const OTP_TTL_SECONDS = 600;
export const MIN_PASSWORD = 8;

export const COUNTRIES: { code: string; dial: string; name: string; flag: string; len: [number, number] }[] = [
  { code: 'IN', dial: '91', name: 'India', flag: '🇮🇳', len: [10, 10] },
  { code: 'AE', dial: '971', name: 'UAE', flag: '🇦🇪', len: [8, 9] },
  { code: 'SA', dial: '966', name: 'Saudi Arabia', flag: '🇸🇦', len: [9, 9] },
  { code: 'QA', dial: '974', name: 'Qatar', flag: '🇶🇦', len: [8, 8] },
  { code: 'KW', dial: '965', name: 'Kuwait', flag: '🇰🇼', len: [8, 8] },
  { code: 'OM', dial: '968', name: 'Oman', flag: '🇴🇲', len: [8, 8] },
  { code: 'NP', dial: '977', name: 'Nepal', flag: '🇳🇵', len: [9, 10] },
  { code: 'BD', dial: '880', name: 'Bangladesh', flag: '🇧🇩', len: [10, 10] },
  { code: 'LK', dial: '94', name: 'Sri Lanka', flag: '🇱🇰', len: [9, 9] },
  { code: 'SG', dial: '65', name: 'Singapore', flag: '🇸🇬', len: [8, 8] },
  { code: 'GB', dial: '44', name: 'United Kingdom', flag: '🇬🇧', len: [10, 10] },
  { code: 'US', dial: '1', name: 'USA / Canada', flag: '🇺🇸', len: [10, 10] },
  { code: 'AU', dial: '61', name: 'Australia', flag: '🇦🇺', len: [9, 9] },
];

/* ------------------------------------------------------------------ */
/* Which sign-in methods are switched on in Supabase                   */
/* ------------------------------------------------------------------ */
export interface AuthSettings { google: boolean; phone: boolean; email: boolean; signupDisabled: boolean }
let settingsPromise: Promise<AuthSettings | null> | null = null;
/** Reads the project's public auth settings once (GET /auth/v1/settings). */
export function loadAuthSettings() {
  settingsPromise ??= fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => (j ? { google: !!j.external?.google, phone: !!j.external?.phone, email: j.external?.email !== false, signupDisabled: !!j.disable_signup } : null))
    .catch(() => null);
  return settingsPromise;
}
export function useAuthSettings() {
  const [s, setS] = useState<AuthSettings | null>(null);
  useEffect(() => { void loadAuthSettings().then(setS); }, []);
  return s;
}

/* ------------------------------------------------------------------ */
/* Identifier helpers                                                  */
/* ------------------------------------------------------------------ */
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export type IdKind = 'email' | 'phone' | 'unknown';

/** Decide whether the visitor is typing an email address or a mobile number. */
export function detectIdentifier(raw: string): IdKind {
  const v = raw.trim();
  if (!v) return 'unknown';
  if (v.includes('@') || /[a-z]/i.test(v)) return 'email';
  if (/^\+?[\d\s()-]{3,}$/.test(v)) return 'phone';
  return 'unknown';
}

export const digitsOnly = (v: string) => v.replace(/\D/g, '');

export function validPhone(dial: string, digits: string) {
  const c = COUNTRIES.find((x) => x.dial === dial);
  if (dial === '91') return /^[6-9]\d{9}$/.test(digits);
  const [min, max] = c?.len ?? [6, 14];
  return digits.length >= min && digits.length <= max;
}

/** "+91 98765 43210" style for display. */
export function prettyPhone(dial: string, digits: string) {
  if (dial === '91' && digits.length === 10) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  return `+${dial} ${digits}`;
}

/** E.164 without spaces, as Supabase expects: "+919876543210". */
export const e164 = (dial: string, digits: string) => `+${dial}${digits}`;

/** Split a typed number like "+971 50 123 4567" into dial code + national digits. */
export function splitTypedPhone(raw: string, fallbackDial: string): { dial: string; digits: string } {
  const d = digitsOnly(raw);
  if (raw.trim().startsWith('+')) {
    const match = [...COUNTRIES].sort((a, b) => b.dial.length - a.dial.length).find((c) => d.startsWith(c.dial));
    if (match) return { dial: match.dial, digits: d.slice(match.dial.length) };
  }
  if (fallbackDial === '91' && d.length === 12 && d.startsWith('91')) return { dial: '91', digits: d.slice(2) };
  if (fallbackDial === '91' && d.length === 11 && d.startsWith('0')) return { dial: '91', digits: d.slice(1) };
  return { dial: fallbackDial, digits: d };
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
  if (/Phone not confirmed/i.test(msg)) return 'Please verify your mobile number with the code we sent.';
  if (/User already registered|already been registered|email_exists|phone_exists/i.test(msg)) return 'An account already exists with these details. Please log in instead.';
  if (/Signups not allowed for otp|otp_disabled|user not found/i.test(msg)) return 'No account was found with these details. Please create an account first.';
  if (/Signups not allowed|signup_disabled/i.test(msg)) return 'New registrations are paused right now. Please contact us.';
  if (/sms|phone provider|Unsupported phone provider|phone_provider_disabled|Error sending (confirmation|sms)/i.test(msg)) return 'Mobile OTP is not available yet. Please continue with your email for now.';
  if (/Email address not authorized|not authorized/i.test(msg)) return 'We could not send an email to this address yet. Please use your mobile number, or try again later.';
  if (/Error sending (magic link|recovery|email)|email_provider_disabled/i.test(msg)) return 'We could not send the email right now. Please try again in a few minutes.';
  if (/provider is not enabled|Unsupported provider|validation_failed.*provider/i.test(msg)) return 'Google sign-in is not available yet. Please use your mobile number or email.';
  if (/Manual linking is disabled|manual_linking_disabled/i.test(msg)) return 'Connecting a Google account is not switched on yet.';
  if (/identity_already_exists|Identity is already linked/i.test(msg)) return 'That Google account is already connected to another Lovewanshi account.';
  if (/single_identity_not_deletable/i.test(msg)) return 'You need at least one way to sign in, so this one can’t be removed.';
  if (/weak_password|Password is known to be weak|pwned/i.test(msg)) return 'This password is too easy to guess. Please choose a stronger one.';
  if (/Password should be at least (\d+)/i.test(msg)) return `Your password must be at least ${msg.match(/at least (\d+)/i)?.[1]} characters long.`;
  if (/same_password|should be different/i.test(msg)) return 'Your new password must be different from the current one.';
  if (/reauthentication/i.test(msg)) return 'For your security, please confirm it’s you with the code we just sent.';
  if (/rate limit|too many/i.test(msg)) return 'Too many attempts. Please wait a minute and try again.';
  if (/Unable to validate email address|invalid format|email_address_invalid/i.test(msg)) return 'Please enter a valid email address.';
  if (/Invalid phone|phone number.*invalid/i.test(msg)) return 'Please enter a valid mobile number.';
  return msg || 'Something went wrong. Please try again.';
}

/* ------------------------------------------------------------------ */
/* Where to go after signing in                                        */
/* ------------------------------------------------------------------ */
const NEXT_KEY = 'lw.auth.next';
/** Only internal paths are accepted, so a crafted link can't send people elsewhere. */
export const safePath = (p?: string | null) => (p && p.startsWith('/') && !p.startsWith('//') && !p.startsWith('/login') && !p.startsWith('/signup') && !p.startsWith('/auth') ? p : null);
export function rememberNext(p?: string | null) { const s = safePath(p); try { if (s) sessionStorage.setItem(NEXT_KEY, s); } catch { /* ignore */ } }
export function takeNext(): string | null { try { const v = sessionStorage.getItem(NEXT_KEY); sessionStorage.removeItem(NEXT_KEY); return safePath(v); } catch { return null; } }
export function peekNext(): string | null { try { return safePath(sessionStorage.getItem(NEXT_KEY)); } catch { return null; } }

/** Pick the page to open for this role, honouring the page the visitor originally asked for. */
export function landingFor(role: string, requested?: string | null) {
  const home = `/app/${role}`;
  const r = safePath(requested);
  if (!r) return home;
  if (r.startsWith('/app/')) return r.startsWith(home) ? r : home;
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
export function CountrySelect({ value, onChange, className }: { value: string; onChange: (dial: string) => void; className?: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label="Country code" data-no-translate
      className={cn('h-11 shrink-0 rounded-xl border border-line bg-white pl-2.5 pr-1 text-[14px] text-ink focus:border-gold-500 focus:outline-none focus:ring-4 focus:ring-gold-100', className)}>
      {COUNTRIES.map((c) => <option key={c.code} value={c.dial}>{c.flag} +{c.dial}</option>)}
    </select>
  );
}

/** Six separate boxes; typing, backspace, arrows and pasting a full code all work. */
export function OtpInput({ value, onChange, disabled, invalid, autoFocus = true }: { value: string; onChange: (v: string) => void; disabled?: boolean; invalid?: boolean; autoFocus?: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const chars = useMemo(() => Array.from({ length: 6 }, (_, i) => value[i] ?? ''), [value]);
  useEffect(() => { if (autoFocus) refs.current[0]?.focus(); }, [autoFocus]);
  const setAt = (i: number, d: string) => {
    const next = (value.slice(0, i) + d + value.slice(i + 1)).replace(/\D/g, '').slice(0, 6);
    onChange(next);
  };
  return (
    <div className="flex justify-between gap-2" role="group" aria-label="6-digit code">
      {chars.map((c, i) => (
        <input key={i} ref={(el) => { refs.current[i] = el; }} value={c} disabled={disabled} inputMode="numeric" autoComplete={i === 0 ? 'one-time-code' : 'off'} maxLength={6}
          aria-label={`Digit ${i + 1}`} data-no-translate
          className={cn('h-14 w-full min-w-0 rounded-xl border bg-white text-center text-[24px] text-ink transition focus:border-gold-500 focus:outline-none focus:ring-4 focus:ring-gold-100', invalid ? 'border-red-400' : 'border-line', c && 'border-navy-600')}
          onChange={(e) => {
            const d = e.target.value.replace(/\D/g, '');
            if (d.length > 1) { onChange((value.slice(0, i) + d).slice(0, 6)); refs.current[Math.min(5, i + d.length)]?.focus(); return; }
            setAt(i, d);
            if (d && i < 5) refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !c && i > 0) { refs.current[i - 1]?.focus(); setAt(i - 1, ''); e.preventDefault(); }
            if (e.key === 'ArrowLeft' && i > 0) refs.current[i - 1]?.focus();
            if (e.key === 'ArrowRight' && i < 5) refs.current[i + 1]?.focus();
          }}
          onPaste={(e) => { const d = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6); if (d) { e.preventDefault(); onChange(d); refs.current[Math.min(5, d.length - 1)]?.focus(); } }}
          onFocus={(e) => e.target.select()} />
      ))}
    </div>
  );
}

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
          <span className="w-16 text-right text-[11.5px] text-ink-soft">{st.label}</span>
        </div>
      )}
    </div>
  );
}

export function GoogleIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/** "Continue with Google" — returns to /auth/callback, which then opens the page the visitor wanted. */
export function GoogleButton({ next, label = 'Continue with Google' }: { next?: string | null; label?: string }) {
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setErr('');
    const st = await loadAuthSettings();
    if (st && !st.google) { setErr(friendlyAuthError('provider is not enabled')); return; }
    setBusy(true);
    rememberNext(next);
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: callbackUrl(), queryParams: { prompt: 'select_account' } } });
    if (error) { setBusy(false); setErr(friendlyAuthError(error)); }
  };
  return (
    <div>
      <button type="button" onClick={go} disabled={busy} className="btn btn-lg w-full border-[1.5px] border-line bg-white text-ink shadow-card hover:bg-brand-ivory disabled:opacity-60">
        <GoogleIcon />{label}
      </button>
      {err && <p role="alert" className="mt-2 text-center text-[13px] text-red-600">{err}</p>}
    </div>
  );
}

export function OrDivider() {
  return <div className="my-6 flex items-center gap-3 text-[11px] uppercase tracking-[.2em] text-ink-faint"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>;
}

export function FormError({ text, action }: { text?: string; action?: React.ReactNode }) {
  if (!text) return null;
  return <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13.5px] text-red-700">{text}{action && <div className="mt-1.5">{action}</div>}</div>;
}
export function FormNote({ children }: { children: React.ReactNode }) {
  return <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[13.5px] text-emerald-800">{children}</div>;
}
