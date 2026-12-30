/**
 * Lightweight, dependency-free SVG charts.
 * Series colours follow a fixed, validated categorical order (never cycled by rank);
 * every chart has a legend (≥2 series), recessive grid and a hover tooltip.
 */
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/format';

export const SERIES = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)', 'var(--series-5)', 'var(--series-6)'];

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(280);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(200, Math.floor(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

const niceMax = (v: number) => {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
};

/** The top of the scale for things that are counted: a multiple of the number of lines, so that no line says 0.25 or 1.5. */
const countMax = (v: number, lines: number) => {
  const need = Math.max(1, Math.ceil(v / lines)), p = Math.pow(10, Math.floor(Math.log10(need)));
  return ([1, 2, 2.5, 3, 4, 5, 10].map((n) => n * p).find((n) => n >= need && Number.isInteger(n)) ?? need) * lines;
};
const asCount = (v: number) => String(v);

export interface Series { name: string; values: number[]; color?: string }

export function Legend({ items, className }: { items: { name: string; color: string; value?: ReactNode }[]; className?: string }) {
  return (
    <div className={cn('flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-ink-soft', className)}>
      {items.map((it) => (
        <span key={it.name} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: it.color }} />
          {it.name}
          {it.value !== undefined && <span className="font-semibold text-ink">{it.value}</span>}
        </span>
      ))}
    </div>
  );
}

function Tooltip({ x, y, w, children }: { x: number; y: number; w: number; children: ReactNode }) {
  const left = Math.min(Math.max(x, 70), w - 70);
  return (
    <div className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-navy-900 px-3 py-2 text-xs text-white shadow-lift" style={{ left, top: y - 10 }}>
      {children}
    </div>
  );
}

export function LineChart({ labels, series, height = 240, area = true, format = asCount, yTicks = 4 }: { labels: string[]; series: Series[]; height?: number; area?: boolean; format?: (v: number) => string; yTicks?: number }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hi, setHi] = useState<number | null>(null);
  const pad = { l: 44, r: 12, t: 12, b: 28 };
  const iw = w - pad.l - pad.r, ih = height - pad.t - pad.b;
  const top = Math.max(...series.flatMap((s) => s.values), 1), max = format === asCount ? countMax(top, yTicks) : niceMax(top);
  const x = (i: number) => pad.l + (labels.length === 1 ? iw / 2 : (i * iw) / (labels.length - 1));
  const y = (v: number) => pad.t + ih - (v / max) * ih;
  const colors = series.map((s, i) => s.color ?? SERIES[i]);
  const step = Math.ceil(labels.length / Math.max(2, Math.floor(iw / 64)));
  return (
    <div className="space-y-3" data-m="chart">
      {series.length > 1 && <Legend items={series.map((s, i) => ({ name: s.name, color: colors[i] }))} />}
      <div ref={ref} className="relative min-w-0 overflow-hidden" onMouseLeave={() => setHi(null)}>
        <svg width={w} height={height} role="img" aria-label={`Line chart: ${series.map((s) => s.name).join(', ')}`}>
          <defs>
            {series.map((_, i) => (
              <linearGradient key={i} id={`lg-${i}-${colors[i].replace(/\W/g, '')}`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor={colors[i]} stopOpacity=".18" />
                <stop offset="1" stopColor={colors[i]} stopOpacity="0" />
              </linearGradient>
            ))}
          </defs>
          {Array.from({ length: yTicks + 1 }, (_, k) => {
            const v = (max / yTicks) * k;
            return (
              <g key={k}>
                <line x1={pad.l} x2={w - pad.r} y1={y(v)} y2={y(v)} stroke="#efebe2" />
                <text x={pad.l - 8} y={y(v) + 4} textAnchor="end" className="fill-ink-faint text-[11px]" data-no-translate>{format(v)}</text>
              </g>
            );
          })}
          {labels.map((l, i) => (i % step === 0 || i === labels.length - 1) && (
            <text key={i} x={x(i)} y={height - 8} textAnchor="middle" className="fill-ink-faint text-[11px]">{l}</text>
          ))}
          {series.map((s, si) => {
            const d = s.values.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join(' ');
            return (
              <g key={s.name}>
                {area && <path className="c-area" d={`${d} L${x(s.values.length - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={`url(#lg-${si}-${colors[si].replace(/\W/g, '')})`} />}
                <path className="c-line" pathLength={1} d={d} fill="none" stroke={colors[si]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              </g>
            );
          })}
          {hi !== null && (
            <g>
              <line x1={x(hi)} x2={x(hi)} y1={pad.t} y2={pad.t + ih} stroke="#c3cfe6" strokeDasharray="3 3" />
              {series.map((s, si) => <circle key={si} cx={x(hi)} cy={y(s.values[hi])} r={4.5} fill={colors[si]} stroke="#fff" strokeWidth={2} />)}
            </g>
          )}
          {labels.map((_, i) => (
            <rect key={i} x={x(i) - iw / labels.length / 2} y={pad.t} width={iw / labels.length} height={ih} fill="transparent" onMouseEnter={() => setHi(i)} onTouchStart={() => setHi(i)} />
          ))}
        </svg>
        {hi !== null && (
          <Tooltip x={x(hi)} y={Math.min(...series.map((s) => y(s.values[hi])))} w={w}>
            <div className="mb-1 font-semibold">{labels[hi]}</div>
            {series.map((s, si) => (
              <div key={si} className="flex items-center gap-2 whitespace-nowrap">
                <span className="h-2 w-2 rounded-sm" style={{ background: colors[si] }} />{s.name}: <b>{format(s.values[hi])}</b>
              </div>
            ))}
          </Tooltip>
        )}
      </div>
    </div>
  );
}

export function BarChart({ labels, series, height = 240, stacked = false, format = asCount }: { labels: string[]; series: Series[]; height?: number; stacked?: boolean; format?: (v: number) => string }) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hi, setHi] = useState<number | null>(null);
  const pad = { l: 44, r: 8, t: 12, b: 28 };
  const iw = w - pad.l - pad.r, ih = height - pad.t - pad.b;
  const totals = labels.map((_, i) => (stacked ? series.reduce((a, s) => a + s.values[i], 0) : Math.max(...series.map((s) => s.values[i]))));
  const top = Math.max(...totals, 1), max = format === asCount ? countMax(top, 4) : niceMax(top);
  const band = iw / labels.length;
  const groupW = Math.min(band * 0.68, stacked ? 36 : 18 * series.length + 4);
  const barW = stacked ? groupW : (groupW - 2 * (series.length - 1)) / series.length;
  const y = (v: number) => pad.t + ih - (v / max) * ih;
  const colors = series.map((s, i) => s.color ?? SERIES[i]);
  const step = Math.ceil(labels.length / Math.max(2, Math.floor(iw / 56)));
  return (
    <div className="space-y-3" data-m="chart">
      {series.length > 1 && <Legend items={series.map((s, i) => ({ name: s.name, color: colors[i] }))} />}
      <div ref={ref} className="relative min-w-0 overflow-hidden" onMouseLeave={() => setHi(null)}>
        <svg width={w} height={height} role="img" aria-label="Bar chart">
          {Array.from({ length: 5 }, (_, k) => {
            const v = (max / 4) * k;
            return (
              <g key={k}>
                <line x1={pad.l} x2={w - pad.r} y1={y(v)} y2={y(v)} stroke="#efebe2" />
                <text x={pad.l - 8} y={y(v) + 4} textAnchor="end" className="fill-ink-faint text-[11px]" data-no-translate>{format(v)}</text>
              </g>
            );
          })}
          {labels.map((l, i) => {
            const gx = pad.l + band * i + (band - groupW) / 2;
            let acc = 0;
            return (
              <g key={i} opacity={hi === null || hi === i ? 1 : 0.45} className="transition-opacity">
                {series.map((s, si) => {
                  const v = s.values[i];
                  const h = (v / max) * ih;
                  const bx = stacked ? gx : gx + si * (barW + 2);
                  const by = stacked ? y(acc + v) : y(v);
                  acc += v;
                  const r = Math.min(4, barW / 2, h);
                  const isTop = !stacked || si === series.length - 1;
                  return h > 0 ? (
                    <path key={si} className="c-bar" style={{ ['--i' as string]: Math.min(i, 14) }} fill={colors[si]} stroke={stacked ? '#fff' : 'none'} strokeWidth={stacked ? 1.5 : 0}
                      d={isTop ? `M${bx},${by + h} V${by + r} Q${bx},${by} ${bx + r},${by} H${bx + barW - r} Q${bx + barW},${by} ${bx + barW},${by + r} V${by + h} Z` : `M${bx},${by} h${barW} v${h} h${-barW} Z`} />
                  ) : null;
                })}
                {(i % step === 0) && <text x={pad.l + band * i + band / 2} y={height - 8} textAnchor="middle" className="fill-ink-faint text-[11px]">{l}</text>}
                <rect x={pad.l + band * i} y={pad.t} width={band} height={ih} fill="transparent" onMouseEnter={() => setHi(i)} onTouchStart={() => setHi(i)} />
              </g>
            );
          })}
        </svg>
        {hi !== null && (
          <Tooltip x={pad.l + band * hi + band / 2} y={y(totals[hi])} w={w}>
            <div className="mb-1 font-semibold">{labels[hi]}</div>
            {series.map((s, si) => (
              <div key={si} className="flex items-center gap-2 whitespace-nowrap"><span className="h-2 w-2 rounded-sm" style={{ background: colors[si] }} />{s.name}: <b>{format(s.values[hi])}</b></div>
            ))}
            {stacked && series.length > 1 && <div className="mt-1 border-t border-white/15 pt-1">Total: <b>{format(totals[hi])}</b></div>}
          </Tooltip>
        )}
      </div>
    </div>
  );
}

export function HBarChart({ items, format = (v: number) => String(v), color = 'var(--series-1)', max: maxIn }: { items: { label: string; value: number; sub?: string }[]; format?: (v: number) => string; color?: string; max?: number }) {
  const max = maxIn ?? Math.max(...items.map((i) => i.value), 1);
  return (
    <ul className="space-y-3" data-m="chart">
      {items.map((it, i) => (
        <li key={it.label} className="group" title={`${it.label}: ${format(it.value)}`}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-[13px]">
            <span className="truncate text-ink-soft">{it.label}{it.sub && <span className="ml-1.5 text-xs text-ink-faint">{it.sub}</span>}</span>
            <span className="font-semibold tabular-nums text-ink">{format(it.value)}</span>
          </div>
          <div className="h-2 rounded-full bg-slate-100">
            <div className="c-hbar h-full rounded-full transition-[width] duration-700 group-hover:brightness-110" style={{ ['--i' as string]: Math.min(i, 8), width: `${(it.value / max) * 100}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function DonutChart({ data, size = 170, thickness = 22, center, format = (v: number) => String(v) }: { data: { name: string; value: number; color?: string }[]; size?: number; thickness?: number; center?: ReactNode; format?: (v: number) => string }) {
  const [hi, setHi] = useState<number | null>(null);
  const total = data.reduce((a, d) => a + d.value, 0) || 1;
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  let acc = 0;
  const colors = data.map((d, i) => d.color ?? SERIES[i % SERIES.length]);
  const mask = useId();
  return (
    <div className="flex flex-wrap items-center justify-center gap-5" data-m="chart">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" role="img" aria-label="Donut chart">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#efebe2" strokeWidth={thickness} />
          {/* the ring is uncovered once around; the parts keep their real size */}
          <mask id={mask}><circle className="c-ring" cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#fff" strokeWidth={thickness + 6} strokeDasharray={c} style={{ ['--c' as string]: c }} /></mask>
          <g mask={`url(#${mask})`}>
          {data.map((d, i) => {
            const len = (d.value / total) * c;
            const gap = data.length > 1 ? 2 : 0;
            const el = (
              <circle key={d.name} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={colors[i]} strokeWidth={hi === i ? thickness + 4 : thickness}
                strokeDasharray={`${Math.max(0, len - gap)} ${c}`} strokeDashoffset={-acc} className="cursor-pointer transition-[stroke-width,opacity]"
                onMouseEnter={() => setHi(i)} onMouseLeave={() => setHi(null)} />
            );
            acc += len;
            return el;
          })}
          </g>
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          {hi !== null ? (
            <>
              <span className="font-display text-xl font-semibold">{format(data[hi].value)}</span>
              <span className="max-w-[90px] text-[11px] leading-tight text-ink-faint">{data[hi].name} · {Math.round((data[hi].value / total) * 100)}%</span>
            </>
          ) : center}
        </div>
      </div>
      <ul className="min-w-[200px] flex-1 space-y-2">
        {data.map((d, i) => (
          <li key={d.name} className={cn('flex items-center justify-between gap-3 rounded-lg px-2 py-1 text-[13px] transition', hi === i && 'bg-brand-ivory')} onMouseEnter={() => setHi(i)} onMouseLeave={() => setHi(null)}>
            <span className="flex min-w-0 items-center gap-2 text-ink-soft"><span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: colors[i] }} /><span className="truncate">{d.name}</span></span>
            <span className="shrink-0 tabular-nums"><b className="text-ink">{format(d.value)}</b> <span className="text-ink-faint">· {Math.round((d.value / total) * 100)}%</span></span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Sparkline({ values, color = 'var(--series-1)', width = 96, height = 28 }: { values: number[]; color?: string; width?: number; height?: number }) {
  const max = Math.max(...values), min = Math.min(...values);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * width},${height - 2 - ((v - min) / (max - min || 1)) * (height - 4)}`).join(' ');
  return <svg width={width} height={height} aria-hidden><polyline points={pts} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" /></svg>;
}
