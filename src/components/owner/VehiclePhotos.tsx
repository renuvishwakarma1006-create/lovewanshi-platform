/**
 * Photo manager for a vehicle listing (owner and manager).
 *
 * Photos are resized in the browser (longest side 1600 px, WebP, plus a 640-px copy for phones) so they load quickly on
 * mobile data, then uploaded to the public `catalog-media` bucket. Only the owner and
 * managers can upload there (storage policy). The first photo is the cover image.
 */
import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ImagePlus, Loader2, Star, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/format';

export const MAX_PHOTOS = 8;
const MAX_INPUT_BYTES = 15 * 1024 * 1024;

/** Downscale to at most `max` px on the longest side and re-encode as WebP (JPEG fallback). */
async function shrink(file: File, max = 1600): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error('This file is not a readable image.')); i.src = url; });
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale); canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/webp', 0.85));
    return blob ?? (await new Promise<Blob>((r, j) => canvas.toBlob((b) => (b ? r(b) : j(new Error('Could not process the image.'))), 'image/jpeg', 0.85)));
  } finally { URL.revokeObjectURL(url); }
}

/** Readable file name from the listing ("used-mahindra-605-novo-tractor"), for image search. */
const fileName = (hint?: string) => (hint ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'vehicle';

export function VehiclePhotos({ photos, onChange, nameHint }: { photos: string[]; onChange: (p: string[]) => void; nameHint?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(0);
  const [err, setErr] = useState('');

  const add = async (files: FileList | null) => {
    setErr('');
    const list = Array.from(files ?? []).filter((f) => /^image\/(jpeg|png|webp|heic|heif)$/i.test(f.type) || /\.(jpe?g|png|webp|heic)$/i.test(f.name));
    if (!list.length) return setErr('Choose JPG, PNG or WebP photos.');
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) return setErr(`A listing can have up to ${MAX_PHOTOS} photos.`);
    const take = list.slice(0, room);
    if (list.length > room) setErr(`Only the first ${room} photo${room > 1 ? 's were' : ' was'} added — a listing can have up to ${MAX_PHOTOS}.`);
    setBusy(take.length);
    const added: string[] = [];
    for (const f of take) {
      try {
        if (f.size > MAX_INPUT_BYTES) throw new Error(`${f.name} is larger than 15 MB.`);
        const blob = await shrink(f);
        const small = await shrink(f, 640);
        const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
        const name = `${fileName(nameHint)}-${crypto.randomUUID().slice(0, 8)}`;
        const month = new Date().toISOString().slice(0, 7);
        const put = (key: string, data: Blob) => supabase.storage.from('catalog-media').upload(key, data, { contentType: data.type, cacheControl: '31536000', upsert: false });
        // vehicles/v2/<month>/<readable-name>-<random>.webp with a 640-px copy (…-640.webp) that phones download instead.
        // The small copy is uploaded first; if that is not possible the photo goes to vehicles/<month>/ and is used as it is.
        const smallOk = small.type === blob.type && !(await put(`vehicles/v2/${month}/${name}-640.${ext}`, small)).error;
        const path = smallOk ? `vehicles/v2/${month}/${name}.${ext}` : `vehicles/${month}/${name}.${ext}`;
        const { error } = await put(path, blob);
        if (error) throw new Error(/row-level security|not authorized|403/i.test(error.message) ? 'Only the owner or a manager can upload photos.' : 'Upload failed. Check your connection and try again.');
        added.push(supabase.storage.from('catalog-media').getPublicUrl(path).data.publicUrl);
      } catch (e) {
        setErr((e as Error).message);
      } finally { setBusy((b) => b - 1); }
    }
    if (added.length) onChange([...photos, ...added]);
    if (input.current) input.current.value = '';
  };
  const move = (i: number, d: -1 | 1) => { const p = [...photos]; [p[i], p[i + d]] = [p[i + d], p[i]]; onChange(p); };
  const cover = (i: number) => onChange([photos[i], ...photos.filter((_, j) => j !== i)]);
  const remove = (i: number) => onChange(photos.filter((_, j) => j !== i));

  return (
    <div>
      <div className="grid grid-cols-3 gap-2">
        {photos.map((src, i) => (
          <div key={src} className={cn('group relative aspect-[4/3] overflow-hidden rounded-lg border bg-surface-muted', i === 0 ? 'border-gold-500 ring-2 ring-gold-200' : 'border-line')}>
            <img src={src} alt={`${nameHint || 'Vehicle'} – photo ${i + 1}`} className="h-full w-full object-cover" loading="lazy" />
            {i === 0 && <span className="absolute left-1 top-1 rounded-full bg-gold-500 px-1.5 py-0.5 text-[10px] font-semibold text-white">Cover</span>}
            <div className="absolute inset-x-0 bottom-0 flex justify-between bg-gradient-to-t from-black/60 to-transparent p-1 opacity-100 sm:opacity-0 sm:transition sm:group-hover:opacity-100">
              <div className="flex gap-0.5">
                {i > 0 && <button type="button" onClick={() => move(i, -1)} className="rounded bg-white/90 p-1 text-ink" aria-label="Move left"><ArrowLeft size={12} /></button>}
                {i < photos.length - 1 && <button type="button" onClick={() => move(i, 1)} className="rounded bg-white/90 p-1 text-ink" aria-label="Move right"><ArrowRight size={12} /></button>}
                {i > 0 && <button type="button" onClick={() => cover(i)} className="rounded bg-white/90 p-1 text-gold-700" aria-label="Make cover photo"><Star size={12} /></button>}
              </div>
              <button type="button" onClick={() => remove(i)} className="rounded bg-white/90 p-1 text-red-600" aria-label="Remove photo"><X size={12} /></button>
            </div>
          </div>
        ))}
        {Array.from({ length: busy }).map((_, i) => <div key={`b${i}`} className="flex aspect-[4/3] items-center justify-center rounded-lg border border-dashed border-line"><Loader2 size={18} className="animate-spin text-navy-700" /></div>)}
        {photos.length + busy < MAX_PHOTOS && (
          <button type="button" onClick={() => input.current?.click()} disabled={busy > 0}
            className="flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-navy-300 text-[11px] font-medium text-navy-700 hover:bg-navy-50 disabled:opacity-50">
            <ImagePlus size={18} />Add photos
          </button>
        )}
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic" multiple className="sr-only" onChange={(e) => void add(e.target.files)} aria-label="Upload vehicle photos" />
      <p className="mt-2 text-[11px] text-ink-faint">Up to {MAX_PHOTOS} photos. The first is the cover. Photos are resized automatically for fast loading.</p>
      {err && <p role="alert" className="mt-1 text-[12px] text-red-600">{err}</p>}
    </div>
  );
}
