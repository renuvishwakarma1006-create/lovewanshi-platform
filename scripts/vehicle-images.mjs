// Smaller copies of vehicle photos, made at the end of every build (called from scripts/seo-build.mjs).
//
// Each photo of a vehicle on sale is downloaded from storage (read-only) and saved as 480-px and 800-px WebP copies in
// dist/vimg/<width>/<storage path>, served by this website. Nothing in storage or in the database is changed: the
// original photos keep their addresses. If a copy cannot be made (no network, unreadable file), that photo is skipped
// and its /vimg address falls back to the original photo (rewrite in vercel.json), so a page never shows a broken image.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { photoVariant, VARIANT_WIDTHS } from '../src/lib/vehicle-url.js';

export async function makeVehicleImages(vehicles, dist = 'dist') {
  let sharp;
  try { sharp = (await import('sharp')).default; } catch { console.warn('[images] sharp not available — vehicle photos are used at full size'); return { made: 0, failed: 0 }; }
  const urls = [...new Set(vehicles.flatMap((v) => v.photo_urls ?? []))].filter((u) => photoVariant(u, VARIANT_WIDTHS[0]));
  let made = 0; let failed = 0; let bytesIn = 0; let bytesOut = 0;
  const one = async (url) => {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const input = Buffer.from(await r.arrayBuffer());
      bytesIn += input.length;
      for (const w of VARIANT_WIDTHS) {
        const file = join(dist, photoVariant(url, w));
        if (existsSync(file)) continue;
        // never enlarged; quality chosen so the copy looks the same at its display size
        const out = await sharp(input).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: w <= 480 ? 70 : 74, effort: 5 }).toBuffer();
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, out);
        bytesOut += out.length; made++;
      }
    } catch (e) {
      failed++; console.warn(`[images] ${url.split('/').pop()} skipped (${e.message}) — the original photo is used`);
    }
  };
  // a few at a time, so a large stock does not overload the build machine
  for (let i = 0; i < urls.length; i += 4) await Promise.all(urls.slice(i, i + 4).map(one));
  console.log(`[images] ${made} smaller photo copies made from ${urls.length} photos (${Math.round(bytesIn / 1024)} KB originals → ${Math.round(bytesOut / 1024)} KB copies)${failed ? ` · ${failed} skipped` : ''}`);
  return { made, failed };
}
