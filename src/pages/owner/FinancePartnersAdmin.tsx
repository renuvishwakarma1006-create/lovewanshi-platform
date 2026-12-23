import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, BadgeCheck, Check, ExternalLink, Eye, EyeOff, ImagePlus, Loader2, Pencil, Plus, Trash2, UserPlus, X } from 'lucide-react';
import { Badge, Button, Card, Field, Input, Modal, SearchBox, Select, Tabs, Textarea, Toggle } from '@/components/ui';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { TableWrap } from '@/components/dashboard/modules/common';
import { ErrorBlock, LoadingBlock } from '@/components/service/ServiceUi';
import { EnquiryBoard } from '@/components/finance/EnquiryAdmin';
import { RcModule } from '@/components/finance/RcModule';
import { PartnerLogo } from '@/pages/site/partners/FinancePartners';
import { useStore } from '@/store/AppStore';
import { fmtDate, fmtDateTime } from '@/lib/date';
import { cn } from '@/lib/format';
import {
  COMPANY_TYPES, FIN_CATEGORIES, PRODUCT_CATEGORIES, VERIFICATION_STEPS, declineMemberRequest, errMessage, fetchAudit, fetchEnquiryBoard, fetchPartnerBundle, fetchPartners,
  linkMember, remove, save, saveCategory, setMember, setVerification, typeLabel, uploadLogo, useAsync,
  type PartnerRow, type ProductRow, type VerificationStatus,
} from '@/services/financePartners';

type Tab = 'partners' | 'enquiries' | 'rc' | 'performance' | 'audit';
const stepIndex = (s: string) => VERIFICATION_STEPS.findIndex((x) => x.id === s);
const urlOk = (u: string) => !u || /^https:\/\/\S+$/.test(u);
const nOrNull = (v: string) => (v.trim() === '' ? null : Number(v));

export function VerificationBadge({ status }: { status: string }) {
  const tone = status === 'published' ? 'green' : status === 'partnership_confirmed' ? 'teal' : status === 'official_verified' ? 'navy' : status === 'information_pending' ? 'gold' : 'gray';
  return <Badge tone={tone} dot>{VERIFICATION_STEPS.find((x) => x.id === status)?.label ?? status}</Badge>;
}

export default function FinancePartnersAdmin() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'partners';
  const partners = useAsync(fetchPartners, []);
  return (
    <>
      <PageHeader title="Banking & Finance Partners" sub="Partner profiles, verification, finance enquiries, RC limits and partner portal access"
        actions={<Link to="/finance-partners" target="_blank" className="btn btn-md btn-outline"><ExternalLink size={15} />Public page</Link>} />
      <Tabs className="mb-5 overflow-x-auto" value={tab} onChange={(t) => setParams(t === 'partners' ? {} : { tab: t }, { replace: true })} tabs={[
        { id: 'partners', label: 'Partners' }, { id: 'enquiries', label: 'Finance enquiries' }, { id: 'rc', label: 'RC limits' }, { id: 'performance', label: 'Partner performance' }, { id: 'audit', label: 'Audit history' },
      ]} />
      {tab === 'partners' && <PartnersList partners={partners} />}
      {tab === 'enquiries' && <EnquiryBoard role="owner" detailBase="/app/owner/finance/enquiries" bare />}
      {tab === 'rc' && (partners.data ? <RcModule side="dealer" isAdmin partners={partners.data.map((p) => ({ id: p.id, display_name: p.display_name }))} /> : <LoadingBlock />)}
      {tab === 'performance' && <Performance />}
      {tab === 'audit' && <Audit partners={partners.data ?? []} />}
    </>
  );
}

function PartnersList({ partners }: { partners: ReturnType<typeof useAsync<PartnerRow[]>> }) {
  const { toast } = useStore();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState<{ display_name: string; legal_name: string; slug: string } | null>(null);
  if (partners.loading) return <LoadingBlock />;
  if (partners.error || !partners.data) return <ErrorBlock message={partners.error} onRetry={partners.reload} />;
  const list = partners.data.filter((p) => !q || `${p.display_name} ${p.legal_name}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Search partners" className="min-w-[220px] flex-1" />
        <Button variant="gold" icon={<Plus size={15} />} onClick={() => setAdding({ display_name: '', legal_name: '', slug: '' })}>Add finance company</Button>
      </div>
      <p className="mb-3 text-[12.5px] text-ink-soft">Public pages show a field only once it is verified: legal name and website after you confirm the legal entity; description and eligibility from “Official information verified”; products only when marked verified with their official URL; vehicle categories only when you confirm them for LOVEWANSHI.</p>
      <TableWrap>
        <table className="w-full min-w-[860px] text-sm">
          <thead className="bg-surface-muted text-left text-[11.5px] uppercase tracking-wider text-ink-faint"><tr><th className="px-4 py-3 font-normal">Partner</th><th className="px-3 py-3 font-normal">Type</th><th className="px-3 py-3 font-normal">Verification</th><th className="px-3 py-3 font-normal">Partnership</th><th className="px-3 py-3 font-normal">Listed</th><th className="px-4 py-3" /></tr></thead>
          <tbody>{list.map((p) => (
            <tr key={p.id} className="cursor-pointer border-t border-[#f0f2f5] hover:bg-gold-50/40" onClick={() => nav(`/app/owner/banks/${p.id}`)}>
              <td className="px-4 py-2.5"><div className="flex items-center gap-3"><PartnerLogo p={{ display_name: p.display_name, logo_url: p.logo_authorized ? p.logo_url : null }} size={38} /><span>{p.display_name}<span className="block text-[11.5px] text-ink-faint">{p.legal_name}{!p.identity_confirmed && ' · legal entity not confirmed'}</span></span></div></td>
              <td className="px-3 py-2.5">{typeLabel(p.company_type)}</td>
              <td className="px-3 py-2.5"><VerificationBadge status={p.verification_status} /></td>
              <td className="px-3 py-2.5">{p.partnership_status === 'confirmed' ? <Badge tone="green"><BadgeCheck size={12} />Confirmed</Badge> : p.partnership_status === 'ended' ? <Badge tone="gray">Ended</Badge> : <Badge tone="gray">Not confirmed</Badge>}</td>
              <td className="px-3 py-2.5">{p.public_visibility ? <Badge tone="navy">Listed</Badge> : <Badge tone="gray">Hidden</Badge>}</td>
              <td className="px-4 py-2.5 text-right"><Link to={`/app/owner/banks/${p.id}`} className="text-navy-700 hover:underline" onClick={(e) => e.stopPropagation()}>Manage</Link></td>
            </tr>
          ))}</tbody>
        </table>
      </TableWrap>
      <Modal open={!!adding} onClose={() => setAdding(null)} title="Add finance company" footer={<><Button variant="ghost" onClick={() => setAdding(null)}>Cancel</Button><Button variant="gold" onClick={async () => {
        if (!adding) return;
        const slug = (adding.slug || adding.display_name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        if (adding.display_name.trim().length < 2 || !slug) { toast('Enter the company name', 'error'); return; }
        try { const r = await save('finance_partners', { display_name: adding.display_name.trim(), legal_name: (adding.legal_name || adding.display_name).trim(), slug, public_visibility: false, sort: partners.data!.length + 1 }); toast('Partner added — complete and verify the profile'); setAdding(null); await partners.reload(); nav(`/app/owner/banks/${r.id as string}`); }
        catch (e) { toast(errMessage(e), 'error'); }
      }}>Add</Button></>}>
        {adding && <div className="grid gap-4">
          <Field label="Display name" required><Input value={adding.display_name} onChange={(e) => setAdding({ ...adding, display_name: e.target.value })} /></Field>
          <Field label="Legal name"><Input value={adding.legal_name} onChange={(e) => setAdding({ ...adding, legal_name: e.target.value })} /></Field>
          <Field label="Web address" hint={`/finance-partners/${(adding.slug || adding.display_name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`}><Input value={adding.slug} onChange={(e) => setAdding({ ...adding, slug: e.target.value })} placeholder="auto from name" /></Field>
          <p className="text-[12px] text-ink-faint">New partners start hidden and unverified.</p>
        </div>}
      </Modal>
    </>
  );
}

function Performance() {
  const d = useAsync(fetchEnquiryBoard, []);
  const rows = useMemo(() => {
    if (!d.data) return [];
    const { enquiries, assignments, partners } = d.data;
    return partners.map((p) => {
      const ids = new Set(assignments.filter((a) => a.partner_id === p.id).map((a) => a.enquiry_id));
      const mine = enquiries.filter((e) => ids.has(e.id));
      const by = (s: string) => mine.filter((e) => e.status === s).length;
      const decided = by('approved') + by('rejected') + by('disbursed');
      return { p, total: mine.length, open: mine.filter((e) => !['approved', 'rejected', 'disbursed', 'closed'].includes(e.status)).length, approved: by('approved') + by('disbursed'), rejected: by('rejected'), disbursed: by('disbursed'), rate: decided ? Math.round(((by('approved') + by('disbursed')) / decided) * 100) : null, amount: mine.filter((e) => e.status === 'disbursed').reduce((a, e) => a + e.loan_amount, 0) };
    }).sort((a, b) => b.total - a.total);
  }, [d.data]);
  if (d.loading) return <LoadingBlock />;
  if (d.error) return <ErrorBlock message={d.error} onRetry={d.reload} />;
  return (
    <Card title="Partner performance" subtitle="From enquiries assigned to each partner. Approval rate counts only lender decisions recorded in the system.">
      <TableWrap>
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-surface-muted text-left text-[11.5px] uppercase tracking-wider text-ink-faint"><tr><th className="px-4 py-3 font-normal">Partner</th><th className="px-3 py-3 text-right font-normal">Assigned</th><th className="px-3 py-3 text-right font-normal">Open</th><th className="px-3 py-3 text-right font-normal">Approved</th><th className="px-3 py-3 text-right font-normal">Rejected</th><th className="px-3 py-3 text-right font-normal">Disbursed</th><th className="px-3 py-3 text-right font-normal">Approval rate</th><th className="px-4 py-3 text-right font-normal">Finance requested (disbursed)</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.p.id} className="border-t border-[#f0f2f5]"><td className="px-4 py-2.5">{r.p.display_name}</td><td className="px-3 py-2.5 text-right">{r.total}</td><td className="px-3 py-2.5 text-right">{r.open}</td><td className="px-3 py-2.5 text-right">{r.approved}</td><td className="px-3 py-2.5 text-right">{r.rejected}</td><td className="px-3 py-2.5 text-right">{r.disbursed}</td><td className="px-3 py-2.5 text-right">{r.rate === null ? '—' : `${r.rate}%`}</td><td className="px-4 py-2.5 text-right">{r.amount ? `₹${r.amount.toLocaleString('en-IN')}` : '—'}</td></tr>)}</tbody>
        </table>
      </TableWrap>
    </Card>
  );
}

export function Audit({ partners }: { partners: { id: string; display_name: string }[] }) {
  const d = useAsync(() => fetchAudit(400), []);
  if (d.loading) return <LoadingBlock />;
  if (d.error || !d.data) return <ErrorBlock message={d.error} onRetry={d.reload} />;
  const pName = (id: string | null) => partners.find((p) => p.id === id)?.display_name ?? '';
  const what = (t: string) => ({ rc_accounts: 'RC account', rc_transactions: 'RC transaction', rc_settlement_requests: 'Settlement request', finance_partners: 'Partner profile', finance_partner_products: 'Partner product', finance_partner_members: 'Partner staff access' } as Record<string, string>)[t] ?? t;
  const changed = (o: Record<string, unknown> | null, n: Record<string, unknown> | null) => (o && n ? Object.keys(n).filter((k) => !['updated_at'].includes(k) && JSON.stringify(o[k]) !== JSON.stringify(n[k])).join(', ') : '');
  return (
    <Card title="Audit history" subtitle="Every change to RC accounts, transactions, settlements, partner profiles, products and staff access">
      {d.data.length === 0 ? <p className="text-sm text-ink-faint">No entries yet.</p> : (
        <ul className="divide-y divide-[#f0f2f5] text-sm">{d.data.map((a) => (
          <li key={a.id} className="py-2"><b className="font-medium">{what(a.table_name)}</b> {a.action === 'insert' ? 'created' : a.action === 'update' ? 'updated' : 'deleted'}{pName(a.partner_id) ? ` · ${pName(a.partner_id)}` : ''}
            {a.action === 'update' && <span className="text-ink-faint"> — {changed(a.old_data, a.new_data)}</span>}
            <span className="block text-[11.5px] text-ink-faint">{fmtDateTime(a.created_at)} · {a.actor_name ?? 'System'}</span></li>
        ))}</ul>
      )}
    </Card>
  );
}

// ================================================================ partner editor
export function PartnerEditor() {
  const { id = '' } = useParams();
  const { toast, state } = useStore();
  const d = useAsync(() => fetchPartnerBundle(id), [id]);
  const [busy, setBusy] = useState('');
  const [form, setForm] = useState<PartnerRow | null>(null);
  const [aliases, setAliases] = useState('');
  const [verify, setVerify] = useState<{ to: VerificationStatus; note: string; evidence: string } | null>(null);
  const [product, setProduct] = useState<Partial<ProductRow> | null>(null);
  const [doc, setDoc] = useState({ name: '', notes: '', verified: false });
  const [contact, setContact] = useState<{ name: string; designation: string; branch: string; phone: string; email: string } | null>(null);
  const [member, setMemberForm] = useState({ email: '', role: 'partner_staff' });
  const actor = state.session?.name ?? 'Owner';

  if (d.loading && !d.data) return <LoadingBlock />;
  if (d.error || !d.data) return <ErrorBlock message={d.error} onRetry={d.reload} />;
  const { partner, products, categories, documents, contacts, members, verifications, requests } = d.data;
  const f = form ?? partner;
  const startEdit = () => { setForm(partner); setAliases(partner.aliases.join(', ')); };
  const run = async (key: string, fn: () => Promise<unknown>, ok: string) => { setBusy(key); try { await fn(); toast(ok); await d.reload(); return true; } catch (x) { toast(errMessage(x), 'error'); return false; } finally { setBusy(''); } };
  const idx = stepIndex(partner.verification_status);
  const next = VERIFICATION_STEPS[idx + 1];

  const saveProfile = async () => {
    if (!form) return;
    if (form.display_name.trim().length < 2 || form.legal_name.trim().length < 2) { toast('Enter the display and legal names', 'error'); return; }
    if (![form.official_website, form.official_contact_url, form.customer_support_url].every((u) => urlOk(u ?? ''))) { toast('Web addresses must start with https://', 'error'); return; }
    const ok = await run('profile', () => save('finance_partners', {
      id: form.id, display_name: form.display_name.trim(), legal_name: form.legal_name.trim(), short_name: form.short_name?.trim() || null, slug: form.slug.trim(),
      aliases: aliases.split(',').map((x) => x.trim()).filter(Boolean), company_type: form.company_type, logo_url: form.logo_url || null, logo_authorized: form.logo_authorized && !!form.logo_url,
      description: form.description?.trim() || null, official_website: form.official_website?.trim() || null, official_contact_url: form.official_contact_url?.trim() || null,
      customer_support_url: form.customer_support_url?.trim() || null, identity_confirmed: form.identity_confirmed, public_visibility: form.public_visibility,
      eligibility_customer_categories: form.eligibility_customer_categories?.trim() || null, eligibility_business: form.eligibility_business?.trim() || null,
      eligibility_age: form.eligibility_age?.trim() || null, eligibility_credit: form.eligibility_credit?.trim() || null, eligibility_locations: form.eligibility_locations?.trim() || null,
      internal_notes: form.internal_notes?.trim() || null, sort: Number(form.sort) || 0,
    }), 'Partner profile saved');
    if (ok) setForm(null);
  };
  const saveProduct = async () => {
    if (!product) return;
    const p = product;
    if (!p.product_name || p.product_name.trim().length < 2) { toast('Enter the product name', 'error'); return; }
    if (!urlOk(p.official_product_url ?? '')) { toast('The product URL must start with https://', 'error'); return; }
    if (p.official_status === 'verified' && (!p.official_product_url || !p.last_verified_at)) { toast('To mark verified, add the official product URL and the date you checked it', 'error'); return; }
    const ok = await run('product', () => save('finance_partner_products', {
      id: p.id, partner_id: partner.id, product_name: p.product_name!.trim(), vehicle_category: p.vehicle_category ?? 'other', new_or_used: p.new_or_used ?? 'both',
      product_description: p.product_description || null, eligibility: p.eligibility || null, interest_rate_min: p.interest_rate_min ?? null, interest_rate_max: p.interest_rate_max ?? null,
      interest_rate_type: p.interest_rate_type || null, loan_amount_min: p.loan_amount_min ?? null, loan_amount_max: p.loan_amount_max ?? null, max_funding_pct: p.max_funding_pct ?? null,
      min_tenure_months: p.min_tenure_months ?? null, maximum_tenure_months: p.maximum_tenure_months ?? null, processing_fee_pct: p.processing_fee_pct ?? null,
      processing_fee_amount: p.processing_fee_amount ?? null, documentation_charges: p.documentation_charges ?? null, foreclosure_terms: p.foreclosure_terms || null, other_charges: p.other_charges || null,
      official_product_url: p.official_product_url || null, source_note: p.source_note || null, official_status: p.official_status ?? 'pending', lovewanshi_status: p.lovewanshi_status ?? 'pending',
      public_visible: p.public_visible ?? true, last_verified_at: p.last_verified_at || null, verified_by: p.official_status === 'verified' ? actor : p.verified_by ?? null, sort: p.sort ?? 0,
    }), 'Product saved');
    if (ok) setProduct(null);
  };
  const numField = (k: keyof ProductRow, label: string, hint?: string) => (
    <Field label={label} hint={hint}><Input type="number" min={0} step="any" value={(product?.[k] as number | null | undefined) ?? ''} onChange={(e) => setProduct({ ...product, [k]: nOrNull(e.target.value) })} /></Field>
  );

  return (
    <>
      <Link to="/app/owner/banks" className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink"><ArrowLeft size={14} />All finance partners</Link>
      <PageHeader title={<span className="flex flex-wrap items-center gap-3">{partner.display_name}<VerificationBadge status={partner.verification_status} /></span>} sub={partner.legal_name}
        actions={<Link to={`/finance-partners/${partner.slug}`} target="_blank" className="btn btn-md btn-outline"><ExternalLink size={15} />View public profile</Link>} />
      {partner.internal_notes && <p className="mb-4 rounded-2xl border border-gold-200 bg-gold-50 p-3 text-sm text-gold-900"><b>To check:</b> {partner.internal_notes}</p>}

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-5">
          <Card title="Company profile" action={form ? <div className="flex gap-2"><Button size="sm" variant="ghost" onClick={() => setForm(null)}>Cancel</Button><Button size="sm" variant="gold" disabled={busy === 'profile'} onClick={saveProfile}>Save</Button></div> : <Button size="sm" variant="outline" icon={<Pencil size={13} />} onClick={startEdit}>Edit</Button>}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Display name"><Input disabled={!form} value={f.display_name} onChange={(e) => setForm({ ...f, display_name: e.target.value })} /></Field>
              <Field label="Legal name"><Input disabled={!form} value={f.legal_name} onChange={(e) => setForm({ ...f, legal_name: e.target.value })} /></Field>
              <Field label="Aliases (comma separated)"><Input disabled={!form} value={form ? aliases : partner.aliases.join(', ')} onChange={(e) => setAliases(e.target.value)} /></Field>
              <Field label="Web address (slug)" hint={`/finance-partners/${f.slug}`}><Input disabled={!form} value={f.slug} onChange={(e) => setForm({ ...f, slug: e.target.value.toLowerCase() })} /></Field>
              <Field label="Company type"><Select disabled={!form} value={f.company_type} onChange={(e) => setForm({ ...f, company_type: e.target.value })}>{COMPANY_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</Select></Field>
              <Field label="Display order"><Input disabled={!form} type="number" value={f.sort} onChange={(e) => setForm({ ...f, sort: Number(e.target.value) })} /></Field>
              <Field label="Official website" hint="https://…"><Input disabled={!form} value={f.official_website ?? ''} onChange={(e) => setForm({ ...f, official_website: e.target.value })} /></Field>
              <Field label="Official customer support URL"><Input disabled={!form} value={f.customer_support_url ?? ''} onChange={(e) => setForm({ ...f, customer_support_url: e.target.value })} /></Field>
              <Field label="Official contact page URL" className="sm:col-span-2"><Input disabled={!form} value={f.official_contact_url ?? ''} onChange={(e) => setForm({ ...f, official_contact_url: e.target.value })} /></Field>
              <Field label="Verified description" className="sm:col-span-2" hint="Shown publicly from “Official information verified”. Use only facts from the lender’s official sources."><Textarea disabled={!form} rows={4} value={f.description ?? ''} onChange={(e) => setForm({ ...f, description: e.target.value })} /></Field>
              <div className="flex items-center gap-3 sm:col-span-2">
                <PartnerLogo p={{ display_name: f.display_name, logo_url: f.logo_url }} size={56} />
                {form && <label className="btn btn-sm btn-outline cursor-pointer">{busy === 'logo' ? <Loader2 size={13} className="animate-spin" /> : <ImagePlus size={13} />}Upload logo<input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={async (e) => { const file = e.target.files?.[0]; e.target.value = ''; if (!file) return; setBusy('logo'); try { const url = await uploadLogo(file); setForm((x) => x && { ...x, logo_url: url }); } catch (er) { toast(errMessage(er), 'error'); } finally { setBusy(''); } }} /></label>}
                {form && f.logo_url && <Button size="sm" variant="ghost" onClick={() => setForm({ ...f, logo_url: null, logo_authorized: false })}>Remove</Button>}
              </div>
              <div className="space-y-3 sm:col-span-2">
                <label className="flex items-center gap-2 text-sm"><Toggle checked={f.logo_authorized} onChange={(v) => form && setForm({ ...f, logo_authorized: v })} label="Logo use authorised" />The partner has authorised LOVEWANSHI to show this logo (otherwise a name placeholder is shown)</label>
                <label className="flex items-center gap-2 text-sm"><Toggle checked={f.identity_confirmed} onChange={(v) => form && setForm({ ...f, identity_confirmed: v })} label="Legal entity confirmed" />I have confirmed this legal entity and official website are the actual partner</label>
                <label className="flex items-center gap-2 text-sm"><Toggle checked={f.public_visibility} onChange={(v) => form && setForm({ ...f, public_visibility: v })} label="Listed publicly" />List this partner on the public directory</label>
              </div>
            </div>
          </Card>

          <Card title="Eligibility" subtitle="Shown publicly only from “Official information verified”">
            <div className="grid gap-4 sm:grid-cols-2">
              {([['eligibility_customer_categories', 'Customer categories'], ['eligibility_business', 'Business requirements'], ['eligibility_age', 'Age requirements'], ['eligibility_credit', 'Credit assessment requirements'], ['eligibility_locations', 'Location availability']] as const).map(([k, l]) => (
                <Field key={k} label={l}><Textarea disabled={!form} rows={2} value={(f[k] as string | null) ?? ''} onChange={(e) => setForm({ ...f, [k]: e.target.value })} /></Field>
              ))}
              <Field label="Internal notes (never public)"><Textarea disabled={!form} rows={2} value={f.internal_notes ?? ''} onChange={(e) => setForm({ ...f, internal_notes: e.target.value })} /></Field>
            </div>
            {!form && <Button size="sm" variant="outline" className="mt-3" icon={<Pencil size={13} />} onClick={startEdit}>Edit</Button>}
          </Card>

          <Card title="Finance products" subtitle="Three separate facts: advertised officially by the lender, available through LOVEWANSHI, and shown publicly" action={<Button size="sm" variant="gold" icon={<Plus size={14} />} onClick={() => setProduct({ vehicle_category: 'tractor', new_or_used: 'both', official_status: 'pending', lovewanshi_status: 'pending', public_visible: true })}>Add product</Button>}>
            {products.length === 0 ? <p className="text-sm text-ink-faint">No products yet.</p> : (
              <ul className="divide-y divide-[#f0f2f5]">
                {products.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                    <span><b className="font-medium">{p.product_name}</b> <span className="text-ink-faint">· {PRODUCT_CATEGORIES.find((c) => c.id === p.vehicle_category)?.label}{p.new_or_used !== 'na' ? ` · ${p.new_or_used}` : ''}</span>
                      <span className="mt-1 flex flex-wrap gap-1.5">
                        <Badge tone={p.official_status === 'verified' ? 'green' : p.official_status === 'not_offered' ? 'red' : 'gray'}>{p.official_status === 'verified' ? `Official · verified ${p.last_verified_at ? fmtDate(p.last_verified_at) : ''}` : p.official_status === 'not_offered' ? 'Not offered' : 'Awaiting verification'}</Badge>
                        <Badge tone={p.lovewanshi_status === 'confirmed' ? 'teal' : p.lovewanshi_status === 'not_available' ? 'red' : 'gray'}>{p.lovewanshi_status === 'confirmed' ? 'Available via LOVEWANSHI' : p.lovewanshi_status === 'not_available' ? 'Not via LOVEWANSHI' : 'LOVEWANSHI availability pending'}</Badge>
                        {p.official_status === 'verified' && p.public_visible ? <Badge tone="navy">Public</Badge> : <Badge tone="gray">Not public</Badge>}
                      </span>
                      {p.source_note && <span className="block text-[11.5px] text-ink-faint">{p.source_note}</span>}
                    </span>
                    <span className="flex gap-1"><button type="button" aria-label={`Edit ${p.product_name}`} className="p-1 text-ink-soft hover:text-navy-700" onClick={() => setProduct(p)}><Pencil size={15} /></button><button type="button" aria-label={`Delete ${p.product_name}`} className="p-1 text-ink-soft hover:text-red-600" onClick={() => { if (confirm(`Delete ${p.product_name}?`)) void run('dp', () => remove('finance_partner_products', p.id), 'Product deleted'); }}><Trash2 size={15} /></button></span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title="Vehicle categories" subtitle="Vehicle pages show this partner only for categories you confirm and enable">
            <TableWrap>
              <table className="w-full min-w-[560px] text-sm">
                <thead className="bg-surface-muted text-left text-[11.5px] uppercase tracking-wider text-ink-faint"><tr><th className="px-4 py-2.5 font-normal">Category</th><th className="px-3 py-2.5 font-normal">Officially advertised</th><th className="px-3 py-2.5 font-normal">Confirmed via LOVEWANSHI</th><th className="px-3 py-2.5 font-normal">Show on vehicle pages</th></tr></thead>
                <tbody>{FIN_CATEGORIES.map((c) => {
                  const row = categories.find((x) => x.vehicle_category === c.id) ?? { partner_id: partner.id, vehicle_category: c.id, advertised: false, owner_confirmed: false, enabled: false, notes: null };
                  const upd = (patch: Partial<typeof row>) => { const r = { ...row, ...patch }; if (!r.owner_confirmed) r.enabled = false; void run('cat' + c.id, () => saveCategory({ partner_id: partner.id, vehicle_category: c.id, advertised: r.advertised, owner_confirmed: r.owner_confirmed, enabled: r.enabled, notes: r.notes, confirmed_by: actor }), 'Saved'); };
                  return (
                    <tr key={c.id} className="border-t border-[#f0f2f5]">
                      <td className="px-4 py-2.5">{c.label}</td>
                      <td className="px-3 py-2.5"><Toggle checked={row.advertised} onChange={(v) => upd({ advertised: v })} label={`${c.label} advertised`} /></td>
                      <td className="px-3 py-2.5"><Toggle checked={row.owner_confirmed} onChange={(v) => upd({ owner_confirmed: v })} label={`${c.label} confirmed`} /></td>
                      <td className="px-3 py-2.5"><span className={cn(!row.owner_confirmed && 'pointer-events-none opacity-40')}><Toggle checked={row.enabled} onChange={(v) => upd({ enabled: v })} label={`${c.label} enabled`} /></span></td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </TableWrap>
          </Card>

          <Card title="Lender-specific documents" subtitle="Shown publicly only when marked verified; otherwise the general checklist is shown">
            <ul className="mb-3 divide-y divide-[#f0f2f5] text-sm">{documents.map((x) => (
              <li key={x.id} className="flex items-center justify-between gap-2 py-2"><span>{x.document_name}{x.notes && <span className="text-ink-faint"> — {x.notes}</span>} {x.official_verified ? <Badge tone="green">Verified</Badge> : <Badge tone="gray">Not verified</Badge>}</span>
                <span className="flex gap-1"><Button size="sm" variant="ghost" onClick={() => void run('dv' + x.id, () => save('finance_partner_documents', { id: x.id, official_verified: !x.official_verified }), 'Saved')}>{x.official_verified ? 'Unverify' : 'Mark verified'}</Button><button type="button" aria-label="Delete document" className="p-1 text-ink-soft hover:text-red-600" onClick={() => void run('dd' + x.id, () => remove('finance_partner_documents', x.id), 'Removed')}><Trash2 size={14} /></button></span></li>
            ))}</ul>
            <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
              <Input aria-label="Document name" placeholder="Document name" value={doc.name} onChange={(e) => setDoc({ ...doc, name: e.target.value })} />
              <Input aria-label="Notes" placeholder="Notes" value={doc.notes} onChange={(e) => setDoc({ ...doc, notes: e.target.value })} />
              <label className="flex items-center gap-2 text-[13px]"><Toggle checked={doc.verified} onChange={(v) => setDoc({ ...doc, verified: v })} label="Verified" />Verified</label>
              <Button disabled={doc.name.trim().length < 2} onClick={() => void run('doc', () => save('finance_partner_documents', { partner_id: partner.id, document_name: doc.name.trim(), notes: doc.notes.trim() || null, official_verified: doc.verified, sort: documents.length }), 'Document added').then((ok) => ok && setDoc({ name: '', notes: '', verified: false }))}>Add</Button>
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <Card title="Verification workflow">
            <ol className="space-y-2">
              {VERIFICATION_STEPS.map((s, i) => (
                <li key={s.id} className="flex items-center gap-2 text-sm">
                  <span className={cn('flex h-6 w-6 items-center justify-center rounded-full text-[11px]', i <= idx ? 'bg-gold-500 text-white' : 'bg-surface-muted text-ink-faint')}>{i <= idx ? <Check size={13} /> : i + 1}</span>
                  <span className={i === idx ? 'font-medium' : i < idx ? '' : 'text-ink-faint'}>{s.label}</span>
                </li>
              ))}
            </ol>
            <div className="mt-4 flex flex-wrap gap-2">
              {next && <Button size="sm" variant="gold" onClick={() => setVerify({ to: next.id, note: '', evidence: '' })}>Move to “{next.label}”</Button>}
              {idx > 0 && <Button size="sm" variant="ghost" onClick={() => setVerify({ to: VERIFICATION_STEPS[idx - 1].id, note: '', evidence: '' })}>Step back</Button>}
            </div>
            <p className="mt-3 text-[12px] text-ink-faint">“Official information verified” needs the legal entity confirmed, a company type and the official website. “Partnership confirmed” marks the official LOVEWANSHI partner badge. Every step is recorded.</p>
            <ul className="mt-4 space-y-2 border-t border-line pt-3 text-[12.5px]">{verifications.map((v) => (
              <li key={v.id}><b className="font-medium">{VERIFICATION_STEPS.find((x) => x.id === v.to_status)?.label ?? v.to_status}</b> · {v.actor} · {fmtDate(v.created_at)}{v.note && <span className="block text-ink-soft">{v.note}</span>}{v.evidence_url && <a href={v.evidence_url} target="_blank" rel="noreferrer" className="text-navy-700 underline">Evidence</a>}</li>
            ))}</ul>
          </Card>

          <Card title="Partner portal access" subtitle="Bank or NBFC staff who can see enquiries assigned to this partner and its RC accounts">
            <ul className="mb-3 divide-y divide-[#f0f2f5] text-sm">{members.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{m.profile?.full_name ?? '—'}<span className="block text-[11.5px] text-ink-faint">{m.profile?.email} · {m.member_role === 'partner_admin' ? 'Partner admin' : 'Partner staff'}</span></span>
                <span className="flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => void run('mr' + m.id, () => setMember(m.id, m.member_role === 'partner_admin' ? 'partner_staff' : 'partner_admin', m.active), 'Role changed')}>{m.member_role === 'partner_admin' ? 'Make staff' : 'Make admin'}</Button>
                  <Button size="sm" variant={m.active ? 'ghost' : 'gold'} icon={m.active ? <EyeOff size={13} /> : <Eye size={13} />} onClick={() => void run('ma' + m.id, () => setMember(m.id, m.member_role, !m.active), m.active ? 'Access removed' : 'Access restored')}>{m.active ? 'Remove access' : 'Restore'}</Button>
                </span>
              </li>
            ))}</ul>
            {requests.filter((r) => r.status === 'pending').map((r) => (
              <div key={r.id} className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-gold-50 p-2.5 text-sm">
                <span>Request: {r.name} ({r.email}) as {r.member_role === 'partner_admin' ? 'admin' : 'staff'}</span>
                <span className="flex gap-1"><Button size="sm" variant="gold" onClick={() => void run('lr' + r.id, () => linkMember(partner.id, r.email, r.member_role), 'Access granted')}>Grant</Button><Button size="sm" variant="ghost" icon={<X size={13} />} onClick={() => void run('dr' + r.id, () => declineMemberRequest(r.id), 'Request declined')}>Decline</Button></span>
              </div>
            ))}
            <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
              <Input aria-label="Email of their website account" type="email" placeholder="Email of their website account" value={member.email} onChange={(e) => setMemberForm({ ...member, email: e.target.value })} />
              <Select aria-label="Role" value={member.role} onChange={(e) => setMemberForm({ ...member, role: e.target.value })} className="w-auto"><option value="partner_staff">Staff</option><option value="partner_admin">Admin</option></Select>
              <Button icon={<UserPlus size={14} />} disabled={!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(member.email)} onClick={() => void run('link', () => linkMember(partner.id, member.email.trim(), member.role), 'Access granted').then((ok) => ok && setMemberForm({ email: '', role: 'partner_staff' }))}>Grant access</Button>
            </div>
            <p className="mt-2 text-[12px] text-ink-faint">The person first signs up on the website. Granting access turns their account into a partner portal account for {partner.display_name} only.</p>
          </Card>

          <Card title="Contacts (private)" action={<Button size="sm" variant="outline" icon={<Plus size={13} />} onClick={() => setContact({ name: '', designation: '', branch: '', phone: '', email: '' })}>Add</Button>}>
            {contacts.length === 0 ? <p className="text-sm text-ink-faint">No contacts yet.</p> : <ul className="divide-y divide-[#f0f2f5] text-sm">{contacts.map((c) => (
              <li key={c.id} className="flex items-start justify-between gap-2 py-2"><span>{c.name}<span className="block text-[11.5px] text-ink-faint">{[c.designation, c.branch, c.phone, c.email].filter(Boolean).join(' · ')}</span></span><button type="button" aria-label="Delete contact" className="p-1 text-ink-soft hover:text-red-600" onClick={() => void run('dc' + c.id, () => remove('finance_partner_contacts', c.id), 'Contact removed')}><Trash2 size={14} /></button></li>
            ))}</ul>}
          </Card>
        </div>
      </div>

      <Modal open={!!verify} onClose={() => setVerify(null)} title={verify ? `Move to “${VERIFICATION_STEPS.find((x) => x.id === verify.to)?.label}”` : ''} footer={<><Button variant="ghost" onClick={() => setVerify(null)}>Cancel</Button><Button variant="gold" disabled={busy === 'verify'} onClick={() => verify && void run('verify', () => setVerification(partner.id, verify.to, verify.note.trim(), verify.evidence.trim()), 'Verification updated').then((ok) => ok && setVerify(null))}>Confirm</Button></>}>
        {verify && <div className="grid gap-4">
          <Field label="How was this verified?" hint="e.g. Checked the lender’s official website on 23 Dec 2026; partnership confirmed by the branch manager by email"><Textarea rows={3} value={verify.note} onChange={(e) => setVerify({ ...verify, note: e.target.value })} /></Field>
          <Field label="Evidence link (optional)"><Input value={verify.evidence} onChange={(e) => setVerify({ ...verify, evidence: e.target.value })} placeholder="https://…" /></Field>
        </div>}
      </Modal>

      <Modal open={!!product} onClose={() => setProduct(null)} size="lg" title={product?.id ? 'Edit product' : 'Add product'} footer={<><Button variant="ghost" onClick={() => setProduct(null)}>Cancel</Button><Button variant="gold" disabled={busy === 'product'} onClick={saveProduct}>Save product</Button></>}>
        {product && <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Product name" required className="sm:col-span-2"><Input value={product.product_name ?? ''} onChange={(e) => setProduct({ ...product, product_name: e.target.value })} /></Field>
          <Field label="Category"><Select value={product.vehicle_category} onChange={(e) => setProduct({ ...product, vehicle_category: e.target.value })}>{PRODUCT_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
          <Field label="New / used"><Select value={product.new_or_used} onChange={(e) => setProduct({ ...product, new_or_used: e.target.value })}><option value="both">New & used</option><option value="new">New</option><option value="used">Used</option><option value="na">Not applicable</option></Select></Field>
          <Field label="Official product URL" className="sm:col-span-2"><Input value={product.official_product_url ?? ''} onChange={(e) => setProduct({ ...product, official_product_url: e.target.value })} placeholder="https://…" /></Field>
          <Field label="Description" className="sm:col-span-3"><Textarea rows={2} value={product.product_description ?? ''} onChange={(e) => setProduct({ ...product, product_description: e.target.value })} /></Field>
          <Field label="Eligibility" className="sm:col-span-3"><Textarea rows={2} value={product.eligibility ?? ''} onChange={(e) => setProduct({ ...product, eligibility: e.target.value })} /></Field>
          {numField('interest_rate_min', 'Interest rate from (% p.a.)')}
          {numField('interest_rate_max', 'Interest rate up to (% p.a.)')}
          <Field label="Rate type"><Select value={product.interest_rate_type ?? ''} onChange={(e) => setProduct({ ...product, interest_rate_type: e.target.value || null })}><option value="">Not stated</option><option value="fixed">Fixed</option><option value="floating">Floating</option><option value="reducing">Reducing balance</option><option value="flat">Flat</option><option value="varies">Varies</option></Select></Field>
          {numField('loan_amount_min', 'Loan amount from (₹)')}
          {numField('loan_amount_max', 'Loan amount up to (₹)')}
          {numField('max_funding_pct', 'Maximum funding (%)')}
          {numField('min_tenure_months', 'Tenure from (months)')}
          {numField('maximum_tenure_months', 'Tenure up to (months)')}
          {numField('processing_fee_pct', 'Processing fee (%)')}
          {numField('processing_fee_amount', 'Processing fee (₹)')}
          {numField('documentation_charges', 'Documentation charges (₹)')}
          <Field label="Prepayment / foreclosure terms" className="sm:col-span-3"><Input value={product.foreclosure_terms ?? ''} onChange={(e) => setProduct({ ...product, foreclosure_terms: e.target.value })} /></Field>
          <Field label="Other charges" className="sm:col-span-3"><Input value={product.other_charges ?? ''} onChange={(e) => setProduct({ ...product, other_charges: e.target.value })} /></Field>
          <Field label="Officially advertised by the lender?"><Select value={product.official_status} onChange={(e) => setProduct({ ...product, official_status: e.target.value as ProductRow['official_status'] })}><option value="pending">Awaiting verification</option><option value="verified">Verified on official source</option><option value="not_offered">Not offered</option></Select></Field>
          <Field label="Date checked"><Input type="date" value={product.last_verified_at ?? ''} onChange={(e) => setProduct({ ...product, last_verified_at: e.target.value || null })} /></Field>
          <Field label="Available through LOVEWANSHI?"><Select value={product.lovewanshi_status} onChange={(e) => setProduct({ ...product, lovewanshi_status: e.target.value as ProductRow['lovewanshi_status'] })}><option value="pending">Not confirmed yet</option><option value="confirmed">Confirmed by the owner</option><option value="not_available">Not available via LOVEWANSHI</option></Select></Field>
          <Field label="Source note" className="sm:col-span-2"><Input value={product.source_note ?? ''} onChange={(e) => setProduct({ ...product, source_note: e.target.value })} /></Field>
          <label className="flex items-center gap-2 pt-6 text-sm"><Toggle checked={product.public_visible ?? true} onChange={(v) => setProduct({ ...product, public_visible: v })} label="Public" />Show publicly once verified</label>
          <p className="text-[12px] text-ink-faint sm:col-span-3">Rates and charges are shown as the lender’s published figures, never as rates offered by LOVEWANSHI. Leave anything you have not verified empty.</p>
        </div>}
      </Modal>

      <Modal open={!!contact} onClose={() => setContact(null)} title="Add contact" footer={<><Button variant="ghost" onClick={() => setContact(null)}>Cancel</Button><Button variant="gold" onClick={() => {
        if (!contact) return;
        if (contact.name.trim().length < 2) { toast('Enter a name', 'error'); return; }
        if (contact.phone && !/^[0-9+ -]{8,16}$/.test(contact.phone)) { toast('Check the phone number', 'error'); return; }
        if (contact.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact.email)) { toast('Check the email', 'error'); return; }
        void run('contact', () => save('finance_partner_contacts', { partner_id: partner.id, name: contact.name.trim(), designation: contact.designation || null, branch: contact.branch || null, phone: contact.phone || null, email: contact.email || null, is_primary: contacts.length === 0 }), 'Contact added').then((ok) => ok && setContact(null));
      }}>Save</Button></>}>
        {contact && <div className="grid gap-4 sm:grid-cols-2">
          {(['name', 'designation', 'branch', 'phone', 'email'] as const).map((k) => <Field key={k} label={k.charAt(0).toUpperCase() + k.slice(1)} required={k === 'name'}><Input value={contact[k]} onChange={(e) => setContact({ ...contact, [k]: e.target.value })} /></Field>)}
        </div>}
      </Modal>
    </>
  );
}
