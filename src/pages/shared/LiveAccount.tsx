/**
 * "My profile" for live accounts: personal details, profile photo, verified
 * email and mobile, password, connected Google account and sign-out options.
 * Every change goes through Supabase Auth so contact details stay verified.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { UserIdentity } from '@supabase/supabase-js';
import { BadgeCheck, Camera, KeyRound, Link2, Loader2, LogOut, Mail, MonitorSmartphone, ShieldAlert, Smartphone, Trash2, UserRound } from 'lucide-react';
import { useStore } from '@/store/AppStore';
import { supabase } from '@/lib/supabase';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { Avatar, Badge, Button, Card, Field, Input } from '@/components/ui';
import { InfoRow } from '@/components/dashboard/modules/common';
import { cn } from '@/lib/format';
import { uploadAvatar } from '@/pages/auth/live/LiveAuth';
import {
  CountrySelect, EMAIL_RE, FormError, FormNote, GoogleIcon, MIN_PASSWORD, OtpInput, PasswordInput, RESEND_SECONDS,
  callbackUrl, digitsOnly, e164, friendlyAuthError, mmss, passwordStrength, prettyPhone, rememberNext, useCountdown, validPhone,
} from '@/pages/auth/live/authKit';

const Spin = () => <Loader2 size={15} className="animate-spin" />;
const Verified = ({ ok }: { ok?: boolean }) => ok
  ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700"><BadgeCheck size={12} />Verified</span>
  : <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700"><ShieldAlert size={12} />Not verified</span>;

export function LiveAccount({ details, extra }: { details?: [string, ReactNode][]; extra?: ReactNode }) {
  const { state, actions, toast, reload } = useStore();
  const nav = useNavigate();
  const loc = useLocation();
  const s = state.session!;
  const [identities, setIdentities] = useState<UserIdentity[]>([]);
  const [authEmail, setAuthEmail] = useState<string | null>(null);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);

  const loadAuth = useCallback(async () => {
    const { data } = await supabase.auth.getUser();
    setAuthEmail(data.user?.email ?? null);
    setPendingEmail((data.user as { new_email?: string } | null)?.new_email ?? null);
    const ids = await supabase.auth.getUserIdentities();
    setIdentities(ids.data?.identities ?? []);
  }, []);
  useEffect(() => { void loadAuth(); }, [loadAuth]);

  const hasEmailLogin = identities.some((i) => i.provider === 'email');
  const google = identities.find((i) => i.provider === 'google');
  const methods = identities.map((i) => (i.provider === 'email' ? 'Email' : i.provider === 'phone' ? 'Mobile OTP' : i.provider === 'google' ? 'Google' : i.provider));

  /* ---------- personal details ---------- */
  const [name, setName] = useState(s.name === 'New Customer' ? '' : s.name);
  const [dob, setDob] = useState(s.dateOfBirth ?? '');
  const [detailsErr, setDetailsErr] = useState('');
  const [savingDetails, setSavingDetails] = useState(false);
  const saveDetails = async () => {
    if (name.trim().length < 3) return setDetailsErr('Please enter your full name (at least 3 letters).');
    setSavingDetails(true); setDetailsErr('');
    const { data } = await supabase.auth.getUser();
    const { error } = await supabase.from('profiles').update({ full_name: name.trim().replace(/\s+/g, ' '), date_of_birth: dob || null }).eq('id', data.user!.id);
    if (!error) await supabase.auth.updateUser({ data: { full_name: name.trim() } });
    setSavingDetails(false);
    if (error) return setDetailsErr(friendlyAuthError(error));
    await reload(); toast('Your details have been saved');
  };

  /* ---------- photo ---------- */
  const [photoBusy, setPhotoBusy] = useState(false);
  const changePhoto = async (f?: File) => {
    if (!f) return;
    setPhotoBusy(true);
    try { await uploadAvatar(f); await reload(); toast('Profile photo updated'); } catch (e) { toast(friendlyAuthError(e), 'error'); }
    setPhotoBusy(false);
  };
  const removePhoto = async () => {
    setPhotoBusy(true);
    const { data } = await supabase.auth.getUser();
    const { error } = await supabase.from('profiles').update({ avatar_url: null }).eq('id', data.user!.id);
    setPhotoBusy(false);
    if (error) return toast(friendlyAuthError(error), 'error');
    await reload(); toast('Profile photo removed');
  };

  /* ---------- email ---------- */
  const [emailOpen, setEmailOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailErr, setEmailErr] = useState('');
  const [emailNote, setEmailNote] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);
  const changeEmail = async () => {
    const addr = newEmail.trim().toLowerCase();
    if (!EMAIL_RE.test(addr)) return setEmailErr('Please enter a valid email address.');
    if (addr === authEmail) return setEmailErr('That is already your email address.');
    setEmailBusy(true); setEmailErr('');
    const { error } = await supabase.auth.updateUser({ email: addr }, { emailRedirectTo: callbackUrl() });
    setEmailBusy(false);
    if (error) return setEmailErr(friendlyAuthError(error));
    rememberNext(loc.pathname);
    setEmailNote(authEmail
      ? `We’ve sent confirmation links to ${authEmail} and ${addr}. Your email changes once you confirm.`
      : `We’ve sent a confirmation link to ${addr}. Open it to add this email to your account.`);
    setEmailOpen(false); setNewEmail(''); void loadAuth();
  };

  /* ---------- phone ---------- */
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [dial, setDial] = useState('91');
  const [newPhone, setNewPhone] = useState('');
  const [phoneCodeSent, setPhoneCodeSent] = useState(false);
  const [phoneCode, setPhoneCode] = useState('');
  const [phoneErr, setPhoneErr] = useState('');
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [phoneRound, setPhoneRound] = useState(0);
  const phoneResendIn = useCountdown(RESEND_SECONDS, phoneRound);
  const sendPhoneCode = async () => {
    const d = digitsOnly(newPhone);
    if (!validPhone(dial, d)) return setPhoneErr(dial === '91' ? 'Please enter a valid 10-digit Indian mobile number.' : 'Please enter a valid mobile number.');
    setPhoneBusy(true); setPhoneErr('');
    const { error } = await supabase.auth.updateUser({ phone: e164(dial, d) });
    setPhoneBusy(false);
    if (error) return setPhoneErr(friendlyAuthError(error));
    setPhoneCodeSent(true); setPhoneRound((r) => r + 1); setPhoneCode('');
  };
  const verifyPhone = async (code = phoneCode) => {
    if (!/^\d{6}$/.test(code)) return setPhoneErr('Please enter all 6 digits.');
    setPhoneBusy(true); setPhoneErr('');
    const { error } = await supabase.auth.verifyOtp({ phone: e164(dial, digitsOnly(newPhone)), token: code, type: 'phone_change' });
    setPhoneBusy(false);
    if (error) { setPhoneCode(''); return setPhoneErr(friendlyAuthError(error)); }
    setPhoneOpen(false); setPhoneCodeSent(false); setNewPhone('');
    await reload(); void loadAuth(); toast('Mobile number verified and saved');
  };

  /* ---------- password ---------- */
  const [pwOpen, setPwOpen] = useState(false);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [nonce, setNonce] = useState('');
  const [needNonce, setNeedNonce] = useState(false);
  const [pwErr, setPwErr] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const savePassword = async () => {
    if (pw.length < MIN_PASSWORD) return setPwErr(`Use at least ${MIN_PASSWORD} characters.`);
    if (passwordStrength(pw).score < 2) return setPwErr('Add capital letters, numbers or symbols to make it stronger.');
    if (pw !== pw2) return setPwErr('The passwords do not match.');
    setPwBusy(true); setPwErr('');
    const { error } = await supabase.auth.updateUser(needNonce ? { password: pw, nonce } : { password: pw });
    if (error && /reauthentication/i.test(error.message) && !needNonce) {
      const r = await supabase.auth.reauthenticate();
      setPwBusy(false);
      if (r.error) return setPwErr(friendlyAuthError(r.error));
      setNeedNonce(true);
      return setPwErr('For your security we’ve sent a code to your email / mobile. Enter it below and save again.');
    }
    setPwBusy(false);
    if (error) return setPwErr(friendlyAuthError(error));
    setPwOpen(false); setPw(''); setPw2(''); setNonce(''); setNeedNonce(false);
    toast(hasEmailLogin ? 'Password changed' : 'Password set — you can now log in with your email and password');
    void loadAuth();
  };

  /* ---------- Google ---------- */
  const [linkErr, setLinkErr] = useState('');
  const connectGoogle = async () => {
    setLinkErr('');
    rememberNext(loc.pathname);
    const { error } = await supabase.auth.linkIdentity({ provider: 'google', options: { redirectTo: callbackUrl() } });
    if (error) setLinkErr(friendlyAuthError(error));
  };
  const disconnectGoogle = async () => {
    if (!google) return;
    if (identities.length < 2) return setLinkErr('Add another way to sign in (mobile or email) before disconnecting Google.');
    const { error } = await supabase.auth.unlinkIdentity(google);
    if (error) return setLinkErr(friendlyAuthError(error));
    toast('Google account disconnected'); void loadAuth();
  };

  const signOutEverywhere = async () => {
    await supabase.auth.signOut({ scope: 'global' });
    actions.logout(); nav('/login');
  };

  return (
    <>
      <PageHeader title="My profile" sub="Your personal details, sign-in methods and security" />
      <div className="grid gap-5 xl:grid-cols-[1fr_1.4fr]">
        {/* ---------- identity card ---------- */}
        <div className="space-y-5">
          <Card>
            <div className="flex flex-col items-center text-center">
              <div className="relative">
                <Avatar name={s.name} size={96} src={s.avatarUrl} />
                <label className={cn('absolute -bottom-1 -right-1 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-navy-900 text-white shadow-card ring-2 ring-white', photoBusy && 'pointer-events-none opacity-60')} aria-label="Change profile photo" title="Change photo">
                  {photoBusy ? <Spin /> : <Camera size={16} />}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => void changePhoto(e.target.files?.[0])} />
                </label>
              </div>
              {s.avatarUrl && <button type="button" onClick={() => void removePhoto()} className="mt-2 inline-flex items-center gap-1 text-[12px] text-ink-soft hover:text-red-600"><Trash2 size={12} />Remove photo</button>}
              <h2 className="mt-3 text-[22px] text-ink">{s.name}</h2>
              <Badge tone="gold" className="mt-2 capitalize">{s.role}</Badge>
              <p className="mt-3 text-[12.5px] text-ink-faint">Signs in with: <b className="text-ink-soft">{methods.join(' · ') || '—'}</b></p>
            </div>
            {details && <div className="mt-6">{details.map(([k, v]) => <InfoRow key={k} label={k}>{v}</InfoRow>)}</div>}
          </Card>
          <Card title="Sessions">
            <p className="text-[13.5px] text-ink-soft">Signed in on a shared or lost phone? Log out everywhere to end every session.</p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <Button variant="outline" icon={<LogOut size={15} />} onClick={() => { actions.logout(); nav('/login'); }}>Log out</Button>
              <Button variant="outline" className="text-red-600" icon={<MonitorSmartphone size={15} />} onClick={() => void signOutEverywhere()}>Log out of all devices</Button>
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          {/* ---------- personal details ---------- */}
          <Card title="Personal information">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name" error={detailsErr}><Input value={name} onChange={(e) => { setName(e.target.value); setDetailsErr(''); }} autoComplete="name" leading={<UserRound size={16} />} /></Field>
              <Field label="Date of birth"><Input type="date" value={dob} onChange={(e) => setDob(e.target.value)} max={new Date().toISOString().slice(0, 10)} /></Field>
            </div>
            <div className="mt-5 flex justify-end"><Button variant="gold" disabled={savingDetails} icon={savingDetails ? <Spin /> : undefined} onClick={() => void saveDetails()}>Save changes</Button></div>
          </Card>

          {/* ---------- contact & sign-in ---------- */}
          <Card title="Email & mobile" subtitle="Used to sign in and to send you updates. Changes are confirmed with a code or link.">
            <div className="divide-y divide-line">
              <div className="py-3 first:pt-0">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-navy-50 text-navy-700"><Mail size={17} /></span>
                    <div className="min-w-0"><p className="text-[12px] text-ink-faint">Email</p><p className="truncate text-[14.5px] text-ink" data-no-translate>{authEmail ?? 'Not added'}</p></div>
                    {authEmail && <Verified ok={s.emailVerified} />}
                  </div>
                  <Button size="sm" variant="outline" onClick={() => { setEmailOpen((o) => !o); setEmailErr(''); }}>{authEmail ? 'Change' : 'Add email'}</Button>
                </div>
                {pendingEmail && <p className="mt-2 text-[12.5px] text-amber-700">Waiting for you to confirm <b data-no-translate>{pendingEmail}</b> — check that inbox.</p>}
                {emailNote && <div className="mt-3"><FormNote>{emailNote}</FormNote></div>}
                {emailOpen && (
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <Input type="email" value={newEmail} onChange={(e) => { setNewEmail(e.target.value); setEmailErr(''); }} placeholder="new-email@gmail.com" autoComplete="email" invalid={!!emailErr} className="flex-1" />
                    <Button disabled={emailBusy} icon={emailBusy ? <Spin /> : undefined} onClick={() => void changeEmail()}>Send confirmation</Button>
                  </div>
                )}
                {emailOpen && <div className="mt-2"><FormError text={emailErr} /></div>}
              </div>

              <div className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-navy-50 text-navy-700"><Smartphone size={17} /></span>
                    <div className="min-w-0"><p className="text-[12px] text-ink-faint">Mobile number</p><p className="truncate text-[14.5px] text-ink" data-no-translate>{s.phone ? (s.phone.startsWith('+') ? s.phone : prettyPhone('91', s.phone)) : 'Not added'}</p></div>
                    {s.phone && <Verified ok={s.phoneVerified} />}
                  </div>
                  <Button size="sm" variant="outline" onClick={() => { setPhoneOpen((o) => !o); setPhoneErr(''); setPhoneCodeSent(false); }}>{s.phone && s.phoneVerified ? 'Change' : s.phone ? 'Verify' : 'Add mobile'}</Button>
                </div>
                {phoneOpen && !phoneCodeSent && (
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <div className="flex flex-1 gap-2"><CountrySelect value={dial} onChange={setDial} /><Input value={newPhone} onChange={(e) => { setNewPhone(e.target.value.replace(/[^\d\s]/g, '')); setPhoneErr(''); }} inputMode="tel" placeholder={s.phone && !s.phone.startsWith('+') ? s.phone : '98XXX XXXXX'} className="min-w-0 flex-1" invalid={!!phoneErr} /></div>
                    <Button disabled={phoneBusy} icon={phoneBusy ? <Spin /> : undefined} onClick={() => void sendPhoneCode()}>Send code</Button>
                  </div>
                )}
                {phoneOpen && phoneCodeSent && (
                  <div className="mt-3 space-y-3 rounded-xl bg-brand-ivory p-3">
                    <p className="text-[13px] text-ink-soft">Enter the code sent to <b className="text-ink" data-no-translate>{prettyPhone(dial, digitsOnly(newPhone))}</b></p>
                    <OtpInput value={phoneCode} disabled={phoneBusy} invalid={!!phoneErr} onChange={(v) => { setPhoneCode(v); setPhoneErr(''); if (v.length === 6) void verifyPhone(v); }} />
                    <div className="flex items-center justify-between text-[12.5px]">
                      <button type="button" onClick={() => setPhoneCodeSent(false)} className="text-navy-700 underline">Change number</button>
                      {phoneResendIn > 0 ? <span className="text-ink-soft">Resend in {mmss(phoneResendIn)}</span> : <button type="button" onClick={() => void sendPhoneCode()} className="font-semibold text-navy-800 underline">Resend code</button>}
                    </div>
                  </div>
                )}
                {phoneOpen && <div className="mt-2"><FormError text={phoneErr} /></div>}
              </div>
            </div>
          </Card>

          {/* ---------- password ---------- */}
          <Card title="Password" subtitle={hasEmailLogin ? 'Used with your email address' : authEmail ? 'Set a password to also log in with your email' : 'Add an email first to use a password — mobile accounts log in with a one-time code'}>
            {!pwOpen ? (
              <Button variant="outline" icon={<KeyRound size={15} />} disabled={!authEmail} onClick={() => setPwOpen(true)}>{hasEmailLogin ? 'Change password' : 'Set a password'}</Button>
            ) : (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="New password"><PasswordInput value={pw} onChange={(v) => { setPw(v); setPwErr(''); }} autoComplete="new-password" showMeter /></Field>
                  <Field label="Confirm new password"><PasswordInput value={pw2} onChange={(v) => { setPw2(v); setPwErr(''); }} autoComplete="new-password" /></Field>
                </div>
                {needNonce && <Field label="Security code"><Input value={nonce} onChange={(e) => setNonce(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" placeholder="6-digit code" /></Field>}
                <FormError text={pwErr} />
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" onClick={() => { setPwOpen(false); setPw(''); setPw2(''); setPwErr(''); setNeedNonce(false); }}>Cancel</Button>
                  <Button variant="gold" disabled={pwBusy} icon={pwBusy ? <Spin /> : undefined} onClick={() => void savePassword()}>Save password</Button>
                </div>
              </div>
            )}
          </Card>

          {/* ---------- connected accounts ---------- */}
          <Card title="Connected accounts" subtitle="Sign in faster with Google">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-white"><GoogleIcon /></span>
                <div><p className="text-[14.5px] text-ink">Google</p><p className="text-[12.5px] text-ink-faint" data-no-translate>{google ? (google.identity_data?.email as string | undefined) ?? 'Connected' : 'Not connected'}</p></div>
              </div>
              {google
                ? <Button size="sm" variant="outline" onClick={() => void disconnectGoogle()}>Disconnect</Button>
                : <Button size="sm" variant="outline" icon={<Link2 size={14} />} onClick={() => void connectGoogle()}>Connect Google</Button>}
            </div>
            {linkErr && <div className="mt-3"><FormError text={linkErr} /></div>}
          </Card>
          {extra}
        </div>
      </div>
    </>
  );
}
