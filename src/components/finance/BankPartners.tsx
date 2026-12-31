import { useEffect, useMemo, useState } from 'react';
import { ImagePlus, Loader2, Plus } from 'lucide-react';
import { Badge, Button, Field, FileInput, Input, Modal, SearchBox, Select, Toggle } from '@/components/ui';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { EmptyBlock, ErrorBlock, LoadingBlock } from '@/components/service/ServiceUi';
import { PartnerLogo } from '@/pages/site/partners/FinancePartners';
import { useStore } from '@/store/AppStore';
import { COMPANY_TYPES, addBankPartner, errMessage, fetchPartners, setBankPartnerLogo, typeLabel, uploadLogo, useAsync, type PartnerRow } from '@/services/financePartners';

const LOGOS = 'image/png,image/jpeg,image/webp';
const spin = <Loader2 size={15} className="animate-spin" />;

/** The owner and the managers: name, type, logo, done. The company appears in the list of lenders, never as "official partner". */
export function AddBankPartner({ onClose, onDone }: { onClose: () => void; onDone: (id: string) => void }) {
  const { toast } = useStore();
  const [f, setF] = useState({ name: '', type: '', show: true });
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : ''), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const save = async () => {
    if (f.name.trim().length < 2) return setErr('Enter the name of the bank or finance company');
    if (!f.type) return setErr('Choose the type of company');
    setErr(''); setBusy(true);
    try {
      const id = await addBankPartner(f.name.trim(), f.type, file ? await uploadLogo(file) : null, f.show);
      toast('Bank partner added'); onDone(id);
    } catch (e) { setErr(errMessage(e)); setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="Add new bank partner" subtitle="A bank or finance company you work with"
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="gold" disabled={busy} icon={busy ? spin : undefined} onClick={() => void save()}>Add</Button></>}>
      <div className="space-y-4">
        <Field label="Name of the bank or finance company" required><Input value={f.name} maxLength={80} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Type" required><Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}><option value="">Choose…</option>{COMPANY_TYPES.filter((t) => t.id !== 'unverified').map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</Select></Field>
        <Field label="Logo (optional)" hint="PNG, JPG or WebP, up to 2 MB. Without a logo the name is shown."><FileInput accept={LOGOS} onFiles={(l) => { setFile(l[0] ?? null); setErr(''); }} /></Field>
        {preview && <div className="flex h-24 items-center justify-center rounded-md border border-line bg-white p-4"><img src={preview} alt="" className="max-h-full max-w-full object-contain" /></div>}
        <label className="flex items-center gap-3 text-sm"><Toggle checked={f.show} onChange={(show) => setF({ ...f, show })} label="Show on the website" />Show on the website</label>
        {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      </div>
    </Modal>
  );
}

/** Page of the managers. The owner has the full page (verification, products, portal access) under Finance Partners. */
export default function BankPartners() {
  const { toast } = useStore();
  const d = useAsync(fetchPartners, []);
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const [logoFor, setLogoFor] = useState<PartnerRow | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const list = (d.data ?? []).filter((p) => p.display_name.toLowerCase().includes(q.trim().toLowerCase()));
  const saveLogo = async () => {
    if (!logoFor || !file) return setErr('Choose a logo.');
    setBusy(true); setErr('');
    try { await setBankPartnerLogo(logoFor.id, await uploadLogo(file)); toast('Logo saved'); setLogoFor(null); void d.reload(); }
    catch (e) { setErr(errMessage(e)); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHeader title="Bank partners" sub="Banks and finance companies you work with" actions={<Button variant="gold" icon={<Plus size={15} />} onClick={() => setAdding(true)}>Add new bank partner</Button>} />
      <SearchBox value={q} onChange={setQ} placeholder="Search partners" className="mb-4 max-w-md" />
      {d.loading && <LoadingBlock />}
      {d.error && <ErrorBlock message={d.error} onRetry={d.reload} />}
      {d.data && !list.length && <EmptyBlock figure="loupe" title="No partners match" text="Try another search." />}
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{list.map((p) => (
        <li key={p.id} className="card flex items-center gap-4 p-4">
          <PartnerLogo p={{ display_name: p.display_name, slug: p.slug, logo_url: p.logo_authorized ? p.logo_url : null }} size={48} />
          <div className="min-w-0 flex-1">
            <p className="font-medium leading-snug text-ink" data-no-translate>{p.display_name}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink-faint">{typeLabel(p.company_type)}{!p.public_visibility && <Badge tone="gray">Hidden</Badge>}</p>
          </div>
          <Button size="sm" variant="outline" icon={<ImagePlus size={14} />} aria-label={`Logo of ${p.display_name}`} onClick={() => { setLogoFor(p); setFile(null); setErr(''); }}>Logo</Button>
        </li>
      ))}</ul>
      {adding && <AddBankPartner onClose={() => setAdding(false)} onDone={() => { setAdding(false); void d.reload(); }} />}
      <Modal open={!!logoFor} onClose={() => setLogoFor(null)} title="Change logo" subtitle={logoFor?.display_name}
        footer={<><Button variant="outline" onClick={() => setLogoFor(null)}>Cancel</Button><Button variant="gold" disabled={busy} icon={busy ? spin : undefined} onClick={() => void saveLogo()}>Save</Button></>}>
        <Field label="Logo" hint="PNG, JPG or WebP, up to 2 MB."><FileInput accept={LOGOS} onFiles={(l) => { setFile(l[0] ?? null); setErr(''); }} /></Field>
        {err && <p role="alert" className="mt-3 text-sm text-red-600">{err}</p>}
      </Modal>
    </>
  );
}
