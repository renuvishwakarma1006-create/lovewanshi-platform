/** The photo gallery of the website: vehicles handed over, proud moments, achievements. The owner and the managers fill it. */
import { supabase } from '@/lib/supabase';

export type GalleryKind = 'sale' | 'moment' | 'achievement';
export const GALLERY_KINDS: { id: GalleryKind; one: string; many: string }[] = [
  { id: 'sale', one: 'Vehicle delivered', many: 'Vehicles delivered' }, { id: 'moment', one: 'Proud moment', many: 'Proud moments' }, { id: 'achievement', one: 'Achievement', many: 'Achievements' },
];
export const kindLabel = (k: GalleryKind) => GALLERY_KINDS.find((x) => x.id === k)!.one;
export interface GalleryPhoto {
  id: string; kind: GalleryKind; title: string; caption: string | null; happened_on: string | null; photo_url: string; thumb_url: string; width: number; height: number; sort: number; published: boolean; created_at: string;
}
const read = async (all: boolean) => {
  let q = supabase.from('gallery_photos').select('*').order('sort', { ascending: false }).order('created_at', { ascending: false }).limit(500);
  if (!all) q = q.eq('published', true);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as GalleryPhoto[];
};
let shown: Promise<GalleryPhoto[]> | null = null;
/** Published photos, read once per visit. */
export const loadGallery = () => (shown ??= read(false).catch((e) => { shown = null; throw e; }));
export const loadAllPhotos = () => read(true);

/** Makes the picture smaller, turned as chosen (0, 90, 180, 270 degrees). A phone photo of 6 MB becomes about 200 KB. */
async function draw(img: HTMLImageElement, turn: number, max: number): Promise<{ blob: Blob; width: number; height: number }> {
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale), side = turn % 180 !== 0;
  const c = document.createElement('canvas'); c.width = side ? h : w; c.height = side ? w : h;
  const x = c.getContext('2d')!; x.translate(c.width / 2, c.height / 2); x.rotate((turn * Math.PI) / 180); x.drawImage(img, -w / 2, -h / 2, w, h);
  const to = (type: string, q: number) => new Promise<Blob | null>((r) => c.toBlob(r, type, q));
  const blob = (await to('image/webp', 0.84)) ?? (await to('image/jpeg', 0.86));
  if (!blob) throw new Error('This photo could not be read.');
  return { blob, width: c.width, height: c.height };
}
const openImage = (url: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('This photo could not be read. Please use JPG, PNG or WebP.')); i.src = url; });
/** One picture, made smaller, for a folder of the public store (the owner and the managers may write there). */
export async function uploadPicture(file: File, folder: string): Promise<string> {
  if (file.size > 20 * 1024 * 1024) throw new Error('The photo is larger than 20 MB.');
  const url = URL.createObjectURL(file);
  try {
    const { blob } = await draw(await openImage(url), 0, 1600), path = `${folder}/${crypto.randomUUID()}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`;
    const { error } = await supabase.storage.from('catalog-media').upload(path, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false });
    if (error) throw new Error('Upload failed. Check your connection and try again.');
    return supabase.storage.from('catalog-media').getPublicUrl(path).data.publicUrl;
  } finally { URL.revokeObjectURL(url); }
}
/** Uploads one photo in two sizes (large for the full view, small for the moving section and the grid). */
export async function uploadPhoto(file: File, turn: number, name: string): Promise<Pick<GalleryPhoto, 'photo_url' | 'thumb_url' | 'width' | 'height'>> {
  if (file.size > 20 * 1024 * 1024) throw new Error('The photo is larger than 20 MB.');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('This photo could not be read. Please use JPG, PNG or WebP.')); i.src = url; });
    const [big, small] = [await draw(img, turn, 1600), await draw(img, turn, 720)];
    const key = `gallery/${new Date().toISOString().slice(0, 7)}/${name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'photo'}-${crypto.randomUUID().slice(0, 8)}`;
    const put = async (b: Blob, tail: string) => {
      const path = `${key}${tail}.${b.type === 'image/webp' ? 'webp' : 'jpg'}`;
      const { error } = await supabase.storage.from('catalog-media').upload(path, b, { contentType: b.type, cacheControl: '31536000', upsert: false });
      if (error) throw new Error(/row-level security|not authorized|403/i.test(error.message) ? 'Only the owner or a manager can add photos.' : 'Upload failed. Check your connection and try again.');
      return supabase.storage.from('catalog-media').getPublicUrl(path).data.publicUrl;
    };
    return { photo_url: await put(big.blob, ''), thumb_url: await put(small.blob, '-s'), width: big.width, height: big.height };
  } finally { URL.revokeObjectURL(url); }
}
export async function savePhoto(id: string | null, row: Partial<Omit<GalleryPhoto, 'id' | 'created_at'>>) {
  const { error } = id ? await supabase.from('gallery_photos').update(row).eq('id', id) : await supabase.from('gallery_photos').insert(row);
  if (error) throw error;
  shown = null;
}
/** Takes the photo out of the gallery and deletes its two files. */
export async function deletePhoto(p: GalleryPhoto) {
  const { error } = await supabase.from('gallery_photos').delete().eq('id', p.id);
  if (error) throw error;
  shown = null;
  const keys = [p.photo_url, p.thumb_url].map((u) => u.split('/catalog-media/')[1]).filter((k) => k?.startsWith('gallery/')).map(decodeURIComponent);
  if (keys.length) await supabase.storage.from('catalog-media').remove(keys).catch(() => undefined);
}
