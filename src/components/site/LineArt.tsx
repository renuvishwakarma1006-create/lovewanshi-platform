import type { ReactNode } from 'react';
import { cn } from '@/lib/format';

export type LineKind = 'tractor' | 'car' | 'jcb' | 'harvester' | 'matador' | 'pickup' | 'gold';

const Wheel = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <g className="la-wheel" style={{ transformOrigin: `${x}px ${y}px` }}>
    <circle cx={x} cy={y} r={r} fill="var(--la-bg, #fff)" /><circle cx={x} cy={y} r={r * 0.4} />
    {[0, 72, 144, 216, 288].map((a) => <path key={a} className="fine" d={`M${x + r * 0.4 * Math.cos(a * Math.PI / 180)} ${y + r * 0.4 * Math.sin(a * Math.PI / 180)}L${x + r * 0.78 * Math.cos(a * Math.PI / 180)} ${y + r * 0.78 * Math.sin(a * Math.PI / 180)}`} />)}
  </g>
);

const ART: Record<LineKind, ReactNode> = {
  tractor: (<>
    <path d="M30 14H66M35 14L31 32M62 14V40M16 34C20 24 48 24 54 42H60L104 44V33C104 29 101 27 97 27L64 25" />
    <path className="fine" d="M88 26V12H91M74 31H98M74 36H98M44 26L48 20" />
    <Wheel x={36} y={48} r={18} /><Wheel x={95} y={56} r={10} />
  </>),
  car: (<>
    <path d="M14 55H8C7 45 8 39 14 37L34 34C42 24 48 20 58 20H70C80 20 86 26 94 34L108 37C113 39 114 47 112 55H106M42 55H80" />
    <path className="fine" d="M42 34C47 28 51 25 58 25H62V34ZM67 25H71C77 25 81 29 86 34H67ZM64 34V50M10 43H17M106 43H112" />
    <Wheel x={28} y={55} r={11} /><Wheel x={93} y={55} r={11} />
  </>),
  jcb: (<>
    <path d="M38 14H64V36H38ZM30 36H88V46H30V36M88 38L106 46M106 40V56H116L118 50M36 30L20 14L8 30L14 40H4L8 30" />
    <path className="fine" d="M43 19H59V31H43ZM68 30H84M72 36V30M94 36L88 24H72" />
    <Wheel x={42} y={54} r={13} /><Wheel x={84} y={57} r={10} />
  </>),
  harvester: (<>
    <path d="M10 22H64V46H10ZM64 14H84L88 44H64M88 40L100 52H116" />
    <path className="fine" d="M68 19H81L83 31H68ZM16 28H58M16 34H58M20 22V12H44V22" />
    <g className="la-wheel" style={{ transformOrigin: '108px 46px' }}><circle cx={108} cy={46} r={9} /><path className="fine" d="M99 46H117M108 37V55" /></g>
    <Wheel x={70} y={52} r={14} /><Wheel x={22} y={57} r={9} />
  </>),
  matador: (<>
    <path d="M16 55H8V20C8 16 10 14 14 14H88C94 14 97 17 99 22L108 38C111 40 112 43 112 47V55H106M40 55H80" />
    <path className="fine" d="M14 21H32V34H14ZM37 21H55V34H37ZM60 21H78V34H60ZM84 21H92L100 36H84ZM8 42H110" />
    <Wheel x={28} y={55} r={11} /><Wheel x={93} y={55} r={11} />
  </>),
  pickup: (<>
    <path d="M14 55H6V34H54V18H76C81 18 84 20 87 25L93 34L108 38C112 39 113 43 113 47V55H106M40 55H80" />
    <path className="fine" d="M60 23H75C78 23 80 25 82 28L86 34H60ZM10 40H50M10 46H50M58 34V52M106 43H112" />
    <Wheel x={27} y={55} r={11} /><Wheel x={93} y={55} r={11} />
  </>),
  gold: (<>
    <circle cx={42} cy={40} r={24} /><path className="fine" d="M42 22A18 18 0 1 0 60 40" />
    <path d="M34 17L42 5L50 17M34 17H50M74 58V34M108 58V34" /><path className="fine" d="M42 5V17" />
    <ellipse cx={91} cy={34} rx={17} ry={6} /><path d="M74 42C74 50 108 50 108 42M74 50C74 58 108 58 108 50M74 58C74 66 108 66 108 58" />
  </>),
};

/** Thin line drawings (our own): drawn when they come into view; on hover the wheels roll. Decoration only. */
export function LineArt({ kind, className, still }: { kind: LineKind; className?: string; still?: boolean }) {
  return (
    <svg viewBox="0 0 120 68" className={cn('line-art', className)} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...(still ? {} : { 'data-m': 'art' })}>
      <g className="la-body">{ART[kind]}</g>
    </svg>
  );
}

const KINDS: LineKind[] = ['tractor', 'car', 'jcb', 'harvester', 'matador', 'pickup'];
export const lineKind = (name?: string | null): LineKind | null => KINDS.find((k) => k === name) ?? null;
