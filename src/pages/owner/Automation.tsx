/**
 * Owner → Automation: health of the n8n automations and the test/live switch.
 * Everything here is read from Supabase (owner-only RLS); n8n reports into it.
 */
import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Copy, KeyRound, Mail, MessageCircle, RefreshCw, ShieldCheck, Workflow, Bell } from 'lucide-react';
import { Badge, Button, Card, Field, InfoNote, Input, Modal, StatCard } from '@/components/ui';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { TableWrap } from '@/components/dashboard/modules/common';
import { ErrorBlock, LoadingBlock } from '@/components/service/ServiceUi';
import { useAsync } from '@/services/serviceCentre';
import { useStore } from '@/store/AppStore';
import { publicError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { fmtDateTime } from '@/lib/date';

const WORKFLOWS = ['Master Event Router', 'Customer Follow-up Reminders', 'Daily Employee Performance Reports', 'RC Limit Alerts', 'WhatsApp Notifications', 'Email Notifications', 'Automation Error Monitor'];
type Settings = { mode: 'test' | 'in_app' | 'live'; n8n_webhook_url: string | null; site_url: string; test_phone: string | null; test_email: string | null; secret_set_at: string | null; updated_at: string };
type Health = {
  events_pending: number; events_failed: number; deliveries: Record<string, number>; reminders_pending: number; whatsapp_enabled: boolean; secret_set: boolean;
  workflows: { workflow: string; last_success: string | null; last_error: string | null; last_error_text: string | null; runs_24h: number; errors_24h: number }[];
};
type Delivery = { id: string; created_at: string; workflow: string; channel: string; recipient_role: string; recipient_ref: string | null; template: string | null; subject: string | null; status: string; error: string | null; is_test: boolean };
type Ev = { id: string; created_at: string; event_type: string; status: string; attempts: number; last_error: string | null };

async function load() {
  const [s, h, d, e] = await Promise.all([
    supabase.from('automation_settings').select('mode, n8n_webhook_url, site_url, test_phone, test_email, secret_set_at, updated_at').maybeSingle(),
    supabase.rpc('automation_health'),
    supabase.from('automation_deliveries').select('id, created_at, workflow, channel, recipient_role, recipient_ref, template, subject, status, error, is_test').order('created_at', { ascending: false }).limit(60),
    supabase.from('automation_events').select('id, created_at, event_type, status, attempts, last_error').neq('status', 'sent').order('created_at', { ascending: false }).limit(30),
  ]);
  for (const r of [s, h, d, e]) if (r.error) throw r.error;
  return { settings: s.data as Settings, health: h.data as Health, deliveries: (d.data ?? []) as Delivery[], events: (e.data ?? []) as Ev[] };
}

const tone = (s: string) => (s === 'sent' || s === 'delivered' ? 'green' : s === 'failed' ? 'red' : s === 'test' ? 'navy' : s === 'skipped' ? 'gray' : 'amber') as 'green' | 'red' | 'navy' | 'gray' | 'amber';
const count = (h: Health, ch: string, ...st: string[]) => st.reduce((a, s) => a + (h.deliveries[`${ch}:${s}`] ?? 0), 0);

export default function OwnerAutomation() {
  const { toast } = useStore();
  const data = useAsync(load, []);
  const [form, setForm] = useState<Partial<Settings> | null>(null);
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'failed' | 'pending'>('all');
  if (data.loading) return <LoadingBlock />;
  if (data.error || !data.data) return <ErrorBlock message={data.error} onRetry={data.reload} />;
  const { settings: s, health: h, deliveries, events } = data.data;
  const f = form ?? s;

  const save = async (patch: Partial<Settings>) => {
    setBusy(true);
    const { error } = await supabase.from('automation_settings').update(patch).eq('id', true);
    setBusy(false);
    if (error) { toast(error.message.includes('check') ? 'Please check the values (phone: digits only, URLs must start with https://).' : error.message, 'error'); return false; }
    toast('Automation settings saved'); setForm(null); await data.reload(); return true;
  };
  const MODE_CONFIRM: Record<Settings['mode'], string> = {
    test: 'Switch to TEST mode?\n\nNothing will be sent to real people. Messages are only recorded (and copied to your own test phone/email if set).',
    in_app: 'Switch to IN-APP ONLY?\n\nStaff, managers, the owner and finance-partner staff will receive real notifications inside the website (bell icon). No email or WhatsApp is sent to anyone.',
    live: 'Switch everything LIVE?\n\nReal WhatsApp messages and emails will go to customers, staff and finance partners. Only do this after Gmail and WhatsApp are connected and the message templates are approved.',
  };
  const setMode = async (mode: Settings['mode']) => {
    if (mode === s.mode || !window.confirm(MODE_CONFIRM[mode])) return;
    await save({ mode });
  };
  const newKey = async () => {
    if (s.secret_set_at && !window.confirm('Create a new connection key? The old key stops working immediately, so n8n must be updated with the new one.')) return;
    setBusy(true);
    const { data: k, error } = await supabase.rpc('automation_rotate_secret');
    setBusy(false);
    if (error) { toast(publicError(error), 'error'); return; }
    setKey(k as string); void data.reload();
  };

  const wfRows = WORKFLOWS.map((name) => ({ name, ...(h.workflows.find((w) => w.workflow === name) ?? null) }));
  const shown = deliveries.filter((d) => filter === 'all' || (filter === 'failed' ? d.status === 'failed' : d.status === 'queued'));

  return (
    <>
      <PageHeader title="Automation" sub="WhatsApp, email and in-app automations run by n8n — health, delivery status and settings"
        actions={<Button variant="outline" icon={<RefreshCw size={15} />} onClick={() => void data.reload()}>Refresh</Button>} />

      <div className={`mb-5 rounded-2xl border p-4 ${s.mode === 'live' ? 'border-emerald-200 bg-emerald-50' : s.mode === 'in_app' ? 'border-navy-200 bg-navy-50' : 'border-amber-200 bg-amber-50'}`}>
        <div className="flex items-center gap-3">
          {s.mode === 'test' ? <ShieldCheck className="text-amber-700" /> : <CheckCircle2 className="text-emerald-700" />}
          <div>
            <p className="font-semibold">{s.mode === 'live' ? 'Live — messages go to real people' : s.mode === 'in_app' ? 'In-app only — staff get real notifications on the website' : 'Test mode — nothing is sent to real people'}</p>
            <p className="text-sm text-ink-soft">{s.mode === 'live' ? 'Customers, staff and finance partners receive WhatsApp, email and in-app messages.'
              : s.mode === 'in_app' ? 'Reminders, escalations, daily reports and RC alerts appear under the bell icon. Email and WhatsApp stay off until they are connected.'
              : 'Every message is recorded as “test”. If you add your own test phone or email below, copies go only to you.'}</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Automation mode">
          {([['test', 'Test'], ['in_app', 'In-app only'], ['live', 'Live (all channels)']] as const).map(([m, label]) => (
            <button key={m} role="radio" aria-checked={s.mode === m} disabled={busy} onClick={() => void setMode(m)}
              className={`rounded-full border px-4 py-1.5 text-sm font-medium transition ${s.mode === m ? 'border-navy-900 bg-navy-900 text-white' : 'border-line bg-white text-ink-soft hover:border-navy-300'}`}>{label}</button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Waiting to send to n8n" value={h.events_pending} icon={<Workflow size={17} />} tone={h.events_pending > 20 ? 'red' : 'blue'} hint={h.events_failed ? `${h.events_failed} gave up after 6 tries` : 'Retried automatically'} />
        <StatCard label="WhatsApp (7 days)" value={count(h, 'whatsapp', 'sent', 'delivered')} icon={<MessageCircle size={17} />} tone="green" hint={`${count(h, 'whatsapp', 'failed')} failed · ${count(h, 'whatsapp', 'test')} test · ${count(h, 'whatsapp', 'skipped')} skipped`} />
        <StatCard label="Email (7 days)" value={count(h, 'email', 'sent', 'delivered')} icon={<Mail size={17} />} tone="violet" hint={`${count(h, 'email', 'failed')} failed · ${count(h, 'email', 'queued')} pending · ${count(h, 'email', 'test')} test`} />
        <StatCard label="In-app (7 days)" value={count(h, 'in_app', 'sent')} icon={<Bell size={17} />} tone="gold" hint={`${h.reminders_pending} callbacks due in the next 30 min`} />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Card title="Workflow health" subtitle="Last run reported by each n8n workflow">
          <TableWrap>
            <table className="table-x min-w-[620px]">
              <thead><tr><th>Workflow</th><th>Last success</th><th>Runs (24h)</th><th>Status</th></tr></thead>
              <tbody>{wfRows.map((w) => {
                const bad = !!w.last_error && (!w.last_success || w.last_error > w.last_success);
                return (
                  <tr key={w.name}><td className="font-medium">{w.name}</td>
                    <td className="text-[13px]">{w.last_success ? fmtDateTime(w.last_success) : <span className="text-ink-faint">Not run yet</span>}</td>
                    <td>{w.runs_24h ?? 0}{w.errors_24h ? <span className="text-red-600"> · {w.errors_24h} errors</span> : null}</td>
                    <td>{bad ? <span title={w.last_error_text ?? ''}><Badge tone="red">Failing</Badge><span className="block max-w-[220px] truncate text-[11px] text-red-700">{w.last_error_text}</span></span> : w.last_success ? <Badge tone="green">OK</Badge> : <Badge tone="gray">Waiting</Badge>}</td></tr>
                );
              })}</tbody>
            </table>
          </TableWrap>
          <p className="mt-2 text-[12px] text-ink-faint">Sub-workflows (WhatsApp, Email) report through the workflows that call them; failures of any workflow appear here through the Error Monitor.</p>
        </Card>

        <Card title="Connection & settings">
          <div className="mb-4 space-y-1.5 text-sm">
            <p className="flex items-center gap-2">{h.secret_set ? <CheckCircle2 size={16} className="text-emerald-600" /> : <AlertTriangle size={16} className="text-amber-600" />} n8n connection key {h.secret_set ? `created ${fmtDateTime(s.secret_set_at!)}` : 'not created yet'}</p>
            <p className="flex items-center gap-2">{s.n8n_webhook_url ? <CheckCircle2 size={16} className="text-emerald-600" /> : <AlertTriangle size={16} className="text-amber-600" />} n8n event address {s.n8n_webhook_url ? 'saved' : 'not saved'}</p>
            <p className="flex items-center gap-2">{h.whatsapp_enabled ? <CheckCircle2 size={16} className="text-emerald-600" /> : <AlertTriangle size={16} className="text-amber-600" />} WhatsApp Business {h.whatsapp_enabled ? 'connected' : 'not connected (Settings → WhatsApp)'}</p>
          </div>
          <Button variant="outline" icon={<KeyRound size={15} />} disabled={busy} onClick={() => void newKey()}>{h.secret_set ? 'Create a new connection key' : 'Create connection key'}</Button>
          <div className="mt-4 grid gap-3">
            <Field label="n8n event address (Master Event Router webhook)"><Input value={f.n8n_webhook_url ?? ''} placeholder="https://…/webhook/lovewanshi-events" onChange={(e) => setForm({ ...f, n8n_webhook_url: e.target.value || null })} /></Field>
            <Field label="Website address used in message links"><Input value={f.site_url ?? ''} onChange={(e) => setForm({ ...f, site_url: e.target.value })} /></Field>
            <Field label="Test mode: send copies to my WhatsApp" hint="Digits with country code, e.g. 919876543210. Leave empty to send nothing."><Input value={f.test_phone ?? ''} inputMode="numeric" onChange={(e) => setForm({ ...f, test_phone: e.target.value.replace(/\D/g, '') || null })} /></Field>
            <Field label="Test mode: send copies to my email"><Input type="email" value={f.test_email ?? ''} onChange={(e) => setForm({ ...f, test_email: e.target.value.trim() || null })} /></Field>
            <div className="flex gap-2">
              <Button variant="gold" disabled={busy || !form} onClick={() => void save({ n8n_webhook_url: f.n8n_webhook_url ?? null, site_url: f.site_url ?? s.site_url, test_phone: f.test_phone ?? null, test_email: f.test_email ?? null })}>Save</Button>
              {form && <Button variant="outline" onClick={() => setForm(null)}>Cancel</Button>}
            </div>
          </div>
        </Card>
      </div>

      {events.length > 0 && (
        <Card className="mt-5" title="Events not yet delivered to n8n" subtitle="They are kept and retried automatically (2, 4, 8, 16, 32 minutes)">
          <TableWrap><table className="table-x min-w-[620px]"><thead><tr><th>Time</th><th>Event</th><th>Status</th><th>Tries</th><th>Last error</th></tr></thead>
            <tbody>{events.map((e) => (
              <tr key={e.id}><td className="whitespace-nowrap text-[13px]">{fmtDateTime(e.created_at)}</td><td>{e.event_type}</td><td><Badge tone={e.status === 'failed' ? 'red' : e.status === 'skipped' ? 'gray' : 'amber'}>{e.status}</Badge></td><td>{e.attempts}</td><td className="max-w-[320px] truncate text-[12px] text-ink-soft" title={e.last_error ?? ''}>{e.last_error ?? '—'}</td></tr>
            ))}</tbody></table></TableWrap>
        </Card>
      )}

      <Card className="mt-5" title="Recent messages" subtitle="Contact details are masked. Each message is sent at most once.">
        <div className="mb-3 flex gap-2">{(['all', 'failed', 'pending'] as const).map((k) => (
          <button key={k} onClick={() => setFilter(k)} className={`rounded-full border px-3 py-1 text-sm ${filter === k ? 'border-navy-900 bg-navy-900 text-white' : 'border-line bg-white text-ink-soft'}`}>{k === 'all' ? 'All' : k === 'failed' ? 'Failed' : 'Pending'}</button>
        ))}</div>
        {shown.length === 0 ? <p className="py-6 text-center text-sm text-ink-faint">No messages here yet.</p> : (
          <TableWrap><table className="table-x min-w-[860px]"><thead><tr><th>Time</th><th>Channel</th><th>To</th><th>Message</th><th>Workflow</th><th>Status</th></tr></thead>
            <tbody>{shown.map((d) => (
              <tr key={d.id}><td className="whitespace-nowrap text-[13px]">{fmtDateTime(d.created_at)}</td>
                <td className="capitalize">{d.channel.replace('_', '-')}</td>
                <td className="text-[13px]"><span className="capitalize">{d.recipient_role}</span>{d.recipient_ref && <span className="block text-ink-faint" data-no-translate>{d.recipient_ref}</span>}</td>
                <td className="max-w-[260px] truncate text-[13px]" title={d.subject ?? d.template ?? ''}>{d.subject ?? d.template ?? '—'}</td>
                <td className="text-[12px] text-ink-soft">{d.workflow}</td>
                <td><Badge tone={tone(d.status)}>{d.status === 'queued' ? 'pending' : d.status}</Badge>{d.error && <span className="block max-w-[220px] truncate text-[11px] text-red-700" title={d.error}>{d.error}</span>}</td></tr>
            ))}</tbody></table></TableWrap>
        )}
      </Card>

      {key && (
        <Modal open onClose={() => setKey(null)} title="Your n8n connection key" subtitle="Shown only once — copy it now"
          footer={<Button variant="gold" onClick={() => setKey(null)}>I have saved it</Button>}>
          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-2 rounded-xl bg-surface-muted p-3"><code className="flex-1 break-all text-[12px]" data-no-translate>{key}</code>
              <Button size="sm" variant="outline" icon={<Copy size={14} />} onClick={() => { void navigator.clipboard.writeText(key); toast('Copied'); }}>Copy</Button></div>
            <InfoNote>In n8n open <b>Credentials → Create credential → Header Auth</b>. Name it <b>LOVEWANSHI Automation</b>, set the header name to <b data-no-translate>x-lw-automation</b> and paste this key as the value. Do not send this key by WhatsApp or email.</InfoNote>
          </div>
        </Modal>
      )}
    </>
  );
}
