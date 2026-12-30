/**
 * Live sign-in, registration and recovery, backed by Supabase Auth.
 *
 *   Customers → email and password (email verification, password reset by email)
 *   Staff     → Staff ID and password (/staff-login). The staff-auth Edge Function
 *               resolves the Staff ID on the server and Supabase Auth checks the password.
 *
 * The database trigger gives every new account the customer role; staff roles are
 * set only by the owner's staff-admin function. Roles are always read from the
 * database, never from anything the browser sends.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useI18n } from '@/i18n/I18nProvider';
import { ArrowLeft, BadgeCheck, Camera, CheckCircle2, KeyRound, Loader2, Mail, MailCheck, ShieldCheck, UserRound } from 'lucide-react';
import { AuthLayout } from '../AuthLayout';
import { Button, Field, Input } from '@/components/ui';
import { useStore } from '@/store/AppStore';
import { trackSignUp } from '@/lib/track';
import { yearProblem } from '@/lib/date';
import { SUPABASE_KEY, SUPABASE_URL, supabase, initialAuthUrl, rememberSession, setRememberSession } from '@/lib/supabase';
import {
  EMAIL_RE, FormError, FormNote, MIN_PASSWORD, PasswordInput, RESEND_SECONDS,
  callbackUrl, friendlyAuthError, isNewAccount, landingFor, mmss, passwordStrength, peekNext,
  rememberNext, safePath, takeNext, useCountdown, useEmailQuestion, welcomeOnce,
} from './authKit';
import { CodeStep } from './CodeStep';

/* ================================================================== */
/* Shared pieces                                                       */
/* ================================================================== */

const Spin = () => <Loader2 size={16} className="animate-spin" />;

function Heading({ icon, title, sub }: { icon?: React.ReactNode; title: string; sub?: React.ReactNode }) {
  return (
    <div>
      {icon && <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gold-50 text-gold-700 ring-1 ring-gold-200">{icon}</span>}
      <h1 className="text-4xl leading-[1.05] text-ink sm:text-4xl">{title}</h1>
      {sub && <p className="mt-2 text-sm text-ink-soft">{sub}</p>}
    </div>
  );
}

/** The page the visitor was trying to reach before being asked to sign in. */
function useRequestedPath() {
  const loc = useLocation();
  const [params] = useSearchParams();
  return useMemo(() => safePath((loc.state as { from?: string } | null)?.from) ?? safePath(params.get('next')) ?? peekNext(), [loc.state, params]);
}

/** Avatar upload to the public `avatars` bucket (folder = the user's id). */
export async function uploadAvatar(file: File): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Please choose a JPG, PNG or WebP image.');
  if (file.size > 2 * 1024 * 1024) throw new Error('Please choose an image smaller than 2 MB.');
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error('Please sign in first.');
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `${u.user.id}/avatar-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from('avatars').upload(path, file, { upsert: true, contentType: file.type, cacheControl: '3600' });
  if (error) throw error;
  const url = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
  const { error: e2 } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', u.user.id);
  if (e2) throw e2;
  return url;
}

/**
 * Once the store has a session: new customers without a name finish their
 * profile first; everyone else goes to the page they asked for, or to their start page (see landingFor).
 */
function useAfterSignIn(requested: string | null) {
  const { state, toast } = useStore();
  const nav = useNavigate();
  const done = useRef(false);
  const id = state.session?.authUserId;
  useEffect(() => {
    if (!state.session || done.current) return;
    done.current = true;
    const s = state.session;
    void (async () => {
      const u = (await supabase.auth.getSession()).data.session?.user; // the store has just asked the server, so not again
      const kept = takeNext(); // always emptied, so an old request is not opened again at the next login
      const target = landingFor(s.role, requested ?? kept);
      const needsName = s.role === 'customer' && (!s.name || s.name === 'New Customer' || s.name === s.email || /^\+?\d[\d\s]+$/.test(s.name));
      if (needsName) { rememberNext(target); nav('/welcome', { replace: true }); return; }
      if (u && isNewAccount(u.created_at) && welcomeOnce(u.id)) toast(`Welcome to Lovewanshi Enterprises, ${s.name.split(' ')[0]}!`);
      else if (target === '/') toast(`Welcome back, ${s.name.split(' ')[0]}! Your account is at the top of the page.`);
      nav(target, { replace: true });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
}

function RememberMe() {
  const [on, setOn] = useState(rememberSession());
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-soft">
      <input type="checkbox" checked={on} onChange={(e) => { setOn(e.target.checked); setRememberSession(e.target.checked); }} className="h-4 w-4 rounded border-line accent-[#073B32]" />
      Keep me signed in
    </label>
  );
}

/* ================================================================== */
/* CUSTOMER LOGIN — email and password                                 */
/* ================================================================== */
export function LiveLogin() {
  const { toast, state } = useStore();
  const requested = useRequestedPath();
  useAfterSignIn(requested);
  const [params] = useSearchParams();
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [errAction, setErrAction] = useState<React.ReactNode>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (requested) rememberNext(requested); }, [requested]);
  const mail = useEmailQuestion();
  const sending = useRef(false);
  const clear = () => { setErr(''); setErrAction(null); mail.clear(); };

  const submit = async (typed = email) => {
    clear();
    const addr = typed.trim().toLowerCase();
    if (!EMAIL_RE.test(addr)) return setErr('Please enter a valid email address, e.g. name@gmail.com');
    if (!password) return setErr('Please enter your password.');
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: addr, password });
    setBusy(false);
    if (!error) return;
    if (/Email not confirmed/i.test(error.message)) {
      setErr('Please verify your email first — open the link we sent when you registered.');
      setErrAction(<button type="button" className="font-semibold underline" onClick={async () => {
        if (sending.current) return; // one press, one email
        sending.current = true;
        const { error: e2 } = await supabase.auth.resend({ type: 'signup', email: addr, options: { emailRedirectTo: callbackUrl() } });
        sending.current = false;
        if (e2) setErr(friendlyAuthError(e2)); else { clear(); toast(`A new verification link has been sent to ${addr}`); }
      }}>Resend verification email</button>);
      return;
    }
    const wrong = /Invalid login credentials/i.test(error.message);
    setErr(wrong ? 'Email or password is incorrect.' : friendlyAuthError(error));
    if (wrong) mail.stop(addr); // perhaps only the address is mistyped
  };

  if (state.codeNeeded) return <CodeStep />;
  return (
    <AuthLayout>
      <Heading title="Welcome back" sub="Log in to track your enquiries, finance applications and service bookings." />
      <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="mt-7 space-y-4" noValidate>
        <Field label="Email address"><Input type="email" value={email} onChange={(e) => { setEmail(e.target.value); clear(); }} autoFocus autoComplete="username" placeholder="name@gmail.com" leading={<Mail size={16} />} invalid={!!err} /></Field>
        <Field label="Password"><PasswordInput value={password} onChange={(v) => { setPassword(v); clear(); }} invalid={!!err} /></Field>
        <div className="flex items-center justify-between gap-3">
          <RememberMe />
          <Link to={`/recover${email.trim() ? `?email=${encodeURIComponent(email.trim())}` : ''}`} className="text-sm font-medium text-navy-700 hover:underline">Forgot password?</Link>
        </div>
        <FormError text={err} action={errAction} />
        {mail.question(email.trim().toLowerCase(), (a) => { setEmail(a); void submit(a); })}
        <Button type="submit" size="lg" className="w-full" disabled={busy} icon={busy ? <Spin /> : undefined}>Log in</Button>
      </form>
      <p className="mt-7 text-center text-sm text-ink-soft">New to Lovewanshi? <Link to={`/signup${requested ? `?next=${encodeURIComponent(requested)}` : ''}`} className="font-semibold text-navy-900 hover:underline">Create an account</Link></p>
      <p className="mt-3 text-center text-sm text-ink-faint">Lovewanshi staff? <Link to="/staff-login" className="font-medium text-navy-700 hover:underline">Staff login</Link></p>
    </AuthLayout>
  );
}

/* ================================================================== */
/* STAFF LOGIN — Staff ID and password                                 */
/* ================================================================== */
const STAFF_ID_RE = /^(OWN|MGR|EMP)-\d{3}$/;

export function StaffLogin() {
  const { state } = useStore();
  const requested = useRequestedPath();
  useAfterSignIn(requested);
  const [staffId, setStaffId] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const code = staffId.trim().toUpperCase();

  const call = async (route: 'login' | 'forgot', body: Record<string, string>) => {
    const r = await fetch(`${SUPABASE_URL}/functions/v1/staff-auth/${route}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }, body: JSON.stringify(body),
    });
    return { ok: r.ok, body: (await r.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; error?: string; message?: string } };
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setNote('');
    if (!STAFF_ID_RE.test(code)) return setErr('Enter your Staff ID, e.g. EMP-001.');
    if (!password) return setErr('Please enter your password.');
    setBusy(true);
    try {
      const { ok, body } = await call('login', { staff_id: code, password });
      if (!ok || !body.access_token || !body.refresh_token) { setErr(body.error ?? 'Staff ID or password is incorrect.'); return; }
      const { error } = await supabase.auth.setSession({ access_token: body.access_token, refresh_token: body.refresh_token });
      if (error) setErr(friendlyAuthError(error));
    } catch {
      setErr('We couldn’t reach the server. Check your connection and try again.');
    } finally { setBusy(false); setPassword(''); }
  };

  const forgot = async () => {
    setErr(''); setNote('');
    if (!STAFF_ID_RE.test(code)) return setErr('Enter your Staff ID first, then choose “Forgot password?”.');
    setBusy(true);
    try {
      const { body } = await call('forgot', { staff_id: code, redirect_to: `${window.location.origin}/reset-password` });
      setNote(body.message ?? 'Please ask the owner to reset your password.');
    } catch { setErr('We couldn’t reach the server. Please try again.'); } finally { setBusy(false); }
  };

  if (state.codeNeeded) return <CodeStep />;
  return (
    <AuthLayout>
      <Heading icon={<ShieldCheck size={22} />} title="Staff login" sub="For Lovewanshi owner, managers and employees." />
      <form onSubmit={submit} className="mt-7 space-y-4" noValidate>
        <Field label="Staff ID"><Input value={staffId} onChange={(e) => { setStaffId(e.target.value.toUpperCase()); setErr(''); }} autoFocus autoComplete="username" autoCapitalize="characters" spellCheck={false} placeholder="EMP-001" leading={<BadgeCheck size={16} />} invalid={!!err} /></Field>
        <Field label="Password"><PasswordInput value={password} onChange={(v) => { setPassword(v); setErr(''); }} invalid={!!err} /></Field>
        <div className="flex items-center justify-between gap-3">
          <RememberMe />
          <button type="button" onClick={() => void forgot()} disabled={busy} className="text-sm font-medium text-navy-700 hover:underline">Forgot password?</button>
        </div>
        <FormError text={err} />
        {note && <FormNote>{note}</FormNote>}
        <Button type="submit" size="lg" className="w-full" disabled={busy} icon={busy ? <Spin /> : undefined}>Login</Button>
      </form>
      <p className="mt-7 text-center text-sm text-ink-faint">Customer? <Link to="/login" className="font-medium text-navy-700 hover:underline">Customer login</Link></p>
    </AuthLayout>
  );
}

/* ================================================================== */
/* CUSTOMER REGISTRATION — full name, email, password                  */
/* ================================================================== */

function AvatarPicker({ file, onFile }: { file: File | null; onFile: (f: File | null) => void }) {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const [err, setErr] = useState('');
  return (
    <div className="flex items-center gap-4">
      <span className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-cream text-ink-faint ring-1 ring-line">
        {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : <UserRound size={28} />}
      </span>
      <div>
        <label className="btn btn-sm cursor-pointer border border-line bg-white text-ink hover:bg-brand-ivory">
          <Camera size={14} />{file ? 'Change photo' : 'Add photo'}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => {
            const f = e.target.files?.[0] ?? null; setErr('');
            if (f && f.size > 2 * 1024 * 1024) { setErr('Please choose an image smaller than 2 MB.'); return; }
            onFile(f);
          }} />
        </label>
        {file && <button type="button" onClick={() => onFile(null)} className="ml-2 text-xs text-ink-soft underline">Remove</button>}
        <p className="mt-1 text-xs text-ink-faint">Optional · JPG, PNG or WebP, up to 2 MB</p>
        {err && <p className="text-xs text-red-600">{err}</p>}
      </div>
    </div>
  );
}

export function LiveSignup() {
  const { lang } = useI18n();
  const requested = useRequestedPath();
  useAfterSignIn(requested);
  const { toast } = useStore();
  const [params] = useSearchParams();
  const [name, setName] = useState('');
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [agree, setAgree] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);
  const [round, setRound] = useState(0);
  const resendIn = useCountdown(RESEND_SECONDS, round);
  const mail = useEmailQuestion();
  const sending = useRef(false);

  useEffect(() => { if (requested) rememberNext(requested); }, [requested]);

  const validate = (address: string) => {
    const er: Record<string, string> = {};
    if (name.trim().length < 3 || !/[a-z\u0900-\u097F]/i.test(name)) er.name = 'Please enter your full name (at least 3 letters).';
    if (!EMAIL_RE.test(address)) er.email = 'Please enter a valid email address.';
    if (password.length < MIN_PASSWORD) er.password = `Use at least ${MIN_PASSWORD} characters.`;
    else if (passwordStrength(password).score < 2) er.password = 'Add capital letters, numbers or symbols to make it stronger.';
    if (confirm !== password) er.confirm = 'The passwords do not match.';
    if (!agree) er.agree = 'Please accept to continue.';
    setErrs(er);
    return Object.keys(er).length === 0;
  };

  const submit = async (typed = email) => {
    const address = typed.trim().toLowerCase();
    if (mail.stop(address)) { setErrs({}); return; } // an email to a mistyped address never arrives
    if (!validate(address)) return;
    setBusy(true); setErrs({});
    try {
      // the database gives every new account the customer role; no role is sent from here
      const { data, error } = await supabase.auth.signUp({ email: address, password, options: { data: { full_name: name.trim().replace(/\s+/g, ' ') }, emailRedirectTo: callbackUrl() } });
      if (error) throw error;
      // Supabase answers a sign-up for an existing email with a user that has no identities.
      if (data.user && (data.user.identities?.length ?? 0) === 0) {
        setErrs({ form: 'An account with this email already exists. Please log in, or reset your password if you’ve forgotten it.' });
        return;
      }
      trackSignUp(); // counts the new account in the website statistics (nothing about the person; see lib/track.ts)
      if (!data.session) { setCheckEmail(true); setRound((r) => r + 1); }
    } catch (er) {
      setErrs({ form: /reserved/i.test(String((er as Error)?.message)) ? 'Please use your own email address.' : friendlyAuthError(er) });
    } finally { setBusy(false); }
  };

  if (checkEmail) {
    const addr = email.trim().toLowerCase();
    return (
      <AuthLayout>
        <Heading icon={<MailCheck size={22} />} title="Verify your email" sub={<>We’ve sent a verification link to <b className="text-ink" data-no-translate>{addr}</b>. Open it to activate your account — you’ll be signed in automatically.</>} />
        <ul className="mt-6 space-y-2 text-sm text-ink-soft">
          <li className="flex gap-2"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-navy-600" />The email usually arrives within a minute. The link expires after a while, so open it soon.</li>
          <li className="flex gap-2"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-navy-600" />Can’t find it? Check your spam or promotions folder.</li>
        </ul>
        <div className="mt-7 space-y-3">
          <Button size="lg" variant="outline" className="w-full" disabled={resendIn > 0 || busy} icon={busy ? <Spin /> : undefined} onClick={async () => {
            if (sending.current) return; // one press, one email
            sending.current = true; setBusy(true);
            const { error } = await supabase.auth.resend({ type: 'signup', email: addr, options: { emailRedirectTo: callbackUrl() } });
            sending.current = false; setBusy(false);
            if (error) toast(friendlyAuthError(error), 'error'); else { toast('Verification email sent again'); setRound((r) => r + 1); }
          }}>{resendIn > 0 ? `Resend email in ${mmss(resendIn)}` : 'Resend verification email'}</Button>
          <Button size="lg" variant="outline" className="w-full" disabled={busy} onClick={() => setCheckEmail(false)}>Wrong address? Change it</Button>
          <Link to="/login" className="btn btn-lg btn-navy w-full">Back to login</Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <Heading title="Create your account" sub="Save vehicles, apply for finance and track every request in one place." />
      <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="mt-6 space-y-4" noValidate>
        <Field label="Full name" error={errs.name} required><Input value={name} onChange={(e) => setName(e.target.value)} invalid={!!errs.name} autoComplete="name" placeholder="e.g. Ramesh Patel" leading={<UserRound size={16} />} /></Field>
        <Field label="Email address" error={errs.email} required><Input type="email" value={email} onChange={(e) => { setEmail(e.target.value); mail.clear(); }} invalid={!!errs.email} autoComplete="email" placeholder="name@gmail.com" leading={<Mail size={16} />} /></Field>
        {mail.question(email.trim().toLowerCase(), (a) => { setEmail(a); void submit(a); })}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Password" error={errs.password} required><PasswordInput value={password} onChange={setPassword} autoComplete="new-password" invalid={!!errs.password} showMeter /></Field>
          <Field label="Confirm password" error={errs.confirm} required><PasswordInput value={confirm} onChange={setConfirm} autoComplete="new-password" invalid={!!errs.confirm} /></Field>
        </div>
        <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink-soft">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-line accent-[#073B32]" />
          <span>I agree to be contacted by Lovewanshi about my enquiries via call, SMS or WhatsApp.</span>
        </label>
        {errs.agree && <p className="-mt-2 text-xs text-red-600">{errs.agree}</p>}
        <FormError text={errs.form} action={/already exists/.test(errs.form ?? '') ? <Link to={`/login?email=${encodeURIComponent(email.trim())}`} className="font-semibold underline">Log in instead</Link> : null} />
        <Button type="submit" size="lg" className="w-full" disabled={busy} icon={busy ? <Spin /> : undefined}>{busy ? 'Sending the email…' : 'Create account'}</Button>
        <p className="text-center text-xs text-ink-faint" data-no-translate>{lang === 'hi'
          ? <>खाता बनाने से पहले हमारे <Link to="/terms" target="_blank" className="underline">नियम और शर्तें</Link> और <Link to="/privacy" target="_blank" className="underline">गोपनीयता नीति</Link> पढ़ें।</>
          : <>Before you create an account, please read our <Link to="/terms" target="_blank" className="underline">terms</Link> and <Link to="/privacy" target="_blank" className="underline">privacy policy</Link>.</>}</p>
      </form>
      <p className="mt-7 text-center text-sm text-ink-soft">Already have an account? <Link to="/login" className="font-semibold text-navy-900 hover:underline">Log in</Link></p>
    </AuthLayout>
  );
}

/* ================================================================== */
/* EMAIL-LINK CALLBACK (verification, recovery)                       */
/* ================================================================== */
export function AuthCallback() {
  const nav = useNavigate();
  const { state } = useStore();
  const requested = useMemo(() => peekNext(), []);
  const url = useMemo(() => {
    const p = new URLSearchParams(initialAuthUrl.search);
    const h = new URLSearchParams(initialAuthUrl.hash.replace(/^#/, ''));
    return { message: p.get('message') ?? h.get('message'), error: p.get('error') ?? h.get('error'), code: p.get('error_code') ?? h.get('error_code'), desc: p.get('error_description') ?? h.get('error_description'), type: h.get('type') ?? p.get('type') };
  }, []);
  const [timedOut, setTimedOut] = useState(false);
  useAfterSignIn(requested);

  useEffect(() => {
    if (url.type === 'recovery') nav('/reset-password', { replace: true });
  }, [url.type, nav]);
  useEffect(() => { const t = window.setTimeout(() => setTimedOut(true), 9000); return () => window.clearTimeout(t); }, []);

  if (state.codeNeeded) return <CodeStep />;
  // a new email address is confirmed with two links, one in each mailbox; this was the first of them
  if (/other email/i.test(url.message ?? '')) return (
    <AuthLayout>
      <Heading icon={<ShieldCheck size={22} />} title="One more step" sub="This link is confirmed. Now open your other mailbox (the old or the new email address) and press the link there too. Your email changes after both links are pressed." />
      <Link to={state.session ? `/app/${state.session.role}` : '/login'} className="btn btn-lg btn-navy mt-8 w-full">{state.session ? 'Back to my dashboard' : 'Back to login'}</Link>
    </AuthLayout>
  );
  const failed = url.error || (timedOut && !state.session);
  if (failed) {
    const cancelled = url.error === 'access_denied' && !/expired/i.test(url.desc ?? '') && url.code !== 'otp_expired';
    const expired = url.code === 'otp_expired' || /expired/i.test(url.desc ?? '');
    return (
      <AuthLayout>
        <Heading icon={<ShieldCheck size={22} />} title={cancelled ? 'Sign-in cancelled' : expired ? 'This link has expired' : 'We couldn’t sign you in'}
          sub={cancelled ? 'The sign-in was cancelled. Please log in with your email and password.'
            : expired ? 'Verification and sign-in links can only be used once and expire after a while. Request a new one below.'
              : url.type === 'signup' ? 'Your email may already be verified — please log in.' : friendlyAuthError(url.desc ?? 'The sign-in link could not be completed.')} />
        <div className="mt-8 space-y-3">
          <Link to="/login" className="btn btn-lg btn-navy w-full">Back to login</Link>
          {expired && <Link to="/signup" className="btn btn-lg btn-outline w-full">Create account / resend email</Link>}
        </div>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout>
      <div className="flex flex-col items-center py-10 text-center">
        <Loader2 size={34} className="animate-spin text-navy-700" />
        <p className="mt-4 text-base text-ink">{url.type === 'signup' ? 'Verifying your email…' : 'Signing you in…'}</p>
      </div>
    </AuthLayout>
  );
}

/* ================================================================== */
/* COMPLETE PROFILE (first sign-in without a name)                     */
/* ================================================================== */
export function CompleteProfile() {
  const { state, toast, reload } = useStore();
  const nav = useNavigate();
  const s = state.session;
  const [name, setName] = useState(s && s.name !== 'New Customer' && s.name !== s.email ? s.name : '');
  const [dob, setDob] = useState(s?.dateOfBirth ?? '');
  const [photo, setPhoto] = useState<File | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!s) { const t = window.setTimeout(() => { if (!state.session) nav('/login', { replace: true }); }, 4000); return () => window.clearTimeout(t); } }, [s, state.session, nav]);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 3 || !/[a-z\u0900-\u097F]/i.test(name)) return setErr('Please enter your full name (at least 3 letters).');
    const wrongYear = yearProblem(dob, 1900, new Date().getFullYear());
    if (wrongYear) return setErr(wrongYear);
    setBusy(true); setErr('');
    try {
      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error('Your session has ended. Please log in again.');
      const { error } = await supabase.from('profiles').update({ full_name: name.trim().replace(/\s+/g, ' '), date_of_birth: dob || null }).eq('id', data.user.id);
      if (error) throw error;
      await supabase.auth.updateUser({ data: { full_name: name.trim() } });
      if (photo) await uploadAvatar(photo);
      await reload();
      if (welcomeOnce(data.user.id)) toast(`Welcome to Lovewanshi Enterprises, ${name.trim().split(' ')[0]}!`);
      nav(landingFor(s?.role ?? 'customer', takeNext()), { replace: true });
    } catch (er) { setErr(friendlyAuthError(er)); } finally { setBusy(false); }
  };
  return (
    <AuthLayout>
      <Heading icon={<UserRound size={22} />} title="Welcome! Let’s finish your profile" sub="Tell us your name so our team knows how to address you." />
      <form onSubmit={save} className="mt-7 space-y-4" noValidate>
        <Field label="Full name" error={err} required><Input value={name} onChange={(e) => { setName(e.target.value); setErr(''); }} autoFocus autoComplete="name" placeholder="e.g. Ramesh Patel" invalid={!!err} /></Field>
        <Field label="Date of birth (optional)"><Input type="date" value={dob} onChange={(e) => setDob(e.target.value)} max={new Date().toISOString().slice(0, 10)} /></Field>
        <AvatarPicker file={photo} onFile={setPhoto} />
        <Button type="submit" size="lg" className="w-full" disabled={busy || !s} icon={busy ? <Spin /> : undefined}>Save & continue</Button>
      </form>
    </AuthLayout>
  );
}

/* ================================================================== */
/* FORGOT / RESET PASSWORD                                             */
/* ================================================================== */
export function LiveRecover() {
  const [params] = useSearchParams();
  const { state } = useStore();
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [err, setErr] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [round, setRound] = useState(0);
  const resendIn = useCountdown(RESEND_SECONDS, round);
  const mail = useEmailQuestion();
  const send = async (typed = email) => {
    const addr = typed.trim().toLowerCase();
    if (mail.stop(addr)) { setErr(''); return; }
    if (!EMAIL_RE.test(addr)) return setErr('Please enter the email address you registered with.');
    setBusy(true); setErr('');
    const { error } = await supabase.auth.resetPasswordForEmail(addr, { redirectTo: `${window.location.origin}/reset-password` });
    setBusy(false);
    if (error) return setErr(friendlyAuthError(error));
    setSent(true); setRound((r) => r + 1);
  };
  return (
    <AuthLayout>
      <Link to="/login" className="mb-6 inline-flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink"><ArrowLeft size={15} />Back to login</Link>
      <Heading icon={<KeyRound size={22} />} title="Forgot your password?" sub="Enter your email and we’ll send you a secure link to choose a new password." />
      {sent ? (
        <div className="mt-7 space-y-4">
          <FormNote>If an account exists for <b data-no-translate>{email.trim().toLowerCase()}</b>, a reset link is on its way. Check your inbox and spam folder.</FormNote>
          <Button variant="outline" size="lg" className="w-full" disabled={resendIn > 0 || busy} onClick={() => void send()}>{resendIn > 0 ? `Send again in ${mmss(resendIn)}` : 'Send the link again'}</Button>
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="mt-7 space-y-4" noValidate>
          <Field label="Email address" error={err}><Input type="email" value={email} onChange={(e) => { setEmail(e.target.value); setErr(''); mail.clear(); }} invalid={!!err} autoComplete="email" placeholder="name@gmail.com" leading={<Mail size={16} />} autoFocus /></Field>
          {mail.question(email.trim().toLowerCase(), (a) => { setEmail(a); void send(a); })}
          <Button type="submit" size="lg" className="w-full" disabled={busy} icon={busy ? <Spin /> : undefined}>Send reset link</Button>
        </form>
      )}
      <div className="mt-7 rounded-xl bg-brand-cream/70 p-4 text-sm text-ink-soft">
        <p>Lost access to your email? Call us at <b data-no-translate>{state.settings.phone}</b> for manual verification.</p>
        <p className="mt-2">Staff member? Use <Link to="/staff-login" className="font-semibold text-navy-800 underline">Staff login</Link> — the owner resets staff passwords.</p>
      </div>
    </AuthLayout>
  );
}

export function LiveResetPassword() {
  const nav = useNavigate();
  const { toast, state } = useStore();
  const [ready, setReady] = useState<boolean | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let alive = true;
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => { if (alive && (event === 'PASSWORD_RECOVERY' || session)) setReady(true); });
    void supabase.auth.getSession().then(({ data }) => { if (alive && data.session) setReady(true); });
    const t = window.setTimeout(() => { if (alive) setReady((r) => r ?? false); }, 6000);
    return () => { alive = false; sub.subscription.unsubscribe(); window.clearTimeout(t); };
  }, []);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (password.length < MIN_PASSWORD) er.password = `Use at least ${MIN_PASSWORD} characters.`;
    else if (passwordStrength(password).score < 2) er.password = 'Add capital letters, numbers or symbols to make it stronger.';
    if (confirm !== password) er.confirm = 'The passwords do not match.';
    setErrs(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setErrs({ form: friendlyAuthError(error) });
    toast('Your password has been changed');
    nav(landingFor(state.session?.role ?? 'customer', null), { replace: true });
  };
  if (state.codeNeeded) return <CodeStep />; // two-step login: the code first, then the new password
  if (ready === false) return (
    <AuthLayout>
      <Heading icon={<KeyRound size={22} />} title="This reset link has expired" sub="Password reset links work once and expire after a while. Please request a new one." />
      <Link to="/recover" className="btn btn-lg btn-navy mt-8 w-full">Send a new link</Link>
    </AuthLayout>
  );
  return (
    <AuthLayout>
      <Heading icon={<KeyRound size={22} />} title="Choose a new password" sub="Use at least 8 characters with a mix of letters, numbers and symbols." />
      {ready === null ? <div className="mt-10 flex justify-center"><Loader2 className="animate-spin text-navy-700" /></div> : (
        <form onSubmit={submit} className="mt-7 space-y-4" noValidate>
          <Field label="New password" error={errs.password}><PasswordInput value={password} onChange={setPassword} autoComplete="new-password" invalid={!!errs.password} showMeter /></Field>
          <Field label="Confirm new password" error={errs.confirm}><PasswordInput value={confirm} onChange={setConfirm} autoComplete="new-password" invalid={!!errs.confirm} /></Field>
          <FormError text={errs.form} />
          <Button type="submit" size="lg" className="w-full" disabled={busy} icon={busy ? <Spin /> : undefined}>Save new password</Button>
        </form>
      )}
    </AuthLayout>
  );
}
