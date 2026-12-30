/** Second step of the login: the 6-digit code from the authenticator app. Shown only for accounts that set it up. */
import { useRef, useState } from 'react';
import { Loader2, Smartphone } from 'lucide-react';
import { Button, Field, Input } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { codeError, enterCode } from '@/lib/mfa';
import { AuthLayout } from '../AuthLayout';
import { FormError } from './authKit';

export function CodeStep() {
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const check = async (c: string) => {
    if (running.current) return;
    if (!/^\d{6}$/.test(c)) return setErr('Enter the 6 numbers shown in the app.');
    running.current = true; setBusy(true); setErr('');
    try { await enterCode(c); } // the store then loads the account and the page moves on by itself
    catch (e) { setErr(codeError(e)); setCode(''); setBusy(false); } finally { running.current = false; }
  };
  return (
    <AuthLayout>
      <div>
        <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gold-50 text-gold-700 ring-1 ring-gold-200"><Smartphone size={22} /></span>
        <h1 className="text-[2.1rem] leading-[1.05] text-ink">Enter your code</h1>
        <p className="mt-2 text-sm text-ink-soft">Open Google Authenticator (or your app) on your phone and type the 6 numbers shown for Lovewanshi.</p>
      </div>
      <form className="mt-7 space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); void check(code); }}>
        <Field label="6-digit code">
          <Input value={code} inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={7} placeholder="123456" className="text-center text-2xl tracking-[.35em] tabular-nums" invalid={!!err}
            onChange={(e) => { const c = e.target.value.replace(/\D/g, '').slice(0, 6); setCode(c); setErr(''); if (c.length === 6) void check(c); }} />
        </Field>
        <FormError text={err} />
        <Button type="submit" size="lg" className="w-full" disabled={busy} icon={busy ? <Loader2 size={16} className="animate-spin" /> : undefined}>Continue</Button>
      </form>
      <p className="mt-6 text-sm text-ink-faint">Lost your phone? Use the code from your second phone, or ask the person who looks after your website.</p>
      <button type="button" className="mt-3 min-h-11 text-sm font-medium text-navy-700 hover:underline" onClick={() => void supabase.auth.signOut({ scope: 'local' }) /* only this device: other devices stay signed in */}>Use another account</button>
    </AuthLayout>
  );
}
