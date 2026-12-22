import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, ShieldCheck } from 'lucide-react';
import { useStore } from '@/store/AppStore';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { Avatar, Badge, Button, Card, Field, Input } from '@/components/ui';
import { InfoRow } from '@/components/dashboard/modules/common';
import { LiveAccount } from './LiveAccount';

export function ProfilePage({ extra, details }: { extra?: ReactNode; details?: [string, ReactNode][] }) {
  const { live } = useStore();
  if (live) return <LiveAccount extra={extra} details={details} />;
  return <DemoProfile extra={extra} details={details} />;
}

function DemoProfile({ extra, details }: { extra?: ReactNode; details?: [string, ReactNode][] }) {
  const { state, actions } = useStore();
  const nav = useNavigate();
  const s = state.session!;
  const [name, setName] = useState(s.name);
  const [phone, setPhone] = useState(s.phone ?? '');
  const [email, setEmail] = useState(s.email ?? '');
  const [err, setErr] = useState('');
  return (
    <>
      <PageHeader title="My profile" sub="Personal information and account settings" />
      <div className="grid gap-5 xl:grid-cols-[1fr_1.3fr]">
        <Card>
          <div className="flex flex-col items-center text-center">
            <Avatar name={s.name} size={84} />
            <h2 className="mt-4 font-display text-xl font-semibold">{s.name}</h2>
            <Badge tone="gold" className="mt-2 capitalize">{s.role}</Badge>
            <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-faint"><ShieldCheck size={13} />Signed in via {s.method === 'demo' ? 'demo access' : s.method === 'google' ? 'Google (simulated)' : 'mobile OTP (simulated)'}</p>
          </div>
          {details && <div className="mt-6">{details.map(([k, v]) => <InfoRow key={k} label={k}>{v}</InfoRow>)}</div>}
          <Button variant="outline" className="mt-6 w-full text-red-600" icon={<LogOut size={15} />} onClick={() => { actions.logout(); nav('/login'); }}>Log out</Button>
        </Card>
        <div className="space-y-5">
          <Card title="Personal information">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name" error={err}><Input value={name} onChange={(e) => { setName(e.target.value); setErr(''); }} /></Field>
              <Field label="Mobile number"><Input value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
              <Field label="Email" className="sm:col-span-2"><Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></Field>
            </div>
            <div className="mt-5 flex justify-end"><Button variant="gold" onClick={() => { if (name.trim().length < 3) return setErr('Enter your full name'); actions.updateProfile({ name: name.trim(), phone, email: email || undefined }); }}>Save changes</Button></div>
          </Card>
          {extra}
        </div>
      </div>
    </>
  );
}
