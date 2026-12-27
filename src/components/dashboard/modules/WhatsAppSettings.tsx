import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Copy, ExternalLink, KeyRound, Loader2, MessageCircle, RefreshCw, Send, ShieldCheck, XCircle } from 'lucide-react';
import { publicError } from '@/lib/errors';
import { supabase, SUPABASE_URL } from '@/lib/supabase';
import { useStore } from '@/store/AppStore';
import { Badge, Button, Card, Field, Input, Select, Toggle } from '@/components/ui';
import { fmtDateTime } from '@/lib/date';
import { cn } from '@/lib/format';

/** One row of public.whatsapp_settings (secrets are never returned — only a hint). */
interface WaSettings {
  enabled: boolean;
  phone_number_id: string | null;
  business_account_id: string | null;
  display_phone: string | null;
  owner_alert_phone: string | null;
  language: string;
  api_version: string;
  notify_enquiry: boolean;
  notify_finance: boolean;
  notify_service: boolean;
  notify_gold: boolean;
  notify_owner: boolean;
  templates: Record<string, string>;
  token_hint: string | null;
  token_set_at: string | null;
  app_secret_set: boolean;
  verify_token: string;
  last_check_at: string | null;
  last_check_ok: boolean | null;
  last_check_message: string | null;
}

interface WaMessage {
  id: string; created_at: string; direction: 'out' | 'in'; phone: string; template: string | null; body: string | null;
  event: string | null; status: string; error: string | null;
}

export const WEBHOOK_URL = `${SUPABASE_URL}/functions/v1/whatsapp/webhook`;

const TEMPLATE_ROWS: [key: string, label: string, sample: string][] = [
  ['enquiry', 'Vehicle enquiry received (to customer)', 'Hi {{1}}, thank you for your enquiry {{2}} at Lovewanshi. Our team will call you shortly.'],
  ['finance', 'Finance application / status update (to customer)', 'Hi {{1}}, your finance application {{2}} is now: {{3}}.'],
  ['service', 'Service booking received (to customer)', 'Hi {{1}}, your service booking {{2}} for {{3}} is confirmed.'],
  ['gold', 'Gold loan enquiry received (to customer)', 'Hi {{1}}, we received your gold loan enquiry {{2}}. We will call you soon.'],
  ['owner', 'New lead alert (to owner)', 'New {{1}} from {{2}} ({{3}}). Ref {{4}}.'],
  ['test', 'Test message', 'hello_world — Meta’s ready-made template, works straight away'],
];

const STATUS_TONE: Record<string, 'green' | 'blue' | 'red' | 'gray' | 'gold'> = { sent: 'blue', delivered: 'green', read: 'green', failed: 'red', received: 'gold', queued: 'gray', skipped: 'gray' };

async function callFn(path: string, body?: unknown) {
  const { data, error } = await supabase.functions.invoke(`whatsapp/${path}`, { body: body ?? {} });
  if (error) {
    // the function answers JSON even on errors; surface its message when possible
    const ctx = (error as { context?: Response }).context;
    try { const j = await ctx?.json(); if (j?.error || j?.message) return j; } catch { /* not JSON */ }
    return { ok: false, error: publicError(error) };
  }
  return data;
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const { toast } = useStore();
  return (
    <Field label={label}>
      <div className="flex gap-2" data-no-translate>
        <Input readOnly value={value} className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
        <Button type="button" variant="outline" icon={<Copy size={14} />} onClick={() => { navigator.clipboard?.writeText(value); toast('Copied'); }}>Copy</Button>
      </div>
    </Field>
  );
}

/** Owner → Settings → WhatsApp Cloud API: connect, test, choose notifications, see the message log. */
export function WhatsAppSettings() {
  const { toast } = useStore();
  const [s, setS] = useState<WaSettings | null>(null);
  const [form, setForm] = useState<WaSettings | null>(null);
  const [loadError, setLoadError] = useState('');
  const [token, setToken] = useState('');
  const [appSecret, setAppSecret] = useState('');
  const [busy, setBusy] = useState<string>('');
  const [testTo, setTestTo] = useState('');
  const [log, setLog] = useState<WaMessage[]>([]);

  const load = useCallback(async () => {
    const [{ data, error }, msgs] = await Promise.all([
      supabase.from('whatsapp_settings').select('*').maybeSingle(),
      supabase.from('whatsapp_messages').select('id, created_at, direction, phone, template, body, event, status, error').order('created_at', { ascending: false }).limit(25),
    ]);
    if (error || !data) { setLoadError(error?.message ?? 'Only the owner can see WhatsApp settings.'); return; }
    setS(data as WaSettings); setForm(data as WaSettings); setLog((msgs.data ?? []) as WaMessage[]);
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (loadError) return <Card title="WhatsApp Cloud API"><p className="text-sm text-red-600">{loadError}</p></Card>;
  if (!s || !form) return <Card title="WhatsApp Cloud API"><p className="flex items-center gap-2 text-sm text-ink-soft"><Loader2 size={15} className="animate-spin" />Loading…</p></Card>;

  const connected = !!s.token_hint && !!s.phone_number_id;
  const set = <K extends keyof WaSettings>(k: K, v: WaSettings[K]) => setForm({ ...form, [k]: v });

  const saveSettings = async (patch?: Partial<WaSettings>) => {
    const next = { ...form, ...patch };
    if (next.phone_number_id && !/^\d{6,20}$/.test(next.phone_number_id.trim())) { toast('Phone number ID is the long number from WhatsApp → API Setup (digits only)', 'error'); return false; }
    if (next.owner_alert_phone && next.owner_alert_phone.replace(/\D/g, '').length < 10) { toast('Enter the owner alert number with country code, e.g. 919876543210', 'error'); return false; }
    if (next.enabled && !(s.token_hint || token.trim()) ) { toast('Save the access token before switching messaging on', 'error'); return false; }
    setBusy('save');
    const { error } = await supabase.from('whatsapp_settings').update({
      enabled: next.enabled,
      phone_number_id: next.phone_number_id?.trim() || null,
      business_account_id: next.business_account_id?.trim() || null,
      owner_alert_phone: next.owner_alert_phone?.replace(/\D/g, '') || null,
      language: next.language, api_version: next.api_version.trim() || 'v21.0',
      notify_enquiry: next.notify_enquiry, notify_finance: next.notify_finance, notify_service: next.notify_service,
      notify_gold: next.notify_gold, notify_owner: next.notify_owner,
      templates: next.templates,
    }).eq('id', true);
    setBusy('');
    if (error) { toast(publicError(error), 'error'); return false; }
    await load();
    return true;
  };

  const saveToken = async () => {
    const v = token.trim();
    if (v.length < 40) { toast('Paste the full access token from Meta (it is a long code starting with EAA…)', 'error'); return; }
    setBusy('token');
    const { error } = await supabase.rpc('set_whatsapp_token', { p_token: v });
    setBusy('');
    if (error) { toast(publicError(error), 'error'); return; }
    setToken(''); toast('Access token saved securely'); await load();
    if (form.phone_number_id) void check();
  };

  const removeToken = async () => {
    if (!confirm('Remove the WhatsApp access token? Automatic messages will stop.')) return;
    const { error } = await supabase.rpc('set_whatsapp_token', { p_token: '' });
    if (error) toast(publicError(error), 'error'); else { toast('Access token removed', 'info'); await load(); }
  };

  const saveAppSecret = async (clear = false) => {
    const v = clear ? '' : appSecret.trim().toLowerCase();
    if (!clear && !/^[0-9a-f]{32}$/.test(v)) { toast('The app secret is a 32-character code from Meta → App settings → Basic', 'error'); return; }
    const { error } = await supabase.rpc('set_whatsapp_app_secret', { p_secret: v });
    if (error) { toast(publicError(error), 'error'); return; }
    setAppSecret(''); toast(clear ? 'App secret removed' : 'App secret saved securely'); await load();
  };

  const check = async () => {
    if (form.phone_number_id !== s.phone_number_id && !(await saveSettings())) return;
    setBusy('check');
    const r = await callFn('check');
    setBusy('');
    toast(r?.message ?? r?.error ?? 'Check finished', r?.ok ? 'success' : 'error');
    await load();
  };

  const sendTest = async () => {
    setBusy('test');
    const r = await callFn('test', { to: testTo, template: form.templates.test || 'hello_world' });
    setBusy('');
    toast(r?.ok ? 'Test message sent — check WhatsApp on that phone' : `Not sent: ${r?.error ?? 'unknown error'}`, r?.ok ? 'success' : 'error');
    await load();
  };

  return (
    <div className="space-y-5">
      <Card
        title={<span className="flex items-center gap-2"><MessageCircle size={17} className="text-[#25D366]" />WhatsApp Cloud API</span>}
        subtitle="Send automatic WhatsApp updates to customers and new-lead alerts to you"
        action={connected
          ? (s.last_check_ok === false ? <Badge tone="red" dot>Check failed</Badge> : s.enabled ? <Badge tone="green" dot>Connected · On</Badge> : <Badge tone="gold" dot>Connected · Off</Badge>)
          : <Badge tone="gray" dot>Not connected</Badge>}
      >
        {/* step 1 — credentials */}
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-faint">1 · Connect your WhatsApp Business number</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone number ID" hint="Meta → WhatsApp → API Setup" required>
            <Input inputMode="numeric" placeholder="e.g. 106540352242922" value={form.phone_number_id ?? ''} onChange={(e) => set('phone_number_id', e.target.value.replace(/\D/g, ''))} />
          </Field>
          <Field label="WhatsApp Business Account ID" hint="Optional — shown on the same page">
            <Input inputMode="numeric" placeholder="e.g. 102290129340398" value={form.business_account_id ?? ''} onChange={(e) => set('business_account_id', e.target.value.replace(/\D/g, ''))} />
          </Field>
        </div>

        <div className="mt-4 rounded-2xl border border-line bg-cream/40 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-sm font-medium"><KeyRound size={15} />Access token</p>
            {s.token_hint
              ? <span className="flex items-center gap-2 text-xs text-ink-soft"><ShieldCheck size={14} className="text-emerald-600" />Saved (ends in <span className="font-mono" data-no-translate>…{s.token_hint}</span>){s.token_set_at && <> · {fmtDateTime(s.token_set_at)}</>}</span>
              : <span className="text-xs text-ink-faint">Not saved yet</span>}
          </div>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <Input type="password" autoComplete="off" placeholder={s.token_hint ? 'Paste a new token to replace it' : 'Paste the permanent access token (EAA…)'} value={token} onChange={(e) => setToken(e.target.value)} />
            <Button type="button" variant="gold" disabled={busy === 'token' || !token.trim()} onClick={saveToken} icon={busy === 'token' ? <Loader2 size={14} className="animate-spin" /> : undefined}>Save token</Button>
            {s.token_hint && <Button type="button" variant="outline" onClick={removeToken}>Remove</Button>}
          </div>
          <p className="mt-2 text-xs text-ink-faint">Stored encrypted in the database vault. It is never shown again or sent to anyone's browser. Use a <b>permanent System User token</b> — the temporary one on the API Setup page expires in 24 hours.</p>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button type="button" variant="outline" disabled={busy === 'check' || !s.token_hint || !form.phone_number_id} onClick={check} icon={busy === 'check' ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}>Test connection</Button>
          {s.last_check_at && (
            <span className={cn('flex items-center gap-1.5 text-sm', s.last_check_ok ? 'text-emerald-700' : 'text-red-600')}>
              {s.last_check_ok ? <CheckCircle2 size={15} /> : <XCircle size={15} />}{s.last_check_message}
              <span className="text-xs text-ink-faint">· {fmtDateTime(s.last_check_at)}</span>
            </span>
          )}
        </div>

        {/* step 2 — send test */}
        <p className="mb-3 mt-7 text-xs font-semibold uppercase tracking-wider text-ink-faint">2 · Send a test message</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input inputMode="tel" placeholder="Your WhatsApp number, e.g. 9876543210" value={testTo} onChange={(e) => setTestTo(e.target.value)} />
          <Button type="button" variant="outline" disabled={!connected || busy === 'test' || testTo.replace(/\D/g, '').length < 10} onClick={sendTest} icon={busy === 'test' ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}>Send test</Button>
        </div>
        <p className="mt-2 text-xs text-ink-faint">Sends the “{form.templates.test || 'hello_world'}” template. While your Meta app is in test mode, add this number under API Setup → “To” first.</p>

        {/* step 3 — automatic messages */}
        <p className="mb-1 mt-7 text-xs font-semibold uppercase tracking-wider text-ink-faint">3 · Automatic messages</p>
        <div className="flex items-center justify-between gap-4 border-b border-[#f0f2f5] py-3">
          <div><p className="text-sm font-medium">WhatsApp messaging</p><p className="text-xs text-ink-faint">Master switch for every automatic message below</p></div>
          <Toggle checked={form.enabled} label="WhatsApp messaging" onChange={(v) => { set('enabled', v); void saveSettings({ enabled: v }).then((ok) => ok && toast(v ? 'WhatsApp messaging switched on' : 'WhatsApp messaging switched off', v ? 'success' : 'info')); }} />
        </div>
        {([
          ['notify_enquiry', 'Vehicle enquiries', 'Thank the customer as soon as they enquire'],
          ['notify_finance', 'Finance applications', 'Confirm the application and send every status change'],
          ['notify_service', 'Service bookings', 'Confirm the booking and the preferred date'],
          ['notify_gold', 'Gold loan enquiries', 'Confirm the gold loan enquiry'],
          ['notify_owner', 'New-lead alerts to me', 'Message the owner number below for every new lead'],
        ] as const).map(([k, l, d]) => (
          <div key={k} className="flex items-center justify-between gap-4 border-b border-[#f0f2f5] py-3 last:border-0">
            <div><p className="text-sm font-medium">{l}</p><p className="text-xs text-ink-faint">{d}</p></div>
            <Toggle checked={form[k]} label={l} onChange={(v) => set(k, v)} />
          </div>
        ))}
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          <Field label="Owner alert number" hint="With country code" className="sm:col-span-1">
            <Input inputMode="tel" placeholder="919876543210" value={form.owner_alert_phone ?? ''} onChange={(e) => set('owner_alert_phone', e.target.value.replace(/[^\d+]/g, ''))} />
          </Field>
          <Field label="Template language">
            <Select value={form.language} onChange={(e) => set('language', e.target.value)}>
              <option value="en">English (en)</option><option value="en_US">English US (en_US)</option><option value="hi">Hindi (hi)</option>
            </Select>
          </Field>
          <Field label="Graph API version"><Input value={form.api_version} onChange={(e) => set('api_version', e.target.value)} /></Field>
        </div>

        <details className="mt-5 rounded-2xl border border-line p-4">
          <summary className="cursor-pointer text-sm font-medium">Message templates <span className="font-normal text-ink-faint">(names must match approved templates in Meta)</span></summary>
          <div className="mt-4 space-y-4">
            {TEMPLATE_ROWS.map(([k, label, sample]) => (
              <Field key={k} label={label} hint={`Suggested text: ${sample}`}>
                <Input data-no-translate value={form.templates[k] ?? ''} onChange={(e) => set('templates', { ...form.templates, [k]: e.target.value.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_') })} />
              </Field>
            ))}
          </div>
        </details>

        <div className="mt-5 flex justify-end">
          <Button variant="gold" disabled={busy === 'save'} onClick={() => void saveSettings().then((ok) => ok && toast('WhatsApp settings saved'))}>Save WhatsApp settings</Button>
        </div>
      </Card>

      <Card title="Delivery reports & replies" subtitle="Lets WhatsApp tell the website when messages are delivered or read, and records customer replies">
        <div className="space-y-4">
          <CopyRow label="Callback URL" value={WEBHOOK_URL} />
          <CopyRow label="Verify token" value={s.verify_token} />
          <div className="rounded-2xl border border-line bg-cream/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium">Meta app secret <span className="font-normal text-ink-faint">(recommended)</span></p>
              {s.app_secret_set ? <span className="flex items-center gap-1.5 text-xs text-emerald-700"><ShieldCheck size={14} />Saved — webhook signatures are checked</span> : <span className="text-xs text-ink-faint">Not saved</span>}
            </div>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <Input type="password" autoComplete="off" placeholder="32-character app secret" value={appSecret} onChange={(e) => setAppSecret(e.target.value)} />
              <Button type="button" variant="outline" disabled={!appSecret.trim()} onClick={() => saveAppSecret()}>Save</Button>
              {s.app_secret_set && <Button type="button" variant="outline" onClick={() => saveAppSecret(true)}>Remove</Button>}
            </div>
          </div>
          <p className="text-xs text-ink-faint">In Meta → WhatsApp → Configuration, paste the Callback URL and Verify token, press <b>Verify and save</b>, then subscribe to the <b>messages</b> field.</p>
        </div>
      </Card>

      <Card title="Recent WhatsApp messages" action={<Button variant="ghost" icon={<RefreshCw size={14} />} onClick={() => void load()}>Refresh</Button>}>
        {log.length === 0 ? <p className="text-sm text-ink-faint">No messages yet. They appear here as soon as WhatsApp is connected and switched on.</p> : (
          <ul className="divide-y divide-[#f0f2f5]">
            {log.map((m) => (
              <li key={m.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="font-medium"><span data-no-translate>{m.direction === 'in' ? '← ' : '→ '}+{m.phone}</span> <span className="text-xs font-normal text-ink-faint">{m.template ?? m.event ?? ''}</span></p>
                  {m.body && <p className="truncate text-xs text-ink-soft" data-no-translate>{m.body}</p>}
                  {m.error && <p className="text-xs text-red-600">{m.error}</p>}
                </div>
                <div className="shrink-0 text-right"><Badge tone={STATUS_TONE[m.status] ?? 'gray'}>{m.status}</Badge><p className="mt-1 text-[11px] text-ink-faint">{fmtDateTime(m.created_at)}</p></div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <p className="flex items-center gap-1.5 text-xs text-ink-faint"><ExternalLink size={12} />Setup guide: <a className="underline" href="https://developers.facebook.com/docs/whatsapp/cloud-api/get-started" target="_blank" rel="noreferrer">WhatsApp Cloud API — Get started</a></p>
    </div>
  );
}
