import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { Badge, Button, Card, Field, FileInput, Input, Modal, SearchBox, Select, Textarea, Toggle } from '@/components/ui';
import { askDelete } from '@/components/ui/AskDelete';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { EmptyBlock, ErrorBlock, LoadingBlock } from '@/components/service/ServiceUi';
import { PartnerLogo } from '@/pages/site/partners/FinancePartners';
import { uploadPicture } from '@/services/gallery';
import { fmtDate, now, toInputDate, yearProblem } from '@/lib/date';
import { useStore } from '@/store/AppStore';
import { COMPANY_TYPES, addBankPartner, editBankPartner, errMessage, fetchPartner, fetchPartnerServices, fetchPartners, remove, save, typeLabel, uploadLogo, useAsync, type PartnerRow, type PartnerService } from '@/services/financePartners';

type Kind = PartnerService['kind'];
const ended = (s: PartnerService) => !!s.valid_until && s.valid_until < toInputDate(now().toISOString());
const IMAGES = 'image/png,image/jpeg,image/webp';
const spin = <Loader2 size={15} className="animate-spin" />;
function usePreview(file: File | null) {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : ''), [file]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return url;
}
const logoOf = (p: PartnerRow) => ({ display_name: p.display_name, slug: p.slug, logo_url: p.logo_authorized ? p.logo_url : null });

/** '' stays empty, www.x.com becomes https://www.x.com, null is not a web address. */
const webAddress = (v: string) => { const t = v.trim().replace(/^http:\/\//i, 'https://'), u = !t || /^https:\/\//i.test(t) ? t : `https://${t}`; return !u || /^https:\/\/[^\s/]+\.[^\s]{2,}$/i.test(u) ? u.replace(/^https/i, 'https') : null; };

/** Name, type, logo, shown or not: to add a company and to change it. It is never marked as "official partner" here. */
function PartnerForm({ partner, onClose, onDone }: { partner?: PartnerRow; onClose: () => void; onDone: (id: string) => void }) {
  const { toast } = useStore();
  const [f, setF] = useState({ name: partner?.display_name ?? '', type: partner?.company_type ?? '', show: partner?.public_visibility ?? true, about: partner?.description ?? '', website: partner?.official_website ?? '', support: partner?.customer_support_url ?? '' });
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const preview = usePreview(file);
  const submit = async () => {
    if (f.name.trim().length < 2) return setErr('Enter the name of the bank or finance company');
    if (!f.type) return setErr('Choose the type of company');
    const [website, support] = [webAddress(f.website), webAddress(f.support)];
    if (website === null || support === null) return setErr('Check the web address, e.g. www.example.com');
    setErr(''); setBusy(true);
    try {
      const logo = file ? await uploadLogo(file) : null;
      const id = partner ? (await editBankPartner(partner.id, { name: f.name.trim(), type: f.type, logo, show: f.show, about: f.about.trim(), website, support }), partner.id) : await addBankPartner(f.name.trim(), f.type, logo, f.show);
      toast(partner ? 'Bank partner saved' : 'Bank partner added'); onDone(id);
    } catch (e) { setErr(errMessage(e)); setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={partner ? 'Edit bank partner' : 'Add new bank partner'} subtitle="A bank or finance company you work with"
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="gold" disabled={busy} icon={busy ? spin : undefined} onClick={() => void submit()}>{partner ? 'Save' : 'Add'}</Button></>}>
      <div className="space-y-4">
        <Field label="Name of the bank or finance company" required><Input value={f.name} maxLength={80} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Type" required><Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}><option value="">Choose…</option>{COMPANY_TYPES.filter((t) => t.id !== 'unverified' || partner?.company_type === 'unverified').map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</Select></Field>
        <Field label={partner ? 'Another logo (optional)' : 'Logo (optional)'} hint={partner ? 'PNG, JPG or WebP, up to 2 MB. Empty: the logo stays as it is.' : 'PNG, JPG or WebP, up to 2 MB. Without a logo the name is shown.'}><FileInput accept={IMAGES} onFiles={(l) => { setFile(l[0] ?? null); setErr(''); }} /></Field>
        {preview ? <div className="flex h-24 items-center justify-center rounded-md border border-line bg-white p-4"><img src={preview} alt="" className="max-h-full max-w-full object-contain" /></div> : partner && <PartnerLogo p={logoOf(partner)} />}
        {partner && <>
          <Field label="About the company (optional)" hint="Customers see this text and both links on the website. Write only what is confirmed."><Textarea rows={3} value={f.about} maxLength={1500} onChange={(e) => setF({ ...f, about: e.target.value })} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Website (optional)"><Input inputMode="url" value={f.website} placeholder="www.example.com" onChange={(e) => setF({ ...f, website: e.target.value })} /></Field>
            <Field label="Customer support page (optional)"><Input inputMode="url" value={f.support} placeholder="www.example.com/help" onChange={(e) => setF({ ...f, support: e.target.value })} /></Field>
          </div>
        </>}
        <label className="flex items-center gap-3 text-sm"><Toggle checked={f.show} onChange={(show) => setF({ ...f, show })} label="Show on the website" />Show on the website</label>
        {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      </div>
    </Modal>
  );
}
export const AddBankPartner = (p: { onClose: () => void; onDone: (id: string) => void }) => <PartnerForm {...p} />;
export function EditBankPartner({ partner, onDone }: { partner: PartnerRow; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  return <><Button variant="gold" icon={<Pencil size={15} />} onClick={() => setOpen(true)}>Edit details</Button>{open && <PartnerForm partner={partner} onClose={() => setOpen(false)} onDone={() => { setOpen(false); onDone(); }} />}</>;
}

/** The services and schemes of one company: list, add, edit, delete. */
export function PartnerServices({ partner }: { partner: PartnerRow }) {
  const { toast } = useStore();
  const d = useAsync(() => fetchPartnerServices(partner.id), [partner.id]);
  const [form, setForm] = useState<PartnerService | Kind | null>(null);
  const del = async (s: PartnerService) => {
    if (!(await askDelete({ what: s.kind === 'scheme' ? 'Delete this scheme?' : 'Delete this service?', name: s.name }))) return;
    try { await remove('finance_partner_services', s.id); toast(s.kind === 'scheme' ? 'Scheme deleted' : 'Service deleted'); void d.reload(); } catch (e) { toast(errMessage(e), 'error'); }
  };
  return (
    <Card title="Services and schemes" subtitle="What this company offers. Customers see it on the website." action={<span className="flex flex-wrap gap-2"><Button size="sm" variant="gold" icon={<Plus size={14} />} onClick={() => setForm('service')}>Add service</Button><Button size="sm" variant="outline" icon={<Plus size={14} />} onClick={() => setForm('scheme')}>Add scheme</Button></span>}>
      {d.loading && !d.data && <LoadingBlock />}
      {d.error && <ErrorBlock message={d.error} onRetry={d.reload} />}
      {d.data && !d.data.length && <p className="text-sm text-ink-faint">No services or schemes yet. Add the first one.</p>}
      <ul className="divide-y divide-line/60">{d.data?.map((s) => (
        <li key={s.id} className="flex flex-wrap items-start gap-4 py-4 first:pt-0 last:pb-0">
          {s.photo_url && <img src={s.photo_url} alt="" loading="lazy" className="h-16 w-20 shrink-0 rounded-md border border-line bg-white object-contain" />}
          <div className="min-w-[11rem] flex-1">
            <p className="flex flex-wrap items-center gap-2 font-medium text-ink"><span data-no-translate>{s.name}</span>{s.kind === 'scheme' && <Badge tone="gold">Scheme</Badge>}{!s.published ? <Badge tone="gray">Hidden</Badge> : ended(s) && <Badge tone="red">Ended</Badge>}</p>
            {s.valid_until && <p className="mt-0.5 text-xs text-ink-faint">Valid until {fmtDate(s.valid_until)}</p>}
            {s.details && <p className="mt-1 line-clamp-4 whitespace-pre-line break-words text-sm text-ink-soft" data-no-translate>{s.details}</p>}
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" icon={<Pencil size={13} />} aria-label={`Edit ${s.name}`} onClick={() => setForm(s)}>Edit</Button>
            <Button size="sm" variant="outline" className="text-red-600" icon={<Trash2 size={13} />} aria-label={`Delete ${s.name}`} onClick={() => void del(s)}>Delete</Button>
          </div>
        </li>
      ))}</ul>
      {form && <ServiceForm partner={partner.id} kind={typeof form === 'string' ? form : form.kind} service={typeof form === 'string' ? undefined : form} onClose={() => setForm(null)} onDone={() => { setForm(null); void d.reload(); }} />}
    </Card>
  );
}
function ServiceForm({ partner, kind, service, onClose, onDone }: { partner: string; kind: Kind; service?: PartnerService; onClose: () => void; onDone: () => void }) {
  const { toast } = useStore();
  const [f, setF] = useState({ name: service?.name ?? '', details: service?.details ?? '', photo: service?.photo_url ?? null, show: service?.published ?? true, until: service?.valid_until ?? '' });
  const scheme = kind === 'scheme';
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const preview = usePreview(file);
  const submit = async () => {
    if (f.name.trim().length < 2) return setErr(scheme ? 'Enter the name of the scheme' : 'Enter the name of the service');
    if (scheme && f.until && yearProblem(f.until, 2020)) return setErr('Check the date.');
    setErr(''); setBusy(true);
    try {
      const photo_url = file ? await uploadPicture(file, 'partner-services') : f.photo;
      await save('finance_partner_services', { id: service?.id, partner_id: partner, kind, valid_until: (scheme && f.until) || null, name: f.name.trim(), details: f.details.trim() || null, photo_url, published: f.show });
      toast(scheme ? (service ? 'Scheme saved' : 'Scheme added') : service ? 'Service saved' : 'Service added'); onDone();
    } catch (e) { setErr(errMessage(e)); setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={scheme ? (service ? 'Edit scheme' : 'Add scheme') : service ? 'Edit service' : 'Add service'}
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="gold" disabled={busy} icon={busy ? spin : undefined} onClick={() => void submit()}>{busy && file ? 'The picture is uploading…' : service ? 'Save' : 'Add'}</Button></>}>
      <div className="space-y-4">
        <Field label={scheme ? 'Name of the scheme' : 'Name of the service'} required><Input value={f.name} maxLength={100} placeholder={scheme ? 'e.g. Festival offer on tractor loans' : 'e.g. Used tractor loan'} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Details (optional)" hint="Write only what the bank has confirmed."><Textarea rows={4} value={f.details} maxLength={1500} placeholder="e.g. loan amount, interest rate, loan period, papers needed" onChange={(e) => setF({ ...f, details: e.target.value })} /></Field>
        {scheme && <Field label="Valid until (optional)" hint="After this day customers do not see it any more."><Input type="date" value={f.until} onChange={(e) => setF({ ...f, until: e.target.value })} /></Field>}
        <Field label={f.photo ? 'Another picture (optional)' : 'Picture or leaflet (optional)'} hint="JPG, PNG or WebP. It is made smaller automatically."><FileInput accept={IMAGES} onFiles={(l) => { setFile(l[0] ?? null); setErr(''); }} /></Field>
        {(preview || f.photo) && <div className="flex h-40 items-center justify-center rounded-md border border-line bg-white p-3"><img src={preview || f.photo!} alt="" className="max-h-full max-w-full object-contain" /></div>}
        {f.photo && !file && <Button size="sm" variant="outline" icon={<X size={13} />} onClick={() => setF({ ...f, photo: null })}>Remove the picture</Button>}
        <label className="flex items-center gap-3 text-sm"><Toggle checked={f.show} onChange={(show) => setF({ ...f, show })} label="Show on the website" />Show on the website</label>
        {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      </div>
    </Modal>
  );
}

/** Managers: one company with its details and services. The owner has the full page (verification, products, portal access). */
export function BankPartner() {
  const { id = '' } = useParams();
  const d = useAsync(() => fetchPartner(id), [id]);
  if (d.error) return <ErrorBlock message={d.error} onRetry={d.reload} />;
  if (!d.data) return <LoadingBlock />;
  const p = d.data;
  return (
    <>
      <Link to="/app/manager/banks" className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink"><ArrowLeft size={14} />All bank partners</Link>
      <PageHeader title={<span data-no-translate>{p.display_name}</span>} sub={typeLabel(p.company_type)}
        actions={<>{p.public_visibility && <Link to={`/finance-partners/${p.slug}`} target="_blank" className="btn btn-md btn-outline"><ExternalLink size={15} />View public profile</Link>}<EditBankPartner partner={p} onDone={() => void d.reload()} /></>} />
      <div className="mb-5 flex items-center gap-3"><PartnerLogo p={logoOf(p)} size={64} />{!p.public_visibility && <Badge tone="gray">Hidden</Badge>}</div>
      <PartnerServices partner={p} />
    </>
  );
}

/** Managers: all companies. */
export default function BankPartners() {
  const d = useAsync(fetchPartners, []);
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const list = (d.data ?? []).filter((p) => p.display_name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <PageHeader title="Bank partners" sub="Banks and finance companies you work with" actions={<Button variant="gold" icon={<Plus size={15} />} onClick={() => setAdding(true)}>Add new bank partner</Button>} />
      <SearchBox value={q} onChange={setQ} placeholder="Search partners" className="mb-4 max-w-md" />
      {d.loading && !d.data && <LoadingBlock />}
      {d.error && <ErrorBlock message={d.error} onRetry={d.reload} />}
      {d.data && !list.length && <EmptyBlock figure="loupe" title="No partners match" text="Try another search." />}
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{list.map((p) => (
        <li key={p.id} className="card flex flex-col gap-4 p-4">
          <div className="flex flex-1 items-center gap-4">
            <PartnerLogo p={logoOf(p)} size={48} />
            <div className="min-w-0">
              <p className="font-medium leading-snug text-ink" data-no-translate>{p.display_name}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink-faint">{typeLabel(p.company_type)}{!p.public_visibility && <Badge tone="gray">Hidden</Badge>}</p>
            </div>
          </div>
          <Link to={`/app/manager/banks/${p.id}`} className="btn btn-sm btn-outline"><Pencil size={14} />Edit, services and schemes<span className="sr-only" data-no-translate> {p.display_name}</span></Link>
        </li>
      ))}</ul>
      {adding && <AddBankPartner onClose={() => setAdding(false)} onDone={() => { setAdding(false); void d.reload(); }} />}
    </>
  );
}
