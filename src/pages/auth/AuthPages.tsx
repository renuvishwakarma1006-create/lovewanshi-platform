import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthCallback, CompleteProfile, LiveLogin, LiveRecover, LiveResetPassword, LiveSignup, StaffLogin as LiveStaffLogin } from './live/LiveAuth';
import { Building2, Briefcase, KeyRound, Landmark, Loader2, Phone, ShieldCheck, User, UserCog } from 'lucide-react';
import { AuthLayout, GoogleIcon } from './AuthLayout';
import { Button, DemoNote, Field, Input, Modal } from '@/components/ui';
import { useI18n } from '@/i18n/I18nProvider';
import { DEMO_IDENTITIES, useStore } from '@/store/AppStore';
import { isValidMobile, uid, cn, fmtPhone } from '@/lib/format';
import { isLive, switchMode } from '@/lib/mode';
import type { Role } from '@/types';

const DEMO_OTP = '123456';

function Divider({ text = 'or' }: { text?: string }) {
  return <div className="my-6 flex items-center gap-3 text-xs uppercase tracking-wider text-ink-faint"><span className="h-px flex-1 bg-[#e4e7ee]" />{text}<span className="h-px flex-1 bg-[#e4e7ee]" /></div>;
}

function GoogleButton({ onPick }: { onPick: (name: string, email: string) => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const accounts = [['Mohan Lal Patel', 'mohan.patel@example.com'], ['Demo Customer', 'demo.customer@example.com']];
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn btn-lg btn-outline w-full"><GoogleIcon />{t('auth.google')}</button>
      <Modal open={open} onClose={() => setOpen(false)} size="sm" title="Choose an account" subtitle="Simulated Google sign-in (demo)">
        <div className="space-y-2">
          {accounts.map(([n, e]) => (
            <button key={e} onClick={() => { setOpen(false); onPick(n, e); }} className="flex w-full items-center gap-3 rounded-xl border border-[#e4e7ee] p-3 text-left hover:border-navy-300 hover:bg-navy-50">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-navy-100 text-sm font-semibold text-navy-700">{n[0]}</span>
              <span><span className="block text-sm font-semibold">{n}</span><span className="text-xs text-ink-faint">{e}</span></span>
            </button>
          ))}
          <p className="pt-2 text-center text-[11px] text-ink-faint">Real Google OAuth will be connected in Phase 2.</p>
        </div>
      </Modal>
    </>
  );
}

function StaffAccess() {
  const { t } = useI18n();
  const { actions } = useStore();
  const nav = useNavigate();
  const roles: [Role, typeof User, string][] = [['owner', Building2, 'Full business visibility'], ['manager', UserCog, 'Vikram · team of 3'], ['employee', Briefcase, 'Amit · follow-ups'], ['bank', Landmark, 'SBI partner portal'], ['customer', User, 'Mohan Lal Patel']];
  return (
    <div className="mt-8 rounded-2xl border border-[#e4e7ee] bg-[#f8f9fb] p-4">
      <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-faint"><ShieldCheck size={14} />{t('auth.staff')}</p>
      <p className="-mt-1 mb-3 text-[11px] text-ink-faint">You are in demo mode with sample data. <button onClick={() => switchMode('live', '/login')} className="font-semibold text-navy-700 underline">Go to the live site</button></p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {roles.map(([r, I, d]) => (
          <button key={r} onClick={() => { actions.login(DEMO_IDENTITIES[r]); nav(`/app/${r}`); }} className="group rounded-xl border border-[#e4e7ee] bg-white p-2.5 text-left transition hover:border-gold-400 hover:shadow-card">
            <I size={16} className="text-navy-600 group-hover:text-gold-600" />
            <p className="mt-1.5 text-[13px] font-semibold">{t(`role.${r}` as 'role.owner')}</p>
            <p className="truncate text-[10.5px] text-ink-faint">{d}</p>
          </button>
        ))}
      </div>
    </div>
  );
}

function useFinishLogin() {
  const { state, actions } = useStore();
  const nav = useNavigate();
  const loc = useLocation();
  const from = (loc.state as { from?: string } | null)?.from;
  return (opts: { phone?: string; name?: string; email?: string; method: 'otp' | 'google' }) => {
    const digits = opts.phone?.replace(/\D/g, '').slice(-10);
    const existing = digits ? state.customers.find((c) => c.phone.replace(/\D/g, '').slice(-10) === digits) : opts.email === 'mohan.patel@example.com' ? state.customers.find((c) => c.id === 'c2') : undefined;
    if (existing) actions.login({ role: 'customer', userId: existing.id, name: existing.name, phone: existing.phone, email: existing.email ?? opts.email, method: opts.method });
    else actions.login({ role: 'customer', userId: uid('c'), name: opts.name || 'New Customer', phone: digits ? fmtPhone(digits) : '', email: opts.email, method: opts.method });
    nav(from && from.startsWith('/app/customer') ? from : '/app/customer', { replace: true });
  };
}

function DemoLogin() {
  const { t } = useI18n();
  const nav = useNavigate();
  const loc = useLocation();
  const finish = useFinishLogin();
  const [phone, setPhone] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidMobile(phone)) return setErr(t('form.mobileInvalid'));
    setLoading(true);
    setTimeout(() => nav('/verify', { state: { phone, mode: 'login', from: (loc.state as { from?: string } | null)?.from } }), 600);
  };
  return (
    <AuthLayout>
      <h1 className="font-editorial text-[40px] leading-none">{t('auth.welcome')}</h1>
      <p className="mt-2 text-sm text-ink-soft">Log in with your mobile number to manage enquiries, finance and service.</p>
      <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
        <Field label={t('common.mobile')} error={err}>
          <Input value={phone} onChange={(e) => { setPhone(e.target.value.replace(/\D/g, '')); setErr(''); }} invalid={!!err} inputMode="numeric" maxLength={10} placeholder="98XXX XXXXX" leading={<span className="text-xs font-semibold">+91</span>} autoFocus />
        </Field>
        <Button type="submit" size="lg" className="w-full" disabled={loading} icon={loading ? <Loader2 size={16} className="animate-spin" /> : <Phone size={16} />}>{t('auth.sendOtp')}</Button>
      </form>
      <Divider />
      <GoogleButton onPick={(name, email) => finish({ name, email, method: 'google' })} />
      <div className="mt-6 flex items-center justify-between text-sm">
        <Link to="/recover" className="font-medium text-ink-soft hover:text-ink">{t('auth.trouble')}</Link>
        <span className="text-ink-soft">{t('auth.noAccount')} <Link to="/signup" className="font-semibold text-navy-900 underline-offset-2 hover:underline">Sign up</Link></span>
      </div>
      <StaffAccess />
    </AuthLayout>
  );
}

function DemoSignup() {
  const { t } = useI18n();
  const nav = useNavigate();
  const finish = useFinishLogin();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [agree, setAgree] = useState(true);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (name.trim().length < 3) er.name = 'Please enter your full name';
    if (!isValidMobile(phone)) er.phone = t('form.mobileInvalid');
    if (!agree) er.agree = 'Please accept the terms to continue';
    setErrs(er);
    if (Object.keys(er).length) return;
    nav('/verify', { state: { phone, name, mode: 'signup' } });
  };
  return (
    <AuthLayout>
      <h1 className="font-editorial text-[40px] leading-none">{t('auth.create')}</h1>
      <p className="mt-2 text-sm text-ink-soft">It takes less than a minute. We’ll verify your number with an OTP.</p>
      <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
        <Field label={t('common.name')} error={errs.name}><Input value={name} onChange={(e) => setName(e.target.value)} invalid={!!errs.name} placeholder="e.g. Ramesh Patel" autoComplete="name" /></Field>
        <Field label={t('common.mobile')} error={errs.phone}><Input value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} invalid={!!errs.phone} inputMode="numeric" maxLength={10} placeholder="98XXX XXXXX" leading={<span className="text-xs font-semibold">+91</span>} /></Field>
        <label className="flex items-start gap-2.5 text-sm text-ink-soft"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#0f0f0f]" />I agree to be contacted by Lovewanshi about my enquiries via call, SMS or WhatsApp.</label>
        {errs.agree && <p className="text-xs text-red-600">{errs.agree}</p>}
        <Button type="submit" size="lg" className="w-full" icon={<Phone size={16} />}>{t('auth.sendOtp')}</Button>
      </form>
      <Divider />
      <GoogleButton onPick={(n, e) => finish({ name: n, email: e, method: 'google' })} />
      <p className="mt-6 text-center text-sm text-ink-soft">{t('auth.haveAccount')} <Link to="/login" className="font-semibold text-navy-900 hover:underline">Log in</Link></p>
    </AuthLayout>
  );
}

function DemoVerifyOtp() {
  const { t } = useI18n();
  const nav = useNavigate();
  const loc = useLocation();
  const st = (loc.state ?? {}) as { phone?: string; name?: string; mode?: string };
  const finish = useFinishLogin();
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [err, setErr] = useState('');
  const [timer, setTimer] = useState(30);
  const [loading, setLoading] = useState(false);
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const { toast } = useStore();
  useEffect(() => { if (!st.phone) nav('/login', { replace: true }); }, [st.phone, nav]);
  useEffect(() => { const i = setInterval(() => setTimer((x) => (x > 0 ? x - 1 : 0)), 1000); return () => clearInterval(i); }, []);
  const setAt = (i: number, v: string) => {
    const d = v.replace(/\D/g, '');
    if (d.length > 1) { const arr = d.slice(0, 6).split(''); setDigits([...arr, ...Array(6 - arr.length).fill('')]); refs.current[Math.min(5, arr.length)]?.focus(); return; }
    const next = [...digits]; next[i] = d; setDigits(next); setErr('');
    if (d && i < 5) refs.current[i + 1]?.focus();
  };
  const verify = (e?: React.FormEvent) => {
    e?.preventDefault();
    const code = digits.join('');
    if (code.length < 6) return setErr('Enter the 6-digit code');
    if (code !== DEMO_OTP) return setErr('Incorrect code. Use the demo code 123456.');
    setLoading(true);
    setTimeout(() => finish({ phone: st.phone, name: st.name, method: 'otp' }), 500);
  };
  return (
    <AuthLayout>
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gold-50 text-gold-600"><KeyRound size={22} /></span>
      <h1 className="mt-5 font-editorial text-[40px] leading-none">Verify your number</h1>
      <p className="mt-2 text-sm text-ink-soft">{t('auth.otpSent')} <b className="text-ink">{fmtPhone(st.phone ?? '')}</b> · <Link to={st.mode === 'signup' ? '/signup' : '/login'} className="font-medium text-navy-700 underline">Change</Link></p>
      <DemoNote className="mt-5">Demo mode: no SMS is sent. Use OTP <b className="font-mono">123456</b>.</DemoNote>
      <form onSubmit={verify} className="mt-6" noValidate>
        <div className="flex justify-between gap-2" onPaste={(e) => { e.preventDefault(); setAt(0, e.clipboardData.getData('text')); }}>
          {digits.map((d, i) => (
            <input key={i} ref={(el) => { refs.current[i] = el; }} value={d} onChange={(e) => setAt(i, e.target.value)} onKeyDown={(e) => { if (e.key === 'Backspace' && !d && i > 0) refs.current[i - 1]?.focus(); }}
              inputMode="numeric" maxLength={6} aria-label={`Digit ${i + 1}`} autoFocus={i === 0}
              className={cn('h-14 w-full rounded-xl border text-center font-display text-2xl font-semibold transition focus:outline-none focus:ring-4', err ? 'border-red-400 focus:ring-red-100' : 'border-[#dfe3ea] focus:border-gold-400 focus:ring-gold-100')} />
          ))}
        </div>
        {err && <p role="alert" className="mt-2 text-xs text-red-600">{err}</p>}
        <Button type="submit" size="lg" className="mt-6 w-full" disabled={loading} icon={loading ? <Loader2 size={16} className="animate-spin" /> : undefined}>{t('auth.verify')}</Button>
      </form>
      <p className="mt-5 text-center text-sm text-ink-soft">
        {timer > 0 ? <>Resend code in <b>0:{String(timer).padStart(2, '0')}</b></> : <button onClick={() => { setTimer(30); toast('A new demo code has been “sent” — still 123456', 'info'); }} className="font-semibold text-navy-900 hover:underline">{t('auth.resend')}</button>}
      </p>
    </AuthLayout>
  );
}

function DemoRecover() {
  const nav = useNavigate();
  const [value, setValue] = useState('');
  const [err, setErr] = useState('');
  const [sent, setSent] = useState(false);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const isEmail = /^\S+@\S+\.\S+$/.test(value);
    if (!isEmail && !isValidMobile(value)) return setErr('Enter a registered mobile number or email address');
    setSent(true);
  };
  return (
    <AuthLayout>
      <h1 className="font-editorial text-[40px] leading-none">Recover access</h1>
      <p className="mt-2 text-sm text-ink-soft">Lost access to your number or Google account? Enter your registered mobile number or email and we’ll help you sign in again.</p>
      {sent ? (
        <div className="mt-8 space-y-4">
          <DemoNote>Demo: a recovery OTP would be sent to <b>{value}</b>. Continue to verify with code <b className="font-mono">123456</b>.</DemoNote>
          <Button size="lg" className="w-full" onClick={() => nav('/verify', { state: { phone: /^\d+$/.test(value) ? value : '9826041537', mode: 'login' } })}>Continue to verification</Button>
          <p className="text-center text-sm text-ink-soft">Still stuck? Call us at <b>+91 90000 12345</b> with your Aadhaar for manual verification.</p>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
          <Field label="Mobile number or email" error={err}><Input value={value} onChange={(e) => { setValue(e.target.value.trim()); setErr(''); }} invalid={!!err} placeholder="98XXX XXXXX or you@example.com" /></Field>
          <Button type="submit" size="lg" className="w-full">Send recovery code</Button>
        </form>
      )}
      <p className="mt-6 text-center text-sm text-ink-soft"><Link to="/login" className="font-semibold text-navy-900 hover:underline">Back to login</Link></p>
    </AuthLayout>
  );
}


// Live mode (Supabase Auth) lives in ./live/LiveAuth.tsx

export const Login = () => (isLive ? <LiveLogin /> : <DemoLogin />);
export const Signup = () => (isLive ? <LiveSignup /> : <DemoSignup />);
/** Staff ID sign-in (live only; the demo picks a role on the login page). */
export const StaffLogin = () => (isLive ? <LiveStaffLogin /> : <Navigate to="/login" replace />);
/** Live OTP entry now happens inside the login/sign-up pages; old /verify links go to login. */
export const VerifyOtp = () => (isLive ? <Navigate to="/login" replace /> : <DemoVerifyOtp />);
export const Recover = () => (isLive ? <LiveRecover /> : <DemoRecover />);
export const ResetPassword = () => (isLive ? <LiveResetPassword /> : <Navigate to="/login" replace />);
export { AuthCallback, CompleteProfile };

/**
 * One-click demo: /demo opens the owner dashboard with sample data (or /demo/manager, /demo/employee, /demo/bank, /demo/customer).
 * It switches this browser to demo mode — nothing touches the live database. "Go to the live site" on the demo login switches back.
 */
export function DemoEntry() {
  const { pathname } = useLocation();
  const nav = useNavigate();
  const { actions } = useStore();
  const asked = pathname.split('/')[2] as Role | undefined;
  const role: Role = asked && asked in DEMO_IDENTITIES ? asked : 'owner';
  useEffect(() => {
    if (isLive) { switchMode('demo', pathname); return; }
    actions.login(DEMO_IDENTITIES[role]);
    nav(`/app/${role}`, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="flex min-h-[60vh] items-center justify-center gap-2 text-ink-faint"><Loader2 className="animate-spin" size={22} />Opening the demo…</div>;
}
