/** Owner and managers: the photos of the website gallery. */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpToLine, Eye, EyeOff, ExternalLink, ImagePlus, Loader2, Pencil, RotateCw, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { Badge, Button, Card, EmptyState, Field, FileInput, InfoNote, Input, Modal, Select, Textarea, Toggle } from '@/components/ui';
import { useStore } from '@/store/AppStore';
import { api } from '@/services/live';
import { useAsync } from '@/services/serviceCentre';
import { fmtDate, now, toInputDate, yearProblem } from '@/lib/date';
import { publicError } from '@/lib/errors';
import { translatePhrase } from '@/i18n/domTranslate';
import { cn } from '@/lib/format';
import { GALLERY_KINDS, deletePhoto, kindLabel, loadAllPhotos, savePhoto, uploadPhoto, type GalleryKind, type GalleryPhoto } from '@/services/gallery';

/** The browser's own question box is outside the page, so it is translated here. */
const ask = (text: string) => window.confirm((document.documentElement.lang.startsWith('hi') && translatePhrase(text)) || text);

export default function GalleryAdmin() {
  const { state, toast } = useStore();
  const data = useAsync(loadAllPhotos, []);
  const [form, setForm] = useState<GalleryPhoto | 'new' | null>(null);
  const [busy, setBusy] = useState('');
  const list = data.data ?? [];
  const note = async (what: string, target: string) => { try { await api.log(state.session?.name ?? '', state.session?.role ?? 'manager', what, target); } catch { /* the photo is saved; only the note is missing */ } };
  const run = async (p: GalleryPhoto, fn: () => Promise<unknown>, msg: string, what: string) => { setBusy(p.id); try { await fn(); toast(msg); void note(what, p.title); await data.reload(); } catch (e) { toast(publicError(e), 'error'); } finally { setBusy(''); } };
  const icon = 'flex h-10 w-10 items-center justify-center rounded-md text-ink-faint transition hover:bg-brand-cream/70 hover:text-ink disabled:opacity-40';
  return (
    <>
      <PageHeader title="Gallery" sub="These photos turn on the home page. The gallery page shows them all."
        actions={<div className="flex flex-wrap gap-2 sm:flex-nowrap"><Link to="/gallery" className="btn btn-md btn-outline"><ExternalLink size={15} />See the page</Link><Button variant="gold" icon={<ImagePlus size={15} />} onClick={() => setForm('new')}>Add photo</Button></div>} />
      {data.error ? <Card><p role="alert" className="text-sm text-red-600">{data.error}</p></Card> : !data.data ? <p className="py-10 text-center text-sm text-ink-faint">Loading…</p> : list.length === 0 ? (
        <Card><EmptyState icon={<ImagePlus size={22} />} title="No photos yet" text="Add the first photo. The section appears on the home page as soon as there is one." action={<Button variant="gold" onClick={() => setForm('new')}>Add photo</Button>} /></Card>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{list.map((p, i) => (
          <li key={p.id} className={cn('card overflow-hidden', !p.published && 'opacity-70')}>
            <div className="relative aspect-[4/3] bg-brand-cream"><img src={p.thumb_url} alt={p.title} loading="lazy" className="h-full w-full object-cover" />{!p.published && <Badge tone="gray" className="absolute left-3 top-3">Hidden</Badge>}</div>
            <div className="p-4">
              <p className="truncate font-semibold" data-no-translate>{p.title}</p>
              <p className="mt-0.5 text-xs text-ink-faint"><span>{kindLabel(p.kind)}</span>{p.happened_on && <> · <span>{fmtDate(p.happened_on)}</span></>}</p>
              <div className="-ml-2 mt-2 flex items-center">
                <button type="button" className={icon} disabled={busy === p.id} aria-label={`Edit ${p.title}`} title="Edit" onClick={() => setForm(p)}><Pencil size={15} /></button>
                <button type="button" className={icon} disabled={busy === p.id} aria-label={`${p.published ? 'Hide' : 'Show'} ${p.title}`} title={p.published ? 'Hide' : 'Show'} onClick={() => void run(p, () => savePhoto(p.id, { published: !p.published }), p.published ? 'Hidden from the website' : 'Shown on the website', p.published ? 'hid the gallery photo' : 'showed the gallery photo')}>{p.published ? <EyeOff size={15} /> : <Eye size={15} />}</button>
                {i > 0 && <button type="button" className={icon} disabled={busy === p.id} aria-label={`Move ${p.title} to the front`} title="Move to the front" onClick={() => void run(p, () => savePhoto(p.id, { sort: Math.max(...list.map((x) => x.sort)) + 1 }), 'Moved to the front', 'moved to the front the gallery photo')}><ArrowUpToLine size={15} /></button>}
                <button type="button" className={cn(icon, 'ml-auto hover:text-red-600')} disabled={busy === p.id} aria-label={`Delete ${p.title}`} title="Delete" onClick={() => ask(`Delete the photo “${p.title}”? This cannot be undone.`) && void run(p, () => deletePhoto(p), 'Photo deleted', 'deleted the gallery photo')}><Trash2 size={15} /></button>
              </div>
            </div>
          </li>
        ))}</ul>
      )}
      {form && <PhotoForm photo={form === 'new' ? null : form} onClose={() => setForm(null)} onDone={(title) => { void note(form === 'new' ? 'added the gallery photo' : 'changed the gallery photo', title); setForm(null); void data.reload(); }} />}
    </>
  );
}

function PhotoForm({ photo, onClose, onDone }: { photo: GalleryPhoto | null; onClose: () => void; onDone: (title: string) => void }) {
  const { toast } = useStore();
  const [f, setF] = useState({ kind: (photo?.kind ?? 'sale') as GalleryKind, title: photo?.title ?? '', caption: photo?.caption ?? '', date: photo?.happened_on ?? '', published: photo?.published ?? true });
  const [file, setFile] = useState<File | null>(null);
  const [turn, setTurn] = useState(0);
  const [allowed, setAllowed] = useState(!!photo);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : ''), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const today = toInputDate(now().toISOString());
  const save = async () => {
    setErr('');
    if (!photo && !file) return setErr('Choose a photo.');
    if (f.title.trim().length < 2) return setErr('Write a short title.');
    if (f.date && (f.date > today || yearProblem(f.date, 1950))) return setErr('Check the date.');
    if (!allowed) return setErr('Please confirm that the people in the photo agree.');
    setBusy(true);
    try {
      const pic = file ? await uploadPhoto(file, turn, f.title) : {};
      await savePhoto(photo?.id ?? null, { ...pic, kind: f.kind, title: f.title.trim(), caption: f.caption.trim() || null, happened_on: f.date || null, published: f.published });
      toast(photo ? 'Photo saved' : 'Photo added to the gallery'); onDone(f.title.trim());
    } catch (e) { setErr(publicError(e)); setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={photo ? 'Edit photo' : 'Add photo'} subtitle="Shown to every visitor of the website"
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="gold" disabled={busy} icon={busy ? <Loader2 size={15} className="animate-spin" /> : undefined} onClick={() => void save()}>{busy && file ? 'Photo is uploading…' : photo ? 'Save changes' : 'Add to gallery'}</Button></>}>
      <div className="space-y-4">
        <Field label={photo ? 'Another photo (optional)' : 'Photo'} required={!photo} hint="JPG, PNG or WebP. It is made smaller automatically."><FileInput accept="image/jpeg,image/png,image/webp" onFiles={(l) => { setFile(l[0] ?? null); setTurn(0); setErr(''); }} /></Field>
        {(preview || photo) && <div className="flex items-end gap-3">
          <div className="flex h-52 flex-1 items-center justify-center overflow-hidden rounded-xl bg-brand-cream"><img src={preview || photo!.thumb_url} alt="" className="max-h-full max-w-full object-contain transition-transform duration-300" style={{ transform: `rotate(${turn}deg) scale(${turn % 180 ? 0.75 : 1})` }} /></div>
          {preview && <Button variant="outline" icon={<RotateCw size={15} />} onClick={() => setTurn((t) => (t + 90) % 360)}>Turn</Button>}
        </div>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="What is it?" required><Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as GalleryKind })}>{GALLERY_KINDS.map((k) => <option key={k.id} value={k.id}>{k.one}</option>)}</Select></Field>
          <Field label="Date (optional)"><Input type="date" value={f.date} max={today} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Title" required className="sm:col-span-2"><Input value={f.title} maxLength={120} placeholder="e.g. New tractor for a farmer from Pachore" onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
          <Field label="A few words (optional)" className="sm:col-span-2"><Textarea rows={2} value={f.caption} maxLength={500} onChange={(e) => setF({ ...f, caption: e.target.value })} /></Field>
        </div>
        <label className="flex items-center gap-3 text-sm"><Toggle checked={f.published} onChange={(v) => setF({ ...f, published: v })} label="Show on the website" />Show on the website</label>
        <label className="flex items-start gap-2.5 text-sm text-ink-soft"><input type="checkbox" className="mt-0.5 accent-[#C5A052]" checked={allowed} onChange={(e) => { setAllowed(e.target.checked); setErr(''); }} /><span>The people in the photo agree that it is shown on the website.</span></label>
        <InfoNote>Do not show number plates, documents or phone numbers in the photo.</InfoNote>
        {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      </div>
    </Modal>
  );
}
