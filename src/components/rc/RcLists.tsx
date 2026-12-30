/** Product categories and products for RC accounts. New ones are added here; nothing has to be programmed. */
import { useState } from 'react';
import { Eye, EyeOff, Pencil, Plus } from 'lucide-react';
import { Button, Card, Input } from '@/components/ui';
import { useStore } from '@/store/AppStore';
import { cn } from '@/lib/format';
import { rcError, rcSaveCategory, rcSaveProduct, type RcCategory, type RcProduct } from '@/services/rc';

export function ProductsPanel({ categories, products, onChanged }: { categories: RcCategory[]; products: RcProduct[]; onChanged: () => Promise<unknown> }) {
  const { toast } = useStore();
  const [cat, setCat] = useState('');
  const [names, setNames] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, msg: string, after?: () => void) => { setBusy(true); try { await fn(); toast(msg); after?.(); await onChanged(); } catch (x) { toast(rcError(x), 'error'); } finally { setBusy(false); } };
  const rename = (now: string, save: (n: string) => Promise<unknown>) => { const n = window.prompt('New name', now)?.trim(); if (n && n !== now) void run(() => save(n), 'Name changed'); };
  const icon = 'flex h-10 w-10 items-center justify-center rounded-md text-ink-faint hover:bg-brand-cream/70 hover:text-ink disabled:opacity-40';
  return (
    <Card title="Products" subtitle="What RC limits are used for. Hidden names stay in the old entries but cannot be chosen any more.">
      <form className="mb-5 flex max-w-md gap-2" onSubmit={(e) => { e.preventDefault(); if (cat.trim()) void run(() => rcSaveCategory(null, cat), 'Category added', () => setCat('')); }}>
        <Input value={cat} maxLength={80} placeholder="New category" aria-label="New category" onChange={(e) => setCat(e.target.value)} /><Button type="submit" variant="gold" disabled={busy || !cat.trim()} icon={<Plus size={15} />}>Add</Button>
      </form>
      <ul className="divide-y divide-line">{categories.map((c) => (
        <li key={c.id} className={cn('grid gap-3 py-4 md:grid-cols-[240px_1fr]', !c.active && 'opacity-60')}>
          <div className="flex items-center gap-1"><b className="font-semibold">{c.name}</b>
            <button type="button" className={icon} disabled={busy} aria-label={`Rename ${c.name}`} onClick={() => rename(c.name, (n) => rcSaveCategory(c.id, n, c.active))}><Pencil size={14} /></button>
            <button type="button" className={icon} disabled={busy} aria-label={`${c.active ? 'Hide' : 'Show'} ${c.name}`} onClick={() => void run(() => rcSaveCategory(c.id, c.name, !c.active), c.active ? 'Hidden' : 'Shown again')}>{c.active ? <EyeOff size={14} /> : <Eye size={14} />}</button></div>
          <div>
            <div className="flex flex-wrap gap-2">{products.filter((p) => p.category_id === c.id).map((p) => (
              <span key={p.id} className={cn('inline-flex items-center rounded-md border border-line pl-3 text-sm', !p.active && 'opacity-60')}><span data-no-translate>{p.name}</span>
                <button type="button" className={icon} disabled={busy} aria-label={`Rename ${p.name}`} onClick={() => rename(p.name, (n) => rcSaveProduct(p.id, c.id, n, p.active))}><Pencil size={13} /></button>
                <button type="button" className={cn(icon, '-ml-2')} disabled={busy} aria-label={`${p.active ? 'Hide' : 'Show'} ${p.name}`} onClick={() => void run(() => rcSaveProduct(p.id, c.id, p.name, !p.active), p.active ? 'Hidden' : 'Shown again')}>{p.active ? <EyeOff size={13} /> : <Eye size={13} />}</button></span>
            ))}</div>
            <form className="mt-2 flex max-w-sm gap-2" onSubmit={(e) => { e.preventDefault(); const n = names[c.id]?.trim(); if (n) void run(() => rcSaveProduct(null, c.id, n), 'Product added', () => setNames({ ...names, [c.id]: '' })); }}>
              <Input value={names[c.id] ?? ''} maxLength={120} placeholder="New product or model" aria-label={`New product in ${c.name}`} onChange={(e) => setNames({ ...names, [c.id]: e.target.value })} /><Button type="submit" variant="outline" disabled={busy || !names[c.id]?.trim()} icon={<Plus size={15} />}>Add</Button>
            </form>
          </div>
        </li>
      ))}</ul>
    </Card>
  );
}
