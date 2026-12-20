/**
 * Hero and banner illustrations built from layered SVG so they can move in 3D depth.
 * Phase 2: swap any layer for a real photograph without changing the layout.
 */
import { VehicleArt } from './VehicleArt';
import { Layer, ParallaxStage } from './Motion';
import { cn } from '@/lib/format';

/** The Lovewanshi showroom building with signage (background layer). */
function ShowroomBuilding() {
  return (
    <svg viewBox="0 0 760 520" preserveAspectRatio="xMidYMax slice" className="h-full w-full" role="img" aria-label="Lovewanshi Enterprises and Auto Dealer showroom">
      <defs>
        <linearGradient id="sb-sky" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#dfe9ee" /><stop offset=".6" stopColor="#f4f0e4" /><stop offset="1" stopColor="#FAF8F2" /></linearGradient>
        <linearGradient id="sb-glass" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#cfdde6" /><stop offset=".5" stopColor="#8ea6b8" /><stop offset="1" stopColor="#5d7894" /></linearGradient>
        <linearGradient id="sb-fascia" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#073B32" /><stop offset="1" stopColor="#176B50" /></linearGradient>
        <linearGradient id="sb-floor" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#e9e4d8" /><stop offset="1" stopColor="#d9d2c2" /></linearGradient>
        <linearGradient id="sb-shine" x1="0" x2="1"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".55" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
      </defs>
      <rect width="760" height="520" fill="url(#sb-sky)" />
      {[[90, 70, 46], [250, 48, 34], [560, 62, 40]].map(([x, y, r], i) => (
        <g key={i} fill="#fff" opacity=".85"><ellipse cx={x} cy={y} rx={r} ry={r * 0.42} /><ellipse cx={x + r * 0.7} cy={y + 4} rx={r * 0.7} ry={r * 0.36} /><ellipse cx={x - r * 0.7} cy={y + 6} rx={r * 0.6} ry={r * 0.3} /></g>
      ))}
      {/* trees */}
      {[[40, 300], [86, 292], [132, 304], [700, 296], [740, 306]].map(([x, y], i) => (
        <g key={i}><rect x={x - 3} y={y} width="6" height="40" fill="#5b4a33" /><circle cx={x} cy={y - 8} r="26" fill="#3f7a52" /><circle cx={x + 12} cy={y + 2} r="18" fill="#2f6a46" /></g>
      ))}
      {/* building */}
      <path d="M150 140 L740 108 L740 360 L150 360 Z" fill="#f2efe8" />
      <rect x="170" y="196" width="560" height="164" fill="url(#sb-glass)" />
      {Array.from({ length: 11 }, (_, i) => <rect key={i} x={170 + i * 51} y="196" width="3" height="164" fill="#e7e3da" />)}
      <rect x="170" y="268" width="560" height="3" fill="#e7e3da" />
      <rect x="170" y="196" width="560" height="164" fill="url(#sb-shine)" opacity=".5" />
      <path d="M150 130 L740 96 L740 112 L150 146 Z" fill="#e3ddd0" />
      {/* signage block */}
      <path d="M330 70 L620 46 L620 176 L330 190 Z" fill="url(#sb-fascia)" />
      <path d="M330 70 L620 46 L620 54 L330 78 Z" fill="#C5A052" />
      <g transform="rotate(-4.7 475 118)">
        <text x="475" y="122" textAnchor="middle" fontFamily="'Playfair Display', Georgia, serif" fontWeight="700" fontSize="40" fill="#FAF8F2" letterSpacing="2">LOVEWANSHI</text>
        <text x="475" y="148" textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight="600" fontSize="12" fill="#D6C49A" letterSpacing="3">ENTERPRISES AND AUTO DEALER</text>
      </g>
      <rect x="150" y="360" width="590" height="8" fill="#cfc8b8" />
      {/* plaza */}
      <rect y="368" width="760" height="152" fill="url(#sb-floor)" />
      {Array.from({ length: 9 }, (_, i) => <path key={i} d={`M${i * 95 - 60} 520 L${200 + i * 50} 368`} stroke="#d0c8b6" strokeWidth="1.5" />)}
    </svg>
  );
}

/** Hero: showroom with SUV, tractor and JCB on separate depth layers that respond to the pointer. */
export function ShowroomHero({ className }: { className?: string }) {
  return (
    <ParallaxStage className={cn('relative h-full w-full overflow-hidden', className)}>
      <Layer depth={-8} className="absolute inset-[-12px]"><ShowroomBuilding /></Layer>
      <Layer depth={10} className="absolute bottom-[14%] left-[36%] w-[30%]"><div className="aspect-[480/300] animate-float [animation-delay:-2s]"><VehicleArt bare category="tractor" color="#c8262c" label="Red tractor" /></div></Layer>
      <Layer depth={14} className="absolute bottom-[10%] right-[-2%] w-[40%]"><div className="aspect-[480/300] animate-float [animation-delay:-4s]"><VehicleArt bare category="jcb" color="#f2b31b" flip label="Yellow JCB backhoe loader" /></div></Layer>
      <Layer depth={24} className="absolute bottom-[2%] left-[6%] w-[46%]"><div className="aspect-[480/300] animate-float"><VehicleArt bare category="car" color="#1f4a3f" label="Dark green SUV" /></div></Layer>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-black/10 to-transparent" />
    </ParallaxStage>
  );
}

/** Banner: car, tractor and JCB lined up on open farmland. Vehicles drive in when `play` turns true. */
export function FieldScene({ play }: { play: boolean }) {
  const cls = cn('absolute bottom-[6%] aspect-[480/300]', play ? 'animate-driveIn wheel-spin-once' : 'opacity-0');
  return (
    <div className="relative h-full w-full overflow-hidden">
      <svg viewBox="0 0 900 380" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          <linearGradient id="fs-sky" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#a9c9dc" /><stop offset=".7" stopColor="#e9efe8" /><stop offset="1" stopColor="#f7f1df" /></linearGradient>
        </defs>
        <rect width="900" height="380" fill="url(#fs-sky)" />
        {[[160, 60, 50], [520, 44, 40], [780, 74, 46]].map(([x, y, r], i) => (
          <g key={i} fill="#fff" opacity=".9"><ellipse cx={x} cy={y} rx={r} ry={r * 0.4} /><ellipse cx={x + r * 0.7} cy={y + 5} rx={r * 0.7} ry={r * 0.34} /></g>
        ))}
        <path d="M0 214 Q150 186 300 204 T600 196 T900 206 L900 260 L0 260 Z" fill="#6f9a5c" />
        {Array.from({ length: 14 }, (_, i) => <circle key={i} cx={i * 68 + 20} cy={206 - (i % 3) * 6} r={16 + (i % 4) * 4} fill={i % 2 ? '#3f7a52' : '#4c8a5c'} />)}
        <rect y="240" width="900" height="140" fill="#a8885a" />
        {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M${i * 90 - 120} 380 L${300 + i * 30} 240`} stroke="#94754a" strokeWidth="2" opacity=".6" />)}
      </svg>
      <div className={cls} style={{ left: '2%', width: '34%' }}><VehicleArt bare category="car" color="#c9ccd1" label="Silver car" /></div>
      <div className={cls} style={{ left: '33%', width: '30%', animationDelay: '250ms' }}><VehicleArt bare category="tractor" color="#c8262c" label="Red tractor" /></div>
      <div className={cls} style={{ left: '60%', width: '40%', animationDelay: '500ms' }}><VehicleArt bare category="jcb" color="#f2b31b" label="Yellow JCB" /></div>
    </div>
  );
}
