/**
 * Live sign-in, registration and recovery, backed by Supabase Auth.
 *
 *   Mobile number  → 6-digit SMS code (new numbers get an account automatically)
 *   Email          → password, or a 6-digit email code
 *   Google         → OAuth through Supabase, back to /auth/callback
 *
 * Profiles are created by the database trigger only after Supabase has
 * authenticated the person, so no customer record exists for an unverified sign-up.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, AtSign, Camera, CheckCircle2, KeyRound, Loader2, Mail, MailCheck, Pencil, Phone, ShieldCheck, Smartphone, UserRound } from 'lucide-react';
import { AuthLayout } from '../AuthLayout';
import { Button, Field, Input } from '@/components/ui';
import { useStore } from '@/store/AppStore';
import { supabase, initialAuthUrl, rememberSession, setRememberSession } from '@/lib/supabase';
import { cn } from '@/lib/format';
import {
  CountrySelect, EMAIL_RE, FormError, FormNote, GoogleButton, MIN_PASSWORD, OTP_TTL_SECONDS, OrDivider, OtpInput, PasswordInput, RESEND_SECONDS,
  callbackUrl, detectIdentifier, digitsOnly, e164, friendlyAuthError, isNewAccount, landingFor, mmss, passwordStrength, peekNext, prettyPhone,
  rememberNext, safePath, splitTypedPhone, takeNext, useCountdown, validPhone, welcomeOnce,
} from './authKit';

/* ================================================================== */
/* Shared pieces                                                       */
/* ================================================================== */

const Spin = () => <Loader2 size={16} className="animate-spin" />;

function Heading({ icon, title, sub }: { icon?: React.ReactNode; title: string; sub?: React.ReactNode }) {
  return (
    <div>
      {icon && <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gold-50 text-gold-700 ring-1 ring-gold-200">{icon}</span>}
      <h1 className="text-[36px] leading-[1.05] text-ink sm:text-[40px]">{title}</h1>
      {sub && <p className="mt-2 text-[14.5px] text-ink-soft">{sub}</p>}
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
 * Once the store has a live session: new customers without a name finish their
 * profile first; everyone else goes to the page they asked for (or their dashboard).
 */
function useAfterSignIn(requested: string | null) {
  const { state, live, toast } = useStore();
  const nav = useNavigate();
  const done = useRef(false);
  const id = state.session?.authUserId;
  useEffect(() => {
    if (!live || !state.session || done.current) return;
    done.current = true;
    const s = state.session;
    void (async () => {
      const { data } = await supabase.auth.getUser();
      const u = data.user;
      const target = landingFor(s.role, requested ?? takeNext());
      const needsName = s.role === 'customer' && (!s.name || s.name === 'New Customer' || s.name === s.email || /^\+?\d[\d\s]+$/.test(s.name));
      if (needsName) { rememberNext(target); nav('/welcome', { replace: true }); return; }
      if (u && isNewAccount(u.created_at) && welcomeOnce(u.id)) toast(`Welcome to Lovewanshi Enterprises, ${s.name.split(' ')[0]}!`);
      nav(target, { replace: true });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, id]);
}

/** Code entry with expiry timer, resend countdown and "change" link. */
function OtpStep({ channel, target, onVerify, onResend, onChange, busyText = 'Verify & continue' }: {
  channel: 'phone' | 'email'; target: string; onVerify: (code: string) => Promise<string | null>; onResend: () => Promise<string | null>; onChange: () => void; busyText?: string;
}) {
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [round, setRound] = useState(0);
  const resendIn = useCountdown(RESEND_SECONDS, round);
  const expiresIn = useCountdown(OTP_TTL_SECONDS, round);
  const submit = async (c = code) => {
    if (!/^\d{6}$/.test(c)) return setErr('Please enter all 6 digits of the code.');
    if (expiresIn === 0) return setErr('This code has expired. Please request a new one.');
    setBusy(true); setErr(''); setNote('');
    const e = await onVerify(c);
    setBusy(false);
    if (e) { setErr(e); setCode(''); }
  };
  const resend = async () => {
    setErr(''); setNote('');
    const e = await onResend();
    if (e) return setErr(e);
    setRound((r) => r + 1); setCode('');
    setNote(`A new code has been sent to ${target}.`);
  };
  return (
    <div>
      <Heading icon={channel === 'phone' ? <Smartphone size={22} /> : <MailCheck size={22} />} title={channel === 'phone' ? 'Verify your mobile number' : 'Check your email'}
        sub={<>Enter the 6-digit code sent to <b className="text-ink" data-no-translate>{target}</b>{' '}
          <button type="button" onClick={onChange} className="inline-flex items-center gap-1 font-medium text-navy-700 underline underline-offset-2"><Pencil size={12} />{channel === 'phone' ? 'Change number' : 'Change email'}</button></>} />
      <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="mt-7 space-y-4" noValidate>
        <OtpInput value={code} invalid={!!err} disabled={busy} onChange={(v) => { setCode(v); setErr(''); if (v.length === 6) void submit(v); }} />
        <p className={cn('text-[12.5px]', expiresIn < 60 ? 'text-red-600' : 'text-ink-soft')} aria-live="polite">
          {expiresIn > 0 ? <>The code expires in <b data-no-translate>{mmss(expiresIn)}</b></> : 'This code has expired — request a new one.'}
        </p>
        <FormError text={err} />
        {note && <FormNote>{note}</FormNote>}
        <Button type="submit" size="lg" className="w-full" disabled={busy || code.length < 6} icon={busy ? <Spin /> : <ShieldCheck size={16} />}>{busyText}</Button>
      </form>
      <p className="mt-5 text-center text-[13.5px] text-ink-soft">
        Didn’t get it?{' '}
        {resendIn > 0 ? <span>Resend in <b data-no-translate>{mmss(resendIn)}</b></span>
          : <button type="button" onClick={() => void resend()} className="font-semibold text-navy-800 underline underline-offset-2">Resend code</button>}
      </p>
      {channel === 'email' && <p className="mt-2 text-center text-[12px] text-ink-faint">Check your spam or promotions folder too.</p>}
    </div>
  );
}

function RememberMe() {
  const [on, setOn] = useState(rememberSession());
  return (
    <label className="flex cursor-pointer items-center gap-2 text-[13.5px] text-ink-soft">
      <input type="checkbox" checked={on} onChange={(e) => { setOn(e.target.checked); setRememberSession(e.target.checked); }} className="h-4 w-4 rounded border-line accent-[#073B32]" />
      Keep me signed in
    </label>
  );
}

/* ================================================================== */
/* LOGIN                                                               */
/* ================================================================== */
type LoginStep = { kind: 'id' } | { kind: 'password'; email: string } | { kind: 'otp'; channel: 'phone'; dial: string; digits: string } | { kind: 'otp'; channel: 'email'; email: string };

export function LiveLogin() {
  const { toast } = useStore();
  const requested = useRequestedPath();
  useAfterSignIn(requested);
  const [params] = useSearchParams();
  const [step, setStep] = useState<LoginStep>({ kind: 'id' });
  const [identifier, setIdentifier] = useState(params.get('email') ?? '');
  const [dial, setDial] = useState('91');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [errAction, setErrAction] = useState<React.ReactNode>(null);
  const [busy, setBusy] = useState(false);
  const kind = detectIdentifier(identifier);

  // keep the "send me back" target across a Google redirect or email link
  useEffect(() => { if (requested) rememberNext(requested); }, [requested]);

  const fail = (e: unknown, action: React.ReactNode = null) => { setErr(friendlyAuthError(e)); setErrAction(action); };
  const clear = () => { setErr(''); setErrAction(null); };

  const sendPhoneOtp = async (d: string, n: string) => {
    const { error } = await supabase.auth.signInWithOtp({ phone: e164(d, n), options: { shouldCreateUser: true, channel: 'sms' } });
    return error ? friendlyAuthError(error) : null;
  };
  const sendEmailOtp = async (email: string) => {
    const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: callbackUrl() } });
    return error ? friendlyAuthError(error) : null;
  };

  const continueWithId = async (e: React.FormEvent) => {
    e.preventDefault(); clear();
    if (kind === 'email') {
      const email = identifier.trim().toLowerCase();
      if (!EMAIL_RE.test(email)) return setErr('Please enter a valid email address, e.g. name@gmail.com');
      setStep({ kind: 'password', email });
      return;
    }
    if (kind === 'phone') {
      const { dial: d, digits } = splitTypedPhone(identifier, dial);
      if (!validPhone(d, digits)) return setErr(d === '91' ? 'Please enter a valid 10-digit Indian mobile number.' : 'Please enter a valid mobile number for the selected country.');
      setDial(d); setBusy(true);
      const er = await sendPhoneOtp(d, digits);
      setBusy(false);
      if (er) return setErr(er);
      setStep({ kind: 'otp', channel: 'phone', dial: d, digits });
      return;
    }
    setErr('Enter your mobile number or email address to continue.');
  };

  const loginPassword = async (e: React.FormEvent) => {
    e.preventDefault(); clear();
    if (step.kind !== 'password') return;
    if (!password) return setErr('Please enter your password.');
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: step.email, password });
    setBusy(false);
    if (!error) return;
    if (/Email not confirmed/i.test(error.message)) {
      const email = step.email;
      return fail(error, <button type="button" className="font-semibold underline" onClick={async () => {
        const { error: e2 } = await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: callbackUrl() } });
        if (e2) fail(e2); else { clear(); toast(`A new verification link has been sent to ${email}`); }
      }}>Resend verification email</button>);
    }
    fail(error);
  };

  const emailMeACode = async () => {
    if (step.kind !== 'password') return;
    clear(); setBusy(true);
    const er = await sendEmailOtp(step.email);
    setBusy(false);
    if (er) {
      setErr(er);
      setErrAction(/No account/i.test(er) ? <Link className="font-semibold underline" to={`/signup?email=${encodeURIComponent(step.email)}`}>Create an account with this email</Link> : null);
      return;
    }
    setStep({ kind: 'otp', channel: 'email', email: step.email });
  };

  return (
    <AuthLayout>
      {step.kind === 'id' && (
        <>
          <Heading title="Welcome back" sub="Log in with your mobile number or email to track enquiries, finance applications and service bookings." />
          <form onSubmit={continueWithId} className="mt-7 space-y-4" noValidate>
            <Field label="Mobile number or email">
              <div className="flex gap-2">
                {kind === 'phone' && !identifier.trim().startsWith('+') && <CountrySelect value={dial} onChange={setDial} />}
                <div className="relative min-w-0 flex-1">
                  <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-ink-faint">{kind === 'email' ? <Mail size={16} /> : kind === 'phone' ? <Phone size={16} /> : <UserRound size={16} />}</span>
                  <input value={identifier} onChange={(e) => { setIdentifier(e.target.value); clear(); }} autoFocus autoComplete="username" inputMode={kind === 'phone' ? 'tel' : 'email'}
                    placeholder="98XXX XXXXX or name@gmail.com" className={cn('input pl-10', err && 'input-error')} aria-describedby="id-hint" />
                </div>
              </div>
              <p id="id-hint" className="mt-1.5 flex items-center gap-1.5 text-[12px] text-ink-faint" aria-live="polite">
                {kind === 'phone' ? <><Smartphone size={13} className="text-navy-600" />Mobile number — we’ll send you a one-time code</>
                  : kind === 'email' ? <><AtSign size={13} className="text-navy-600" />Email — log in with your password or a one-time code</>
                    : 'We’ll work out whether it’s a mobile number or an email.'}
              </p>
            </Field>
            <RememberMe />
            <FormError text={err} action={errAction} />
            <Button type="submit" size="lg" className="w-full" disabled={busy} icon={busy ? <Spin /> : undefined}>Continue</Button>
          </form>
          <OrDivider />
          <GoogleButton next={requested} />
          <p className="mt-7 text-center text-[14px] text-ink-soft">New to Lovewanshi? <Link to={`/signup${requested ? `?next=${encodeURIComponent(requested)}` : ''}`} className="font-semibold text-navy-900 hover:underline">Create an account</Link></p>
        </>
      )}

      {step.kind === 'password' && (
        <>
          <button type="button" onClick={() => { setStep({ kind: 'id' }); clear(); setPassword(''); }} className="mb-6 inline-flex items-center gap-1.5 text-[13.5px] text-ink-soft hover:text-ink"><ArrowLeft size={15} />Back</button>
          <Heading icon={<KeyRound size={22} />} title="Enter your password" sub={<>Logging in as <b className="text-ink" data-no-translate>{step.email}</b></>} />
          <form onSubmit={loginPassword} className="mt-7 space-y-4" noValidate>
            <input type="email" value={step.email} autoComplete="username" readOnly hidden />
            <Field label="Password"><PasswordInput value={password} onChange={(v) => { setPassword(v); clear(); }} invalid={!!err} /></Field>
            <div className="flex items-center justify-between gap-3">
              <RememberMe />
              <Link to={`/recover?email=${encodeURIComponent(step.email)}`} className="text-[13.5px] font-medium text-navy-700 hover:underline">Forgot password?</Link>
            </div>
            <FormError text={err} action={errAction} />
            <Button type="submit" size="lg" className="w-full" disabled={busy} icon={busy ? <Spin /> : undefined}>Log in</Button>
          </form>
          <OrDivider />
          <button type="button" onClick={() => void emailMeACode()} disabled={busy} className="btn btn-lg w-full border-[1.5px] border-navy-900/70 bg-white text-navy-900 hover:bg-brand-ivory"><Mail size={16} />Email me a one-time code instead</button>
        </>
      )}

      {step.kind === 'otp' && step.channel === 'phone' && (
        <OtpStep channel="phone" target={prettyPhone(step.dial, step.digits)}
          onChange={() => { setStep({ kind: 'id' }); clear(); }}
          onResend={() => sendPhoneOtp(step.dial, step.digits)}
          onVerify={async (token) => {
            const { error } = await supabase.auth.verifyOtp({ phone: e164(step.dial, step.digits), token, type: 'sms' });
            return error ? friendlyAuthError(error) : null;
          }} />
      )}
      {step.kind === 'otp' && step.channel === 'email' && (
        <OtpStep channel="email" target={step.email}
          onChange={() => { setStep({ kind: 'id' }); clear(); }}
          onResend={() => sendEmailOtp(step.email)}
          onVerify={async (token) => {
            const { error } = await supabase.auth.verifyOtp({ email: step.email, token, type: 'email' });
            return error ? friendlyAuthError(error) : null;
          }} />
      )}
    </AuthLayout>
  );
}

/* ================================================================== */
/* REGISTRATION                                                        */
/* ================================================================== */
type Method = 'phone' | 'email' | 'emailcode';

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
        {file && <button type="button" onClick={() => onFile(null)} className="ml-2 text-[12.5px] text-ink-soft underline">Remove</button>}
        <p className="mt-1 text-[11.5px] text-ink-faint">Optional · JPG, PNG or WebP, up to 2 MB</p>
        {err && <p className="text-[12px] text-red-600">{err}</p>}
      </div>
    </div>
  );
}

export function LiveSignup() {
  const requested = useRequestedPath();
  useAfterSignIn(requested);
  const { toast } = useStore();
  const [params] = useSearchParams();
  const [method, setMethod] = useState<Method>(params.get('email') ? 'email' : 'phone');
  const [name, setName] = useState('');
  const [dial, setDial] = useState('91');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [dob, setDob] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [agree, setAgree] = useState(false);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [otp, setOtp] = useState<null | { channel: 'phone' | 'email' }>(null);
  const [checkEmail, setCheckEmail] = useState(false);
  const [round, setRound] = useState(0);
  const resendIn = useCountdown(RESEND_SECONDS, round);

  useEffect(() => { if (requested) rememberNext(requested); }, [requested]);

  const meta = () => ({ full_name: name.trim().replace(/\s+/g, ' '), ...(dob ? { date_of_birth: dob } : {}) });

  const validate = () => {
    const er: Record<string, string> = {};
    if (name.trim().length < 3 || !/[a-z\u0900-\u097F]/i.test(name)) er.name = 'Please enter your full name (at least 3 letters).';
    if (method === 'phone' && !validPhone(dial, digitsOnly(phone))) er.phone = dial === '91' ? 'Please enter a valid 10-digit Indian mobile number.' : 'Please enter a valid mobile number.';
    if (method !== 'phone' && !EMAIL_RE.test(email.trim())) er.email = 'Please enter a valid email address.';
    if (method === 'email') {
      if (password.length < MIN_PASSWORD) er.password = `Use at least ${MIN_PASSWORD} characters.`;
      else if (passwordStrength(password).score < 2) er.password = 'Add capital letters, numbers or symbols to make it stronger.';
      if (confirm !== password) er.confirm = 'The passwords do not match.';
    }
    if (dob) {
      const d = new Date(dob); const age = (Date.now() - d.getTime()) / (365.25 * 864e5);
      if (Number.isNaN(age) || age < 13 || age > 110) er.dob = 'Please enter a valid date of birth.';
    }
    if (!agree) er.agree = 'Please accept to continue.';
    setErrs(er);
    return Object.keys(er).length === 0;
  };

  /** After an OTP sign-up: existing accounts are signed in (never duplicated); new ones get their photo. */
  const afterOtp = async () => {
    const { data } = await supabase.auth.getUser();
    if (data.user && !isNewAccount(data.user.created_at)) { toast('You already had an account with these details — you are now signed in.', 'info'); return; }
    if (photo) { try { await uploadAvatar(photo); } catch (e) { toast(friendlyAuthError(e), 'error'); } }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setBusy(true); setErrs({});
    try {
      if (method === 'phone') {
        const { error } = await supabase.auth.signInWithOtp({ phone: e164(dial, digitsOnly(phone)), options: { shouldCreateUser: true, channel: 'sms', data: meta() } });
        if (error) throw error;
        setOtp({ channel: 'phone' });
      } else if (method === 'emailcode') {
        const { error } = await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: true, data: meta(), emailRedirectTo: callbackUrl() } });
        if (error) throw error;
        setOtp({ channel: 'email' });
      } else {
        const { data, error } = await supabase.auth.signUp({ email: email.trim().toLowerCase(), password, options: { data: meta(), emailRedirectTo: callbackUrl() } });
        if (error) throw error;
        // Supabase answers a sign-up for an existing email with a user that has no identities.
        if (data.user && (data.user.identities?.length ?? 0) === 0) {
          setErrs({ form: 'An account with this email already exists. Please log in, or reset your password if you’ve forgotten it.' });
          return;
        }
        if (data.session) { if (photo) await uploadAvatar(photo).catch(() => undefined); }
        else { setCheckEmail(true); setRound((r) => r + 1); }
      }
    } catch (er) {
      setErrs({ form: friendlyAuthError(er) });
    } finally { setBusy(false); }
  };

  if (otp) {
    const target = otp.channel === 'phone' ? prettyPhone(dial, digitsOnly(phone)) : email.trim().toLowerCase();
    return (
      <AuthLayout>
        <OtpStep channel={otp.channel} target={target} busyText="Verify & create account"
          onChange={() => setOtp(null)}
          onResend={async () => {
            const { error } = otp.channel === 'phone'
              ? await supabase.auth.signInWithOtp({ phone: e164(dial, digitsOnly(phone)), options: { shouldCreateUser: true, channel: 'sms', data: meta() } })
              : await supabase.auth.signInWithOtp({ email: target, options: { shouldCreateUser: true, data: meta(), emailRedirectTo: callbackUrl() } });
            return error ? friendlyAuthError(error) : null;
          }}
          onVerify={async (token) => {
            const { error } = otp.channel === 'phone'
              ? await supabase.auth.verifyOtp({ phone: e164(dial, digitsOnly(phone)), token, type: 'sms' })
              : await supabase.auth.verifyOtp({ email: target, token, type: 'email' });
            if (error) return friendlyAuthError(error);
            await afterOtp();
            return null;
          }} />
      </AuthLayout>
    );
  }

  if (checkEmail) {
    const addr = email.trim().toLowerCase();
    return (
      <AuthLayout>
        <Heading icon={<MailCheck size={22} />} title="Verify your email" sub={<>We’ve sent a verification link to <b className="text-ink" data-no-translate>{addr}</b>. Open it on this device to activate your account — you’ll be signed in automatically.</>} />
        <ul className="mt-6 space-y-2 text-[13.5px] text-ink-soft">
          <li className="flex gap-2"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-navy-600" />The link expires after a while, so open it soon.</li>
          <li className="flex gap-2"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-navy-600" />Can’t find it? Check your spam or promotions folder.</li>
          {photo && <li className="flex gap-2"><Camera size={16} className="mt-0.5 shrink-0 text-navy-600" />You can add your profile photo from <b>My profile</b> after signing in.</li>}
        </ul>
        <div className="mt-7 space-y-3">
          <Button size="lg" variant="outline" className="w-full" disabled={resendIn > 0} onClick={async () => {
            const { error } = await supabase.auth.resend({ type: 'signup', email: addr, options: { emailRedirectTo: callbackUrl() } });
            if (error) toast(friendlyAuthError(error), 'error'); else { toast('Verification email sent again'); setRound((r) => r + 1); }
          }}>{resendIn > 0 ? `Resend email in ${mmss(resendIn)}` : 'Resend verification email'}</Button>
          <Link to="/login" className="btn btn-lg btn-navy w-full">Back to login</Link>
        </div>
      </AuthLayout>
    );
  }

  const tabs: { id: Method; label: string; icon: React.ReactNode }[] = [
    { id: 'phone', label: 'Mobile number', icon: <Smartphone size={15} /> },
    { id: 'email', label: 'Email & password', icon: <KeyRound size={15} /> },
    { id: 'emailcode', label: 'Email code', icon: <Mail size={15} /> },
  ];

  return (
    <AuthLayout>
      <Heading title="Create your account" sub="Save vehicles, apply for finance and track every request in one place." />
      <div className="mt-6 grid grid-cols-3 gap-1 rounded-2xl bg-brand-cream p-1" role="tablist" aria-label="How do you want to register?">
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={method === t.id} onClick={() => { setMethod(t.id); setErrs({}); }}
            className={cn('flex flex-col items-center gap-1 rounded-xl px-2 py-2 text-[12px] transition sm:flex-row sm:justify-center sm:text-[13px]', method === t.id ? 'bg-navy-900 text-white shadow-card' : 'text-ink-soft hover:text-ink')}>
            {t.icon}{t.label}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
        <Field label="Full name" error={errs.name} required><Input value={name} onChange={(e) => setName(e.target.value)} invalid={!!errs.name} autoComplete="name" placeholder="e.g. Ramesh Patel" leading={<UserRound size={16} />} /></Field>
        {method === 'phone' ? (
          <Field label="Mobile number" error={errs.phone} required hint="We’ll send a 6-digit code to verify it.">
            <div className="flex gap-2"><CountrySelect value={dial} onChange={setDial} /><Input value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d\s]/g, ''))} invalid={!!errs.phone} inputMode="tel" autoComplete="tel-national" placeholder="98XXX XXXXX" className="min-w-0 flex-1" /></div>
          </Field>
        ) : (
          <Field label="Email address" error={errs.email} required hint={method === 'emailcode' ? 'We’ll email you a 6-digit code — no password needed.' : undefined}>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} invalid={!!errs.email} autoComplete="email" placeholder="name@gmail.com" leading={<Mail size={16} />} />
          </Field>
        )}
        {method === 'email' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Password" error={errs.password} required><PasswordInput value={password} onChange={setPassword} autoComplete="new-password" invalid={!!errs.password} showMeter /></Field>
            <Field label="Confirm password" error={errs.confirm} required><PasswordInput value={confirm} onChange={setConfirm} autoComplete="new-password" invalid={!!errs.confirm} /></Field>
          </div>
        )}
        <details className="group rounded-xl border border-line bg-white/60 px-4 py-3">
          <summary className="cursor-pointer list-none text-[13.5px] font-medium text-ink">Add date of birth & photo <span className="text-ink-faint">(optional)</span></summary>
          <div className="mt-4 space-y-4">
            <Field label="Date of birth" error={errs.dob}><Input type="date" value={dob} onChange={(e) => setDob(e.target.value)} max={new Date().toISOString().slice(0, 10)} invalid={!!errs.dob} /></Field>
            <AvatarPicker file={photo} onFile={setPhoto} />
          </div>
        </details>
        <label className="flex cursor-pointer items-start gap-2.5 text-[13px] text-ink-soft">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-line accent-[#073B32]" />
          <span>I agree to be contacted by Lovewanshi about my enquiries via call, SMS or WhatsApp.</span>
        </label>
        {errs.agree && <p className="-mt-2 text-[12px] text-red-600">{errs.agree}</p>}
        <FormError text={errs.form} action={/already exists/.test(errs.form ?? '') ? <Link to={`/login?email=${encodeURIComponent(email.trim())}`} className="font-semibold underline">Log in instead</Link> : null} />
        <Button type="submit" size="lg" className="w-full" disabled={busy} icon={busy ? <Spin /> : undefined}>{method === 'email' ? 'Create account' : 'Send code'}</Button>
      </form>
      <OrDivider />
      <GoogleButton next={requested} label="Sign up with Google" />
      <p className="mt-7 text-center text-[14px] text-ink-soft">Already have an account? <Link to="/login" className="font-semibold text-navy-900 hover:underline">Log in</Link></p>
    </AuthLayout>
  );
}

/* ================================================================== */
/* OAUTH / EMAIL-LINK CALLBACK                                         */
/* ================================================================== */
export function AuthCallback() {
  const nav = useNavigate();
  const { state, live } = useStore();
  const requested = useMemo(() => peekNext(), []);
  const url = useMemo(() => {
    const p = new URLSearchParams(initialAuthUrl.search);
    const h = new URLSearchParams(initialAuthUrl.hash.replace(/^#/, ''));
    return { error: p.get('error') ?? h.get('error'), code: p.get('error_code') ?? h.get('error_code'), desc: p.get('error_description') ?? h.get('error_description'), type: h.get('type') ?? p.get('type') };
  }, []);
  const [timedOut, setTimedOut] = useState(false);
  useAfterSignIn(requested);

  useEffect(() => {
    if (url.type === 'recovery') nav('/reset-password', { replace: true });
  }, [url.type, nav]);
  useEffect(() => { const t = window.setTimeout(() => setTimedOut(true), 9000); return () => window.clearTimeout(t); }, []);

  const failed = url.error || (timedOut && live && !state.session);
  if (failed) {
    const cancelled = url.error === 'access_denied' && !/expired/i.test(url.desc ?? '') && url.code !== 'otp_expired';
    const expired = url.code === 'otp_expired' || /expired/i.test(url.desc ?? '');
    return (
      <AuthLayout>
        <Heading icon={<ShieldCheck size={22} />} title={cancelled ? 'Sign-in cancelled' : expired ? 'This link has expired' : 'We couldn’t sign you in'}
          sub={cancelled ? 'You cancelled the Google sign-in. You can try again, or use your mobile number or email.'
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
        <p className="mt-4 text-[15px] text-ink">{url.type === 'signup' ? 'Verifying your email…' : 'Signing you in…'}</p>
      </div>
    </AuthLayout>
  );
}

/* ================================================================== */
/* COMPLETE PROFILE (first sign-in by mobile / Google without a name)  */
/* ================================================================== */
export function CompleteProfile() {
  const { state, live, toast, reload } = useStore();
  const nav = useNavigate();
  const s = state.session;
  const [name, setName] = useState(s && s.name !== 'New Customer' && s.name !== s.email ? s.name : '');
  const [dob, setDob] = useState(s?.dateOfBirth ?? '');
  const [photo, setPhoto] = useState<File | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (live && !s) { const t = window.setTimeout(() => { if (!state.session) nav('/login', { replace: true }); }, 4000); return () => window.clearTimeout(t); } }, [live, s, state.session, nav]);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 3 || !/[a-z\u0900-\u097F]/i.test(name)) return setErr('Please enter your full name (at least 3 letters).');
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
  const send = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const addr = email.trim().toLowerCase();
    if (!EMAIL_RE.test(addr)) return setErr('Please enter the email address you registered with.');
    setBusy(true); setErr('');
    const { error } = await supabase.auth.resetPasswordForEmail(addr, { redirectTo: `${window.location.origin}/reset-password` });
    setBusy(false);
    if (error) return setErr(friendlyAuthError(error));
    setSent(true); setRound((r) => r + 1);
  };
  return (
    <AuthLayout>
      <Link to="/login" className="mb-6 inline-flex items-center gap-1.5 text-[13.5px] text-ink-soft hover:text-ink"><ArrowLeft size={15} />Back to login</Link>
      <Heading icon={<KeyRound size={22} />} title="Forgot your password?" sub="Enter your email and we’ll send you a secure link to choose a new password." />
      {sent ? (
        <div className="mt-7 space-y-4">
          <FormNote>If an account exists for <b data-no-translate>{email.trim().toLowerCase()}</b>, a reset link is on its way. Check your inbox and spam folder.</FormNote>
          <Button variant="outline" size="lg" className="w-full" disabled={resendIn > 0 || busy} onClick={() => void send()}>{resendIn > 0 ? `Send again in ${mmss(resendIn)}` : 'Send the link again'}</Button>
        </div>
      ) : (
        <form onSubmit={send} className="mt-7 space-y-4" noValidate>
          <Field label="Email address" error={err}><Input type="email" value={email} onChange={(e) => { setEmail(e.target.value); setErr(''); }} invalid={!!err} autoComplete="email" placeholder="name@gmail.com" leading={<Mail size={16} />} autoFocus /></Field>
          <Button type="submit" size="lg" className="w-full" disabled={busy} icon={busy ? <Spin /> : undefined}>Send reset link</Button>
        </form>
      )}
      <div className="mt-7 rounded-xl bg-brand-cream/70 p-4 text-[13.5px] text-ink-soft">
        <p className="flex items-center gap-2 font-medium text-ink"><Smartphone size={15} className="text-navy-600" />Registered with your mobile number?</p>
        <p className="mt-1">You don’t need a password — <Link to="/login" className="font-semibold text-navy-800 underline">log in with a one-time code</Link>.</p>
        <p className="mt-2">Lost access to both? Call us at <b data-no-translate>{state.settings.phone}</b> with your Aadhaar for manual verification.</p>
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
