/**
 * Vector vehicle illustrations used in Phase 1 in place of photographs, so the demo
 * never shows broken images. Phase 2: pass a real `src` (uploaded photo URL) and the
 * component renders the photo instead, keeping layouts unchanged.
 */
import { createContext, useContext, useId, type ReactNode } from 'react';

/** Per-instance gradient id prefix — shared ids break when the first SVG on the page is display:none. */
const GidCtx = createContext('va');
import type { VehicleCategory } from '@/types';
import { cn } from '@/lib/format';

export type Scene = 'studio' | 'dusk' | 'day' | 'field' | 'white';

function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt)));
  const r = f(n >> 16), g = f((n >> 8) & 255), b = f(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

function Wheel({ cx, cy, r, rim = '#c9ced6', lugs = false }: { cx: number; cy: number; r: number; rim?: string; lugs?: boolean }) {
  const gid = useContext(GidCtx);
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill="#16181d" />
      {lugs && <circle cx={cx} cy={cy} r={r - 3} fill="none" stroke="#2b2f37" strokeWidth={6} strokeDasharray="7 6" />}
      <circle cx={cx} cy={cy} r={r * 0.58} fill={rim} />
      <circle cx={cx} cy={cy} r={r * 0.58} fill={`url(#rimShade-${gid})`} />
      <circle cx={cx} cy={cy} r={r * 0.22} fill={shade(rim, -0.35)} />
      {[0, 60, 120, 180, 240, 300].map((a) => (
        <circle key={a} cx={cx + Math.cos((a * Math.PI) / 180) * r * 0.38} cy={cy + Math.sin((a * Math.PI) / 180) * r * 0.38} r={Math.max(1.5, r * 0.05)} fill={shade(rim, -0.45)} />
      ))}
    </g>
  );
}

const Glass = ({ d }: { d: string }) => (
  <g>
    <path d={d} fill={`url(#glass-${useContext(GidCtx)})`} />
    <path d={d} fill="none" stroke="#0b0f18" strokeWidth={2} strokeLinejoin="round" />
  </g>
);

function Tractor({ c }: { c: string }) {
  const dk = shade(c, -0.35), lt = shade(c, 0.25);
  return (
    <g>
      <rect x={96} y={64} width={124} height={9} rx={3} fill={dk} />
      <rect x={104} y={70} width={7} height={86} fill="#22252c" />
      <rect x={206} y={70} width={7} height={92} fill="#22252c" />
      <rect x={300} y={98} width={8} height={58} rx={2} fill="#22252c" />
      <rect x={297} y={94} width={14} height={8} rx={2} fill="#3a3f48" />
      <rect x={218} y={204} width={156} height={20} rx={4} fill="#2a2d33" />
      <path d="M204,204 L204,162 L378,150 Q402,149 404,170 L406,206 Z" fill={c} />
      <path d="M206,168 L380,156" stroke={lt} strokeWidth={3} opacity={0.7} />
      <path d="M206,190 L404,188" stroke={dk} strokeWidth={2} opacity={0.6} />
      <rect x={393} y={160} width={13} height={44} rx={3} fill="#1b1e24" />
      {[166, 174, 182, 190, 198].map((y) => <line key={y} x1={395} x2={404} y1={y} y2={y} stroke="#3c414b" strokeWidth={1.5} />)}
      <circle cx={398} cy={156} r={5} fill="#fff6d6" />
      <circle cx={398} cy={156} r={9} fill="#fff6d6" opacity={0.25} />
      <rect x={128} y={136} width={42} height={10} rx={4} fill="#1c1f25" />
      <rect x={160} y={110} width={8} height={30} rx={3} fill="#1c1f25" transform="rotate(-12 164 125)" />
      <path d="M188,166 L198,128" stroke="#1c1f25" strokeWidth={5} strokeLinecap="round" />
      <ellipse cx={199} cy={126} rx={14} ry={4} fill="none" stroke="#1c1f25" strokeWidth={4} transform="rotate(-18 199 126)" />
      <Wheel cx={150} cy={212} r={58} rim="#e3b23c" lugs />
      <path d="M82,214 A68,68 0 0 1 218,214 L206,214 A56,56 0 0 0 94,214 Z" fill={c} />
      <path d="M90,206 A62,62 0 0 1 120,160" stroke={lt} strokeWidth={3} fill="none" opacity={0.6} />
      <Wheel cx={364} cy={238} r={32} rim="#e3b23c" lugs />
      <path d="M326,222 A40,40 0 0 1 402,222" stroke={c} strokeWidth={8} fill="none" />
    </g>
  );
}

function Car({ c }: { c: string }) {
  const dk = shade(c, -0.3), lt = shade(c, 0.35);
  return (
    <g>
      <path d="M66,198 L72,186 Q80,176 98,174 L158,166 L198,126 Q208,116 226,116 L342,116 Q360,116 370,130 L402,170 L432,176 Q452,180 452,202 L452,236 L58,236 L58,210 Z" fill={c} />
      <path d="M150,170 L400,170" stroke={lt} strokeWidth={2} opacity={0.6} />
      <rect x={210} y={108} width={130} height={6} rx={3} fill="#22252c" />
      <Glass d="M212,128 L282,128 L282,166 L178,168 Z" />
      <Glass d="M292,128 L340,128 Q352,128 359,138 L384,166 L292,166 Z" />
      <path d="M287,128 L287,232" stroke={dk} strokeWidth={2} />
      <path d="M182,172 L182,232" stroke={dk} strokeWidth={1.5} opacity={0.7} />
      <rect x={236} y={180} width={18} height={4} rx={2} fill={dk} />
      <rect x={314} y={180} width={18} height={4} rx={2} fill={dk} />
      <path d="M58,214 L452,214 L452,236 L58,236 Z" fill="#23262d" />
      <path d="M432,184 L452,188 L452,198 L428,196 Z" fill="#fff6d6" />
      <path d="M60,190 L76,186 L74,200 L58,200 Z" fill="#c4262b" />
      <circle cx={140} cy={236} r={36} fill="#16181d" />
      <circle cx={354} cy={236} r={36} fill="#16181d" />
      <Wheel cx={140} cy={240} r={30} />
      <Wheel cx={354} cy={240} r={30} />
    </g>
  );
}

function Pickup({ c }: { c: string }) {
  const dk = shade(c, -0.3), lt = shade(c, 0.35);
  return (
    <g>
      <path d="M48,234 L48,178 L236,178 L236,234 Z" fill={c} />
      <rect x={44} y={172} width={196} height={8} rx={2} fill={dk} />
      <path d="M232,234 L232,128 Q234,118 246,118 L318,118 Q334,118 344,130 L374,170 L428,178 Q450,182 450,202 L450,234 Z" fill={c} />
      <path d="M236,172 L436,180" stroke={lt} strokeWidth={2} opacity={0.6} />
      <Glass d="M250,130 L316,130 Q326,130 333,140 L356,168 L250,168 Z" />
      <rect x={270} y={182} width={18} height={4} rx={2} fill={dk} />
      <path d="M44,212 L452,212 L452,234 L44,234 Z" fill="#23262d" />
      <path d="M430,184 L450,188 L450,198 L426,196 Z" fill="#fff6d6" />
      <rect x={44} y={184} width={8} height={16} rx={2} fill="#c4262b" />
      <circle cx={132} cy={236} r={35} fill="#16181d" />
      <circle cx={364} cy={236} r={35} fill="#16181d" />
      <Wheel cx={132} cy={240} r={29} />
      <Wheel cx={364} cy={240} r={29} />
    </g>
  );
}

function Matador({ c }: { c: string }) {
  const dk = shade(c, -0.3);
  return (
    <g>
      <path d="M38,238 L38,104 Q38,90 54,90 L368,90 Q388,90 397,106 L430,170 Q452,176 454,198 L454,238 Z" fill={c} />
      <path d="M38,98 L380,98" stroke={shade(c, 0.4)} strokeWidth={2} opacity={0.6} />
      {[0, 1, 2, 3, 4].map((i) => <Glass key={i} d={`M${58 + i * 62},108 h50 v42 h-50 Z`} />)}
      <Glass d="M376,108 L392,108 L422,168 L376,168 Z" />
      <path d="M38,176 L454,182" stroke="#c2b79c" strokeWidth={5} />
      <path d="M370,104 L370,236" stroke={dk} strokeWidth={2} />
      <rect x={350} y={190} width={14} height={4} rx={2} fill={dk} />
      <path d="M38,214 L454,214 L454,238 L38,238 Z" fill="#23262d" />
      <path d="M436,186 L454,190 L454,200 L432,198 Z" fill="#fff6d6" />
      <circle cx={118} cy={238} r={34} fill="#16181d" />
      <circle cx={374} cy={238} r={34} fill="#16181d" />
      <Wheel cx={118} cy={242} r={28} />
      <Wheel cx={374} cy={242} r={28} />
    </g>
  );
}

function Jcb({ c }: { c: string }) {
  const dk = shade(c, -0.35), lt = shade(c, 0.25);
  return (
    <g>
      <path d="M126,166 L112,152 L54,64 L74,54 L138,150 Z" fill={c} />
      <path d="M56,64 L76,58 L46,206 L30,200 Z" fill={dk} />
      <path d="M22,196 L52,202 L46,236 Q28,240 18,224 Z" fill="#2a2d33" />
      <rect x={92} y={196} width={12} height={66} fill="#2a2d33" />
      <rect x={84} y={258} width={28} height={8} rx={2} fill="#2a2d33" />
      <rect x={128} y={66} width={112} height={10} rx={3} fill={dk} />
      <rect x={134} y={74} width={6} height={130} fill="#22252c" />
      <rect x={228} y={74} width={6} height={130} fill="#22252c" />
      <Glass d="M142,80 L226,80 L226,164 L142,164 Z" />
      <path d="M232,206 L232,162 L360,156 Q376,156 378,172 L380,208 Z" fill={c} />
      <path d="M234,170 L364,164" stroke={lt} strokeWidth={3} opacity={0.6} />
      <rect x={128} y={164} width={110} height={44} rx={4} fill={c} />
      <rect x={290} y={110} width={8} height={48} rx={2} fill="#22252c" />
      <path d="M318,168 L446,204 L442,218 L312,186 Z" fill={c} />
      <path d="M426,200 L470,200 L478,262 L432,262 Q418,236 426,200 Z" fill={dk} />
      <path d="M432,258 L478,258" stroke="#16181d" strokeWidth={4} />
      <Wheel cx={176} cy={216} r={52} rim="#2a2d33" lugs />
      <path d="M118,216 A60,60 0 0 1 234,216" stroke={c} strokeWidth={10} fill="none" />
      <Wheel cx={346} cy={234} r={36} rim="#2a2d33" lugs />
      <path d="M304,226 A44,44 0 0 1 388,226" stroke={c} strokeWidth={8} fill="none" />
      <circle cx={376} cy={160} r={5} fill="#fff6d6" />
    </g>
  );
}

function Harvester({ c }: { c: string }) {
  const dk = shade(c, -0.35), lt = shade(c, 0.3);
  return (
    <g>
      <path d="M96,76 L36,40" stroke="#2a2d33" strokeWidth={10} strokeLinecap="round" />
      <path d="M86,110 L92,66 L256,66 L262,110 Z" fill={lt} />
      <path d="M92,74 L256,74" stroke={dk} strokeWidth={2} opacity={0.5} />
      <path d="M56,232 L56,122 Q56,110 70,110 L340,110 L352,232 Z" fill={c} />
      <path d="M58,150 L344,150" stroke="#c2b79c" strokeWidth={5} />
      <rect x={80} y={170} width={120} height={34} rx={4} fill={dk} opacity={0.5} />
      {[0, 1, 2, 3, 4, 5].map((i) => <line key={i} x1={88 + i * 18} x2={88 + i * 18} y1={174} y2={200} stroke={shade(c, -0.55)} strokeWidth={3} />)}
      <rect x={282} y={46} width={84} height={10} rx={3} fill={dk} />
      <Glass d="M290,56 L360,56 L368,112 L290,112 Z" />
      <path d="M338,210 L474,210 L480,258 L332,258 Z" fill={dk} />
      <path d="M340,214 L472,214" stroke="#c2b79c" strokeWidth={4} />
      {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => <path key={i} d={`M${346 + i * 15},258 l6,-12 l6,12`} fill="#c9ced6" />)}
      <circle cx={420} cy={196} r={28} fill="none" stroke="#2a2d33" strokeWidth={4} />
      {[0, 45, 90, 135].map((a) => <line key={a} x1={420 - Math.cos((a * Math.PI) / 180) * 28} y1={196 - Math.sin((a * Math.PI) / 180) * 28} x2={420 + Math.cos((a * Math.PI) / 180) * 28} y2={196 + Math.sin((a * Math.PI) / 180) * 28} stroke="#2a2d33" strokeWidth={3} />)}
      <path d="M352,180 L400,190" stroke="#2a2d33" strokeWidth={5} />
      <Wheel cx={290} cy={216} r={52} rim="#e3b23c" lugs />
      <Wheel cx={110} cy={240} r={30} rim="#e3b23c" lugs />
    </g>
  );
}

const SHAPES: Record<VehicleCategory, (p: { c: string }) => ReactNode> = { tractor: Tractor, car: Car, pickup: Pickup, matador: Matador, jcb: Jcb, harvester: Harvester };

function Backdrop({ scene, id }: { scene: Scene; id: string }) {
  if (scene === 'white') return (
    <g>
      <rect width={480} height={300} fill="#ffffff" />
    </g>
  );
  if (scene === 'day') return (
    <g>
      <rect width={480} height={300} fill={`url(#sky-${id})`} />
      <path d="M0,206 Q80,186 160,198 T320,192 T480,200 L480,300 L0,300 Z" fill="#c9c8c3" opacity={0.7} />
      <path d="M0,222 L480,222 L480,300 L0,300 Z" fill="#e4e3df" />
      {[236, 252, 272].map((y) => <line key={y} x1={0} x2={480} y1={y} y2={y} stroke="#d8d7d2" strokeWidth={1.5} />)}
    </g>
  );
  if (scene === 'field') return (
    <g>
      <rect width={480} height={300} fill={`url(#sky-${id})`} />
      <circle cx={380} cy={168} r={46} fill="#efece4" opacity={0.5} />
      <path d="M0,200 Q120,180 240,196 T480,190 L480,300 L0,300 Z" fill="#2b2b2a" opacity={0.55} />
      <path d="M0,220 L480,220 L480,300 L0,300 Z" fill="#7a7466" />
      {Array.from({ length: 10 }, (_, i) => <path key={i} d={`M${-40 + i * 60},300 L${200 + i * 10},220`} stroke="#6a6458" strokeWidth={2} opacity={0.6} />)}
    </g>
  );
  if (scene === 'dusk') return (
    <g>
      <rect width={480} height={300} fill={`url(#sky-${id})`} />
      <circle cx={392} cy={192} r={30} fill="#efece4" opacity={0.55} /><circle cx={392} cy={192} r={70} fill="#c2b79c" opacity={0.12} />
      <path d="M0,204 Q60,188 130,198 T260,190 T400,198 T480,192 L480,300 L0,300 Z" fill="#1b1b1b" />
      <path d="M0,224 L480,224 L480,300 L0,300 Z" fill="#111111" />
    </g>
  );
  return (
    <g>
      <rect width={480} height={300} fill={`url(#sky-${id})`} />
      <ellipse cx={240} cy={120} rx={260} ry={150} fill={`url(#spot-${id})`} />
      <path d="M0,226 L480,226 L480,300 L0,300 Z" fill={`url(#floor-${id})`} />
      <line x1={0} x2={480} y1={226} y2={226} stroke="#ffffff" strokeOpacity={0.08} />
    </g>
  );
}

// Noir palette: black studio, graphite dusk, warm-grey daylight, white showroom
const SKY: Record<Scene, [string, string, string]> = {
  studio: ['#060606', '#111111', '#1c1c1c'],
  dusk: ['#070707', '#2a2a29', '#8f8775'],
  day: ['#d9d9d6', '#ecebe8', '#f4f3f0'],
  field: ['#3a3a38', '#8c8a84', '#d8d2c2'],
  white: ['#ffffff', '#ffffff', '#f6f6f4'],
};

export function VehicleArt({ category, color = '#c8262c', scene = 'studio', flip, zoom, className, label, src, bare, box }: { category: VehicleCategory; color?: string; scene?: Scene; flip?: boolean; zoom?: boolean; className?: string; label?: string; src?: string; bare?: boolean; box?: { x: number; y: number; w: number; h: number } }) {
  const id = useId().replace(/:/g, '');
  if (src) return <img src={src} alt={label ?? category} className={cn('h-full w-full object-cover', className)} loading="lazy" />;
  const Shape = SHAPES[category];
  const [s0, s1, s2] = SKY[scene];
  const ground = 268;
  const tx = flip ? 'translate(480,0) scale(-1,1)' : undefined;
  const z = zoom ? 'translate(-200,-150) scale(1.7)' : 'translate(24,12) scale(0.9)';
  return (
    <svg viewBox="0 0 480 300" preserveAspectRatio={bare ? 'xMidYMax meet' : 'xMidYMid slice'} className={box ? undefined : cn('h-full w-full', className)} role="img" aria-label={label ?? `${category} illustration`}
      {...(box ? { x: box.x, y: box.y, width: box.w, height: box.h } : {})}>
      <defs>
        <linearGradient id={`sky-${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={s0} /><stop offset=".62" stopColor={s1} /><stop offset="1" stopColor={s2} />
        </linearGradient>
        <linearGradient id={`floor-${id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#1a1a1a" /><stop offset="1" stopColor="#050505" />
        </linearGradient>
        <linearGradient id={`glass-${id}`} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#8b8f96" /><stop offset=".45" stopColor="#24272c" /><stop offset=".5" stopColor="#4a4e55" /><stop offset="1" stopColor="#101114" />
        </linearGradient>
        <radialGradient id={`rimShade-${id}`} cx=".35" cy=".35" r=".8">
          <stop offset="0" stopColor="#fff" stopOpacity=".55" /><stop offset="1" stopColor="#000" stopOpacity=".25" />
        </radialGradient>
        <radialGradient id={`spot-${id}`}>
          <stop offset="0" stopColor="#ffffff" stopOpacity=".14" /><stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`shadow-${id}`}>
          <stop offset="0" stopColor="#000" stopOpacity={scene === 'white' || scene === 'day' ? 0.28 : 0.5} /><stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
      </defs>
      {!bare && <Backdrop scene={scene} id={id} />}
      <g transform={z}>
        <ellipse cx={250} cy={ground + 2} rx={230} ry={14} fill={`url(#shadow-${id})`} />
        <g transform={tx}>
          <GidCtx.Provider value={id}><Shape c={color} /></GidCtx.Provider>
        </g>
      </g>
    </svg>
  );
}

/** Panoramic hero illustration: harvester, tractor and SUV on a dusk field. */
export function HeroScene() {
  return (
    <svg viewBox="0 0 1400 600" preserveAspectRatio="xMidYMax slice" className="h-full w-full" role="img" aria-label="Tractor, harvester and SUV at dusk on a Madhya Pradesh farm">
      <defs>
        <linearGradient id="hs-sky" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#050505" /><stop offset=".5" stopColor="#1a1a1a" /><stop offset=".74" stopColor="#4a4844" /><stop offset=".86" stopColor="#a49c88" /></linearGradient>
        <linearGradient id="hs-ground" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#141414" /><stop offset="1" stopColor="#050505" /></linearGradient>
        <radialGradient id="hs-sun"><stop offset="0" stopColor="#f8f7f3" stopOpacity=".9" /><stop offset=".25" stopColor="#d2cab6" stopOpacity=".45" /><stop offset="1" stopColor="#c2b79c" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="1400" height="600" fill="url(#hs-sky)" />
      {Array.from({ length: 40 }, (_, i) => <circle key={i} cx={(i * 337) % 1400} cy={(i * 71) % 220} r={i % 5 === 0 ? 1.6 : 1} fill="#fff" opacity={0.35} />)}
      <circle cx="1060" cy="440" r="230" fill="url(#hs-sun)" />
      <circle cx="1060" cy="440" r="46" fill="#f8f7f3" opacity=".85" />
      <path d="M0,430 Q140,380 300,410 T620,400 T940,420 T1220,396 T1400,410 L1400,480 L0,480 Z" fill="#232322" />
      <path d="M0,450 Q200,420 420,445 T860,440 T1400,446 L1400,480 L0,480 Z" fill="#151515" />
      <rect y="474" width="1400" height="126" fill="url(#hs-ground)" />
      {Array.from({ length: 16 }, (_, i) => <path key={i} d={`M${-300 + i * 120},600 L${560 + i * 18},476`} stroke="#ffffff" strokeOpacity=".05" strokeWidth="2" />)}
      <g opacity=".95"><VehicleArt bare category="car" color="#9a9ca0" box={{ x: 20, y: 262, w: 420, h: 262 }} /></g>
      <VehicleArt bare category="car" color="#2c3e66" flip box={{ x: 960, y: 262, w: 420, h: 262 }} />
      <VehicleArt bare category="tractor" color="#c8262c" box={{ x: 390, y: 158, w: 610, h: 381 }} />
    </svg>
  );
}

/** Wide road scene: one vehicle in motion with speed lines (used as a full-bleed editorial image). */
export function RoadScene({ category = 'car', color = '#f2f2f0' }: { category?: VehicleCategory; color?: string }) {
  return (
    <svg viewBox="0 0 1400 540" preserveAspectRatio="xMidYMid slice" className="h-full w-full" role="img" aria-label="Vehicle on the highway">
      <defs>
        <linearGradient id="rs-sky" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#1a1a1a" /><stop offset=".6" stopColor="#2f2e2c" /><stop offset="1" stopColor="#4a4844" /></linearGradient>
        <linearGradient id="rs-road" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#2a2a29" /><stop offset="1" stopColor="#0e0e0e" /></linearGradient>
      </defs>
      <rect width="1400" height="540" fill="url(#rs-sky)" />
      <rect y="0" width="1400" height="120" fill="#141414" />
      {Array.from({ length: 9 }, (_, i) => <rect key={i} x={i * 170 - 40} y="120" width="14" height="230" fill="#111" opacity=".7" />)}
      <rect y="350" width="1400" height="190" fill="url(#rs-road)" />
      {Array.from({ length: 7 }, (_, i) => <rect key={i} x={i * 230 - 60} y="470" width="120" height="6" fill="#d8d7d2" opacity=".55" />)}
      {Array.from({ length: 14 }, (_, i) => <rect key={i} x={(i * 113) % 1300} y={360 + (i % 5) * 14} width={120 + (i % 3) * 60} height="2" fill="#fff" opacity=".08" />)}
      <VehicleArt bare category={category} color={color} box={{ x: 400, y: 150, w: 620, h: 388 }} />
    </svg>
  );
}
