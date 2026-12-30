/**
 * RC limit screens, shared by every role.
 *
 *   owner / manager : everything: RCs, utilization, limits, products, deleting an RC (the owner can take single rights
 *                     away from a manager; buttons only appear when the database allows them)
 *   employee        : read-only view of the finance partners the owner has shared
 *   bank            : their own company's RC accounts; they can confirm or dispute an entry
 *
 * Every limit is full again on the 1st of the month. Nothing here calculates official figures: the dashboard shows rc_overview() from the
 * database. Statements and trends are re-built from the ledger in integer paise.
 */
import { Roll } from '@/motion/parts';
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, CalendarClock, Download, FileText, History, IndianRupee, Landmark, Loader2, Paperclip, Pencil, Plus, Printer, RotateCcw, ShieldCheck, Trash2, Undo2, Wallet, XCircle } from 'lucide-react';
import { Badge, Button, Card, Field, FileInput, InfoNote, Input, Modal, Progress, Select, Tabs, Textarea } from '@/components/ui';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { TableWrap } from '@/components/dashboard/modules/common';
import { EmptyBlock, ErrorBlock, LoadingBlock } from '@/components/service/ServiceUi';
import { BarChart } from '@/components/charts';
import { useStore } from '@/store/AppStore';
import { useAsync } from '@/services/serviceCentre';
import { fmtDate, fmtDateTime, yearProblem } from '@/lib/date';
import { cn } from '@/lib/format';
import { buildXlsx, downloadBlob } from '@/lib/xlsx';
import {
  KIND_LABEL, SETTLEMENT_LABEL, buildStatement, countsIn, entryState, fetchAccessRows, fetchCategories, fetchDeletedRc, fetchDocuments, fetchLedger, fetchMyAccess, fetchOverview, fetchProducts, fetchRcActivity, fetchSettlements, monthlyTrend, openRcDocument, parseAmount,
  rcAddDocument, rcBase, rcError, rcRecord, rcRestoreAccount, rcSetAccess, rupee, rupeeShort, settlementOpen, toPaise, fromPaise, uploadRcDocument,
  type RcAccount, type RcCategory, type RcEntry, type RcKind, type RcRole, type RcSettlementStatus, type Statement,
} from '@/services/rc';
import { AccountModal, DeleteRcModal, UseModal, useTotals } from './RcForms';
import { SettlementList, SettlementModal, SettlementsPanel } from './RcSettlements';
import { ProductsPanel } from './RcLists';
import { Effect, FILES, monthText, nextRenewal, Row, thisMonth, today, type RcData } from './rcKit';

const monthName = (k: string) => new Date(`${k}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
const pctTone = (p: number | null) => (p === null ? 'navy' : p >= 90 ? 'red' : p >= 75 ? 'gold' : 'green') as 'red' | 'gold' | 'green' | 'navy';
const statusTone = (s: string) => (s === 'active' ? 'green' : s === 'suspended' ? 'amber' : 'gray') as 'green' | 'amber' | 'gray';

function sumBy(accounts: RcAccount[], k: keyof Pick<RcAccount, 'sanctioned' | 'outstanding' | 'recovered' | 'available' | 'pending_recovery' | 'utilized_total'>) {
  return fromPaise(accounts.reduce((a, x) => a + toPaise(x[k]), 0));
}

function useRcData(accountId?: string) {
  return useAsync(async () => {
    const [accounts, ledger, access, settlements, categories, products] = await Promise.all([fetchOverview(), fetchLedger(accountId), fetchMyAccess(), fetchSettlements(accountId), fetchCategories(), fetchProducts()]);
    const shown = new Set(accounts.map((a) => a.account_id)); // who may bring a deleted RC back can still read its entries: they belong to no list here
    return { accounts, ledger: ledger.filter((e) => shown.has(e.account_id)), access, settlements: settlements.filter((s) => shown.has(s.account_id)), categories, products } as RcData;
  }, [accountId]);
}

// ===================================================================== dashboard
export function RcHome({ role, embedded }: { role: RcRole; embedded?: boolean }) {
  const data = useRcData();
  const [partner, setPartner] = useState('all');
  const [category, setCategory] = useState('all');
  const [tab, setTab] = useState<'dashboard' | 'settlements' | 'reports' | 'products' | 'activity' | 'access'>('dashboard');
  const [form, setForm] = useState<'use' | 'settle' | 'account' | 'deleted' | null>(null);
  const [del, setDel] = useState<RcAccount | null>(null);
  if (data.loading && !data.data) return <LoadingBlock />;
  if (data.error || !data.data) return <ErrorBlock message={data.error} onRetry={data.reload} />;
  const { accounts, ledger, access, settlements, categories, products } = data.data;
  const staff = role === 'owner' || role === 'manager';
  const canCreate = access.some((a) => a.can_manage_limits), canRecord = accounts.some((a) => a.can_record && a.status !== 'closed');
  const partnersWithAccounts = Array.from(new Map(accounts.map((a) => [a.partner_id, a.partner_name])).entries());
  const shown = accounts.filter((a) => (partner === 'all' || a.partner_id === partner) && (category === 'all' || a.category_ids.includes(category) || !a.category_ids.length));
  const ids = new Set(shown.map((a) => a.account_id));
  const shownLedger = ledger.filter((e) => ids.has(e.account_id));
  const used = categories.filter((c) => accounts.some((a) => a.category_ids.includes(c.id)));
  const waiting = settlements.filter(settlementOpen).length;
  const tabs = [
    { id: 'dashboard' as const, label: 'Dashboard' }, { id: 'settlements' as const, label: 'Utilization of limit', count: waiting || undefined }, { id: 'reports' as const, label: 'Reports & statements' },
    ...(canCreate ? [{ id: 'products' as const, label: 'Products' }] : []), ...(staff ? [{ id: 'activity' as const, label: 'Activity' }] : []), ...(role === 'owner' ? [{ id: 'access' as const, label: 'Access & permissions' }] : []),
  ];
  const sub = role === 'bank' ? 'Your company’s RC limits with LOVEWANSHI. You can confirm or dispute an entry.' : role === 'employee' ? 'RC limits you have been given access to — view only' : 'Credit from banks and finance companies: what is used and what is left';
  const done = () => { setForm(null); void data.reload(); };
  const actions = <div className="flex flex-wrap gap-2 lg:flex-nowrap">
    {canRecord && <Button variant="gold" icon={<Wallet size={15} />} onClick={() => setForm('use')}>Utilize limit</Button>}
    {canRecord && <Button variant="outline" icon={<IndianRupee size={15} />} onClick={() => setForm('settle')}>Utilization of limit</Button>}
    {canCreate && <Button variant={canRecord ? 'outline' : 'gold'} icon={<Plus size={15} />} onClick={() => setForm('account')}>Add new RC</Button>}
  </div>;
  const deletedLink = canCreate && <p className="mt-5 text-right"><button type="button" className="inline-flex min-h-10 items-center gap-1.5 text-sm text-ink-faint hover:text-ink hover:underline" onClick={() => setForm('deleted')}><Undo2 size={14} />Deleted RCs</button></p>;

  return (
    <>
      {!embedded && <PageHeader title="RC Limits" sub={sub} actions={canRecord || canCreate ? actions : undefined} />}
      {embedded && (canRecord || canCreate) && <div className="mb-4 flex justify-end">{actions}</div>}
      <Tabs className="mb-5 overflow-x-auto" value={tab} onChange={setTab} tabs={tabs} />
      {tab === 'dashboard' && (accounts.length === 0 ? (
        <Card><EmptyBlock icon={<Landmark />} title="No RC to show"
          text={canCreate ? 'Add the first RC with its sanctioned limit. The full limit is available again on the 1st of every month.' : role === 'bank' ? 'LOVEWANSHI has not added an RC for your company yet.' : 'You have not been given access to any finance partner’s RC limits.'}
          action={canCreate ? <Button variant="gold" icon={<Plus size={15} />} onClick={() => setForm('account')}>Add new RC</Button> : undefined} />{deletedLink}</Card>
      ) : (
        <div className="space-y-5">
          {(partnersWithAccounts.length > 1 || used.length > 1) && (
            <div className="flex flex-wrap items-center gap-3">
              {partnersWithAccounts.length > 1 && <div className="flex flex-wrap gap-2" role="tablist" aria-label="Finance partner">
                {[['all', 'All partners'] as [string, string], ...partnersWithAccounts].map(([id, name]) => (
                  <button key={id} role="tab" aria-selected={partner === id} onClick={() => setPartner(id)}
                    className={cn('min-h-10 rounded-md border px-4 py-1.5 text-sm font-medium transition', partner === id ? 'border-navy-900 bg-navy-900 text-white' : 'border-line bg-white text-ink-soft hover:border-navy-300')}>{name}</button>
                ))}
              </div>}
              {used.length > 1 && <Select aria-label="Product category" value={category} onChange={(e) => setCategory(e.target.value)} className="h-10 w-full sm:ml-auto sm:w-60"><option value="all">All products</option>{used.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>}
            </div>
          )}
          {shown.length === 0 ? <Card><p className="py-8 text-center text-sm text-ink-faint">No RC account matches this choice.</p></Card> : <>
            <SummaryCards accounts={shown} />
            <Alerts accounts={shown} role={role} />
            <AccountsTable accounts={shown} role={role} showPartner={partner === 'all'} onDelete={setDel} />
            <ByProduct accounts={shown} categories={categories} />
            <div className="grid gap-5 xl:grid-cols-[1.2fr_1fr]">
              <TrendCard ledger={shownLedger} />
              <RecentCard ledger={shownLedger} accounts={accounts} role={role} />
            </div>
          </>}
          {deletedLink}
        </div>
      ))}
      {tab === 'settlements' && <SettlementsPanel settlements={settlements} accounts={accounts} role={role} onChanged={() => void data.reload()} />}
      {tab === 'reports' && <ReportsPanel accounts={accounts} ledger={ledger} categories={categories} />}
      {tab === 'products' && canCreate && <ProductsPanel categories={categories} products={products} onChanged={data.reload} />}
      {tab === 'activity' && staff && <ActivityPanel accounts={accounts} />}
      {tab === 'access' && role === 'owner' && <AccessPanel />}
      {form === 'use' && <UseModal accounts={accounts} categories={categories} products={products} isOwner={role === 'owner'} onClose={() => setForm(null)} onDone={done} />}
      {form === 'settle' && <SettlementModal accounts={accounts} role={role} onClose={() => setForm(null)} onDone={done} />}
      {form === 'account' && <AccountModal access={access} categories={categories} products={products} isOwner={role === 'owner'} onClose={() => setForm(null)} onDone={done} onLists={data.reload} />}
      {form === 'deleted' && <DeletedModal onClose={() => setForm(null)} onChanged={() => void data.reload()} />}
      {del && <DeleteRcModal account={del} onClose={() => setDel(null)} onDone={() => { setDel(null); void data.reload(); }} />}
    </>
  );
}

/** What was deleted, by whom and why, with the way back. */
function DeletedModal({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) {
  const { toast } = useStore();
  const list = useAsync(fetchDeletedRc, []);
  const [busy, setBusy] = useState('');
  const back = async (id: string) => { setBusy(id); try { await rcRestoreAccount(id); toast('RC brought back'); onChanged(); await list.reload(); } catch (x) { toast(rcError(x), 'error'); } finally { setBusy(''); } };
  return (
    <Modal open onClose={onClose} size="lg" title="Deleted RCs" subtitle="They can be brought back with all entries">
      {!list.data ? <p className="py-6 text-center text-sm text-ink-faint">{list.error ?? 'Loading…'}</p> : list.data.length === 0 ? <p className="py-6 text-center text-sm text-ink-faint">Nothing was deleted.</p> : (
        <ul className="divide-y divide-line">{list.data.map((r) => (
          <li key={r.account_id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="text-sm font-semibold" data-no-translate>{r.account_name} · {r.partner_name} · {rupee(r.sanctioned)}</p>
            <p className="text-xs text-ink-soft"><span>{r.reason}</span> · <span data-no-translate>{r.deleted_by_name}</span> · {fmtDate(r.deleted_at)}</p></div>
            <Button size="sm" variant="outline" disabled={busy === r.account_id} icon={<Undo2 size={13} />} onClick={() => void back(r.account_id)}>Bring back</Button></li>
        ))}</ul>
      )}
    </Modal>
  );
}

/** The limits by what they are for. A shared limit has its own line, so nothing is counted twice and the lines add up to the total. */
function ByProduct({ accounts, categories }: { accounts: RcAccount[]; categories: RcCategory[] }) {
  const total = useTotals(accounts);
  const name = (a: RcAccount) => categories.filter((c) => a.category_ids.includes(c.id)).map((c) => c.name).join(', ') || a.product_category || '';
  const groups = [...accounts.reduce((m, a) => { const k = name(a); m.set(k, [...(m.get(k) ?? []), a]); return m; }, new Map<string, RcAccount[]>())].sort((a, b) => sumBy(b[1], 'sanctioned') - sumBy(a[1], 'sanctioned'));
  if (groups.length < 2) return null;
  const cell = 'text-right tabular-nums';
  return (
    <Card title="By product" subtitle="A shared limit has its own line and is counted once" bodyClass="p-0 overflow-x-auto">
      <table className="table-x min-w-[720px]">
        <thead><tr><th>Product</th><th className="text-right">Sanctioned</th><th className="text-right">Utilized</th><th className="text-right">To confirm</th><th className="text-right">Available</th></tr></thead>
        <tbody>{groups.map(([k, l]) => (
          <tr key={k}><td><span className="font-medium">{k || 'All products'}</span>{l[0].category_ids.length > 1 && <Badge tone="gold" className="ml-2">Shared limit</Badge>}</td>
            <td className={cell}>{rupee(sumBy(l, 'sanctioned'))}</td><td className={cell}>{rupee(sumBy(l, 'outstanding'))}</td><td className={cell}>{rupee(sumBy(l, 'pending_recovery'))}</td><td className={cn(cell, 'font-semibold')}>{rupee(sumBy(l, 'available'))}</td></tr>
        ))}
          <tr className="font-semibold"><td>Total</td><td className={cell}>{rupee(total.sanctioned)}</td><td className={cell}>{rupee(total.outstanding)}</td><td className={cell}>{rupee(total.pending)}</td><td className={cell}>{rupee(total.available)}</td></tr></tbody>
      </table>
    </Card>
  );
}

function SummaryCards({ accounts }: { accounts: RcAccount[] }) {
  const s = sumBy(accounts, 'sanctioned'); const o = sumBy(accounts, 'outstanding'); const r = sumBy(accounts, 'recovered');
  const a = sumBy(accounts, 'available'); const p = sumBy(accounts, 'pending_recovery');
  const pct = s > 0 ? Math.round((o / s) * 10000) / 100 : null;
  return (
    <section className="card p-5 sm:p-7">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <div>
          <p className="text-base text-ink-faint">Available</p>
          <p className={cn('figure text-4xl sm:text-5xl', a < 0 ? 'text-red-700' : 'text-navy-900')}><Roll>{rupee(a)}</Roll></p>
        </div>
        <div className="sm:text-right">
          <p className="flex gap-1.5 text-base text-ink-faint sm:justify-end"><span>Total sanctioned limit</span> <b className="font-semibold tabular-nums text-ink">{rupee(s)}</b></p>
          <p className="flex gap-1.5 text-base text-ink-faint sm:justify-end"><span>Utilization</span> <b className={cn('font-semibold tabular-nums', pctTone(pct) === 'red' ? 'text-red-700' : 'text-ink')}>{pct === null ? '—' : `${pct.toFixed(2)}%`}</b></p>
        </div>
      </div>
      <LimitBar sanctioned={s} used={o} pending={p} className="mt-5 h-7" />
      <dl className="mt-5 grid grid-cols-2 gap-x-8 gap-y-4 lg:grid-cols-4">
        <LimitFigure label="Used this month" value={o} swatch="bg-navy-900" />
        <LimitFigure label="Waiting for confirmation" value={p} hint="Counts when it is confirmed" swatch="lw-hatch" />
        <LimitFigure label="Available" value={a} swatch="bg-[#dfe7e2]" />
        <LimitFigure label="Available again so far" value={r} hint="Since the start" />
      </dl>
      <p className="mt-4 flex items-center gap-2 border-t border-line pt-3 text-sm text-ink-soft"><RotateCcw size={15} className="shrink-0 text-gold-700" aria-hidden /><span>{`Renews automatically on ${fmtDate(nextRenewal())}: the full limit is available again.`}</span></p>
    </section>
  );
}

/** The whole limit as one bar: used, the part of it waiting for verification (striped), and what is still free. Display only. */
function LimitBar({ sanctioned, used, pending, className }: { sanctioned: number; used: number; pending: number; className?: string }) {
  const share = (v: number) => (sanctioned > 0 ? Math.min(100, Math.max(0, (v / sanctioned) * 100)) : 0);
  const usedW = share(used), pendW = Math.min(usedW, share(pending));
  return (
    <div className={cn('overflow-hidden rounded-sm bg-[#dfe7e2]', className)} aria-hidden>
      <div className="flex h-full origin-left animate-fillX">
        <span className={cn('h-full', used > sanctioned ? 'bg-red-700' : 'bg-navy-900')} style={{ width: `${usedW - pendW}%` }} />
        <span className="lw-hatch h-full" style={{ width: `${pendW}%` }} />
      </div>
    </div>
  );
}
function LimitFigure({ label, value, hint, swatch }: { label: string; value: number; hint?: string; swatch?: string }) {
  return (
    <div>
      <dt className="flex items-center gap-2 text-sm text-ink-faint">{swatch && <span className={cn('h-2.5 w-2.5 shrink-0', swatch)} aria-hidden />}{label}</dt>
      <dd className={cn('figure mt-0.5 text-lg sm:text-xl', value < 0 ? 'text-red-700' : 'text-ink')}><Roll>{rupee(value)}</Roll></dd>
      {hint && <dd className="text-xs text-ink-faint">{hint}</dd>}
    </div>
  );
}

function Alerts({ accounts, role }: { accounts: RcAccount[]; role: RcRole }) {
  const low = accounts.filter((a) => a.is_low && a.status !== 'closed');
  const expiring = accounts.filter((a) => a.days_to_expiry !== null && a.days_to_expiry <= 30 && a.status !== 'closed');
  const pending = accounts.filter((a) => a.pending_recovery > 0);
  if (!low.length && !expiring.length && !pending.length) return null;
  const base = rcBase(role);
  return (
    <div className="grid gap-3 lg:grid-cols-3">
      {low.length > 0 && <AlertBox tone="red" icon={<AlertTriangle size={18} />} title="Low available limit">{low.map((a) => <Link key={a.account_id} to={`${base}/${a.account_id}`} className="block hover:underline">{a.account_name} — {rupee(a.available)} left</Link>)}</AlertBox>}
      {expiring.length > 0 && <AlertBox tone="amber" icon={<CalendarClock size={18} />} title="Expiry & renewal">{expiring.map((a) => <Link key={a.account_id} to={`${base}/${a.account_id}`} className="block hover:underline">{a.account_name} — {a.days_to_expiry! < 0 ? `expired ${fmtDate(a.valid_to!)}` : `valid until ${fmtDate(a.valid_to!)}`}</Link>)}</AlertBox>}
      {pending.length > 0 && <AlertBox tone="navy" icon={<ShieldCheck size={18} />} title="Waiting for confirmation">{pending.map((a) => <Link key={a.account_id} to={`${base}/${a.account_id}`} className="block hover:underline">{a.account_name} — {rupee(a.pending_recovery)}</Link>)}</AlertBox>}
    </div>
  );
}
function AlertBox({ tone, icon, title, children }: { tone: 'red' | 'amber' | 'navy'; icon: ReactNode; title: string; children: ReactNode }) {
  const c = { red: 'text-red-700', amber: 'text-amber-800', navy: 'text-navy-900' }[tone];
  return <div className="card p-4 text-sm text-ink" role="status"><p className={cn('mb-1.5 flex items-center gap-2 font-semibold', c)}>{icon}{title}</p><div className="space-y-1">{children}</div></div>;
}

function AccountsTable({ accounts, role, showPartner, onDelete }: { accounts: RcAccount[]; role: RcRole; showPartner: boolean; onDelete: (a: RcAccount) => void }) {
  const canDelete = accounts.some((a) => a.can_manage_limits);
  return (
    <TableWrap>
      <table className="table-x min-w-[900px]">
        <thead><tr>{showPartner && <th>Finance partner</th>}<th>RC account</th><th className="text-right">Sanctioned</th><th className="text-right">Utilized</th><th className="text-right">To confirm</th><th className="text-right">Available</th><th className="w-[170px]">Utilization</th><th>Status</th>{canDelete && <th />}</tr></thead>
        <tbody>{accounts.map((a) => (
          <tr key={a.account_id}>
            {showPartner && <td>{a.partner_name}</td>}
            <td><Link to={`${rcBase(role)}/${a.account_id}`} className="font-medium text-navy-900 hover:underline">{a.account_name}</Link>
              <span className="block text-xs text-ink-faint">{[a.product_category, a.facility_ref, a.branch, a.account_number_last4 && `•••• ${a.account_number_last4}`].filter(Boolean).join(' · ') || '—'}</span>{a.category_ids.length > 1 && <Badge tone="gold" className="mt-1">Shared limit</Badge>}</td>
            <td className="text-right tabular-nums">{rupee(a.sanctioned)}</td>
            <td className="text-right tabular-nums">{rupee(a.outstanding)}</td>
            <td className="text-right tabular-nums">{a.pending_recovery > 0 ? <span className="text-gold-700">{rupee(a.pending_recovery)}</span> : '—'}</td>
            <td className={cn('text-right font-semibold tabular-nums', a.available < 0 ? 'text-red-600' : a.is_low ? 'text-amber-700' : 'text-ink')}>{rupee(a.available)}</td>
            <td><div className="flex items-center gap-2"><Progress value={Math.min(100, Math.max(0, a.utilization_pct ?? 0))} tone={pctTone(a.utilization_pct)} className="flex-1" /><span className="w-14 text-right text-xs tabular-nums">{a.utilization_pct === null ? '—' : `${a.utilization_pct.toFixed(1)}%`}</span></div></td>
            <td><Badge tone={statusTone(a.status)} className="capitalize">{a.status}</Badge>{a.days_to_expiry !== null && a.days_to_expiry < 0 && <Badge tone="red" className="ml-1">Expired</Badge>}</td>
            {canDelete && <td className="text-right">{a.can_manage_limits && <Button size="sm" variant="outline" className="text-red-600" icon={<Trash2 size={13} />} onClick={() => onDelete(a)}>Delete</Button>}</td>}
          </tr>
        ))}</tbody>
      </table>
    </TableWrap>
  );
}

function TrendCard({ ledger }: { ledger: RcEntry[] }) {
  const t = useMemo(() => monthlyTrend(ledger, 6), [ledger]);
  const empty = t.utilization.every((v) => v === 0) && t.recovered.every((v) => v === 0);
  return (
    <Card title="Limit used per month" subtitle="Last 6 months, after corrections">
      {empty ? <p className="py-10 text-center text-sm text-ink-faint">No limit was used in the last 6 months.</p>
        : <BarChart labels={t.keys.map(monthName)} series={[{ name: 'Utilized', values: t.utilization }, { name: 'Available again', values: t.recovered }]} format={(v) => rupeeShort(v)} />}
    </Card>
  );
}

function RecentCard({ ledger, accounts, role }: { ledger: RcEntry[]; accounts: RcAccount[]; role: RcRole }) {
  const name = (id: string) => accounts.find((a) => a.account_id === id)?.account_name ?? '';
  return (
    <Card title="Recent transactions">
      {ledger.length === 0 ? <p className="py-8 text-center text-sm text-ink-faint">No transactions yet.</p> : (
        <ul className="divide-y divide-line">{ledger.slice(0, 8).map((e) => {
          const st = entryState(e, ledger);
          return (
            <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0"><p className="truncate text-sm font-medium">{KIND_LABEL[e.kind]}</p>
                <p className="truncate text-xs text-ink-faint"><span data-no-translate>{e.txn_no}</span> · <Link to={`${rcBase(role)}/${e.account_id}`} className="hover:underline">{name(e.account_id)}</Link> · {fmtDate(e.txn_date)}</p></div>
              <div className="shrink-0 text-right"><p className="text-sm font-semibold tabular-nums">{rupee(e.amount)}</p><Badge tone={st.tone}>{st.label}</Badge></div>
            </li>
          );
        })}</ul>
      )}
    </Card>
  );
}

// ===================================================================== account page
export function RcAccountPage({ role }: { role: RcRole }) {
  const { id = '' } = useParams();
  const data = useRcData(id);
  const [form, setForm] = useState<null | 'use' | 'settle' | 'edit' | 'delete' | { kind: EntryKind; parent?: RcEntry }>(null);
  const go = useNavigate();
  const [range, setRange] = useState({ from: `${today().slice(0, 7)}-01`, to: today() });
  if (data.loading && !data.data) return <LoadingBlock />;
  if (data.error || !data.data) return <ErrorBlock message={data.error} onRetry={data.reload} />;
  const { accounts, ledger, access, settlements, categories, products } = data.data;
  const acc = accounts.find((a) => a.account_id === id);
  const back = <Link to={rcBase(role)} className="mb-4 inline-flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink"><ArrowLeft size={15} />All RCs</Link>;
  if (!acc) return <>{back}<Card><EmptyBlock icon={<Landmark />} title="RC not found" text="It does not exist, or you do not have access to it." /></Card></>;
  const closed = acc.status === 'closed', close = () => setForm(null);
  const done = () => { setForm(null); void data.reload(); };
  const only = products.filter((p) => acc.product_ids.includes(p.id)).map((p) => p.name).join(', ');

  return (
    <>
      {back}
      <PageHeader title={acc.account_name} sub={[acc.partner_name, acc.product_category, acc.branch].filter(Boolean).join(' · ')}
        actions={acc.can_manage_limits ? <div className="flex flex-wrap gap-2"><Button variant="outline" icon={<Pencil size={15} />} onClick={() => setForm('edit')}>Edit details</Button><Button variant="outline" className="text-red-600" icon={<Trash2 size={15} />} onClick={() => setForm('delete')}>Delete RC</Button></div> : undefined} />
      <div className="mb-5 flex flex-wrap items-center gap-2 text-sm">
        <Badge tone={statusTone(acc.status)} className="capitalize">{acc.status}</Badge>
        {acc.category_ids.length > 1 && <Badge tone="gold">Shared limit</Badge>}
        {acc.account_number_last4 && <Badge tone="gray"><span data-no-translate>A/c •••• {acc.account_number_last4}</span></Badge>}
        {acc.valid_to && <Badge tone={acc.days_to_expiry! < 0 ? 'red' : acc.days_to_expiry! <= 30 ? 'amber' : 'gray'}>{acc.days_to_expiry! < 0 ? 'Expired' : 'Valid until'} {fmtDate(acc.valid_to)}</Badge>}
        <Badge tone="gray">Low-limit alert below {acc.low_limit_pct}%</Badge>
        {role === 'employee' ? <Badge tone="navy">View only</Badge> : null}
      </div>
      <SummaryCards accounts={[acc]} />
      <p className="mt-2 flex flex-wrap gap-x-5 text-xs text-ink-faint"><span>Total used since the start: <b className="text-ink-soft">{rupee(acc.utilized_total)}</b></span>
        {acc.held_amount > 0 && <span>Held back: <b className="text-ink-soft">{rupee(acc.held_amount)}</b></span>}{acc.overdraft_limit > 0 && <span>Overdraft allowed: <b className="text-ink-soft">{rupee(acc.overdraft_limit)}</b></span>}</p>

      {!closed && (acc.can_record || acc.can_manage_limits) && (
        <Card className="mt-5" title="Record" subtitle="Every entry is checked by the system and kept permanently. Mistakes are corrected with a new entry.">
          <div className="flex flex-wrap gap-2">
            {acc.can_record && <Button variant="gold" icon={<Wallet size={15} />} onClick={() => setForm('use')}>Utilize limit</Button>}
            {acc.can_record && <Button variant="outline" icon={<IndianRupee size={15} />} onClick={() => setForm('settle')}>Utilization of limit</Button>}
            {acc.can_manage_limits && <Button variant="outline" icon={<Plus size={15} />} onClick={() => setForm({ kind: 'limit_enhancement' })}>Enhance limit</Button>}
            {acc.can_manage_limits && <Button variant="outline" icon={<XCircle size={15} />} onClick={() => setForm({ kind: 'limit_reduction' })}>Reduce limit</Button>}
            {acc.can_manage_limits && <Button variant="outline" icon={<RotateCcw size={15} />} onClick={() => setForm({ kind: 'limit_renewal' })}>Renew limit</Button>}
          </div>
        </Card>
      )}

      {settlements.length > 0 && <Card className="mt-5" title="Utilization of limit" subtitle="An amount counts when it is confirmed"><SettlementList settlements={settlements} accounts={accounts} role={role} onChanged={() => void data.reload()} /></Card>}

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card title="Details">
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <Row k="Products" v={<><span>{acc.product_category ?? 'All products'}</span>{only && <span data-no-translate> ({only})</span>}</>} />
            <Row k="Valid" v={<><span>{acc.valid_from ? fmtDate(acc.valid_from) : '—'}</span> – <span>{acc.valid_to ? fmtDate(acc.valid_to) : '—'}</span></>} />
            <Row k="DSA code" v={acc.facility_ref ?? '—'} /><Row k="Interest rate" v={acc.interest_rate === null ? '—' : `${acc.interest_rate}% per year`} />
          </dl>
          {acc.repayment_terms && <div className="mt-3 text-sm"><p className="text-ink-faint">Terms and repayment conditions</p><p className="whitespace-pre-line">{acc.repayment_terms}</p></div>}
          {acc.internal_notes && <div className="mt-3 rounded-xl bg-brand-ivory p-3 text-sm"><p className="text-xs text-ink-faint">Internal notes (only your own staff)</p><p className="whitespace-pre-line">{acc.internal_notes}</p></div>}
        </Card>
        <Documents account={acc} canAdd={!closed && (acc.can_record || acc.can_manage_limits)} canOpen={role !== 'employee'} />
      </div>

      <Card className="mt-5" title="Transaction history" subtitle="Newest first · nothing is ever deleted">
        <LedgerTable ledger={ledger} categories={categories} canReverse={acc.can_verify && !closed} canReverseLimit={acc.can_manage_limits} onReverse={(e) => setForm({ kind: 'reversal', parent: e })} />
      </Card>

      <Card className="mt-5" title="Statement" subtitle="Opening and closing balances with every entry in the period">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="From"><Input type="date" value={range.from} max={range.to} onChange={(e) => setRange({ ...range, from: e.target.value })} /></Field>
          <Field label="To"><Input type="date" value={range.to} min={range.from} max={today()} onChange={(e) => setRange({ ...range, to: e.target.value })} /></Field>
          <StatementButtons accounts={[acc]} ledger={ledger} categories={categories} from={range.from} to={range.to} />
        </div>
      </Card>

      {form === 'use' && <UseModal accounts={accounts} categories={categories} products={products} preset={acc} isOwner={role === 'owner'} onClose={close} onDone={done} />}
      {form === 'settle' && <SettlementModal accounts={accounts} preset={acc} role={role} onClose={close} onDone={done} />}
      {form === 'edit' && <AccountModal account={acc} access={access} categories={categories} products={products} isOwner={role === 'owner'} onClose={close} onDone={done} onLists={data.reload} />}
      {form === 'delete' && <DeleteRcModal account={acc} onClose={close} onDone={() => go(rcBase(role))} />}
      {form && typeof form === 'object' && <EntryModal account={acc} kind={form.kind} parent={form.parent} ledger={ledger} onClose={close} onDone={done} />}
    </>
  );
}

function Documents({ account, canAdd, canOpen }: { account: RcAccount; canAdd: boolean; canOpen: boolean }) {
  const { toast } = useStore();
  const docs = useAsync(() => fetchDocuments(account.account_id), [account.account_id]);
  const [busy, setBusy] = useState(false);
  const add = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    try { for (const f of files) await rcAddDocument(account.partner_id, account.account_id, f); toast('Document added'); await docs.reload(); } catch (x) { toast(rcError(x), 'error'); } finally { setBusy(false); }
  };
  return (
    <Card title="Documents" subtitle="Sanction letter, agreement and other papers. Kept private.">
      {docs.data?.length ? <ul className="divide-y divide-line text-sm">{docs.data.map((d) => (
        <li key={d.id} className="flex items-center justify-between gap-3 py-2.5"><span className="min-w-0"><span className="block truncate font-medium" data-no-translate>{d.name}</span><span className="block text-xs text-ink-faint"><span data-no-translate>{d.created_by_name}</span> · {fmtDate(d.created_at)}</span></span>
          {canOpen && <Button size="sm" variant="outline" icon={<Paperclip size={13} />} onClick={() => void openRcDocument(d.path).catch((x) => toast(rcError(x), 'error'))}>Open</Button>}</li>
      ))}</ul> : <p className="text-sm text-ink-faint">{docs.error ?? (docs.loading ? 'Loading…' : 'No documents yet.')}</p>}
      {canAdd && <Field label="Add a document" className="mt-4" hint="PDF or photo, up to 10 MB"><FileInput key={docs.data?.length} multiple accept={FILES} disabled={busy} onFiles={(l) => void add(l)} /></Field>}
    </Card>
  );
}

/** canReverseLimit: a change of the sanctioned limit is taken back only by those who may change it (the database checks it too). */
function LedgerTable({ ledger, categories, canReverse, canReverseLimit, onReverse }: { ledger: RcEntry[]; categories: RcCategory[]; canReverse: boolean; canReverseLimit: boolean; onReverse: (e: RcEntry) => void }) {
  const [open, setOpen] = useState('');
  if (!ledger.length) return <p className="py-8 text-center text-sm text-ink-faint">No transactions yet.</p>;
  const byId = new Map(ledger.map((e) => [e.id, e]));
  // the 1st of every month as a line of its own, above everything that was entered before it
  const day = (e: RcEntry) => new Date(new Date(e.created_at).getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);
  const renewals = buildStatement(ledger, ledger.reduce((d, e) => (e.txn_date < d ? e.txn_date : d), today()), today()).lines.map((l) => l.entry).filter((e) => e.kind === 'monthly_renewal').reverse();
  const before = (i: number) => renewals.filter((r) => day(ledger[i]) < r.txn_date && (i === 0 || day(ledger[i - 1]) >= r.txn_date));
  const line = (r: RcEntry) => <tr key={r.id} className="bg-brand-ivory"><td colSpan={9} className="text-sm"><span className="flex items-center gap-2"><RotateCcw size={14} className="shrink-0 text-gold-700" aria-hidden /><b className="font-semibold">{fmtDate(r.txn_date)}</b><span>{`Limit renewed automatically: ${rupee(r.amount)} was used before, now the full limit is available.`}</span></span></td></tr>;
  return (
    <TableWrap>
      <table className="table-x min-w-[1080px]">
        <thead><tr><th>Txn ID</th><th>Date</th><th>Type</th><th className="text-right">Amount</th><th>Reference</th><th>Details</th><th>Status</th><th>Created / verified by</th><th /></tr></thead>
        <tbody>{ledger.map((e, i) => {
          const st = entryState(e, ledger);
          const parent = e.parent_id ? byId.get(e.parent_id) : undefined;
          const reversible = canReverse && (canReverseLimit || !/limit/.test(e.kind)) && e.kind !== 'reversal' && !st.reversedBy && e.kind !== 'pending_recovery'; // an open entry is rejected in the list “Utilization of limit”
          return (<Fragment key={e.id}>{before(i).map(line)}
            <tr className={cn(st.reversedBy && 'opacity-60')}>
              <td className="whitespace-nowrap font-mono text-xs" data-no-translate>{e.txn_no}</td>
              <td className="whitespace-nowrap">{fmtDate(e.txn_date)}</td>
              <td>{KIND_LABEL[e.kind]}{parent && <span className="block text-xs text-ink-faint">of <span data-no-translate>{parent.txn_no}</span> ({KIND_LABEL[parent.kind]})</span>}
                {e.limit_after !== null && <span className="block text-xs text-ink-faint">Limit {rupee(e.limit_before)} → {rupee(e.limit_after)}{e.valid_to_after ? ` · valid until ${fmtDate(e.valid_to_after)}` : ''}</span>}</td>
              <td className="text-right font-semibold tabular-nums">{rupee(e.amount)}</td>
              <td className="text-xs">{e.reference ?? '—'}</td>
              <td className="min-w-[190px] max-w-[280px] text-xs">
                {e.product_name && <span className="block text-sm font-medium text-ink">{e.product_name}{e.category_id && <span className="font-normal text-ink-faint"> · {categories.find((c) => c.id === e.category_id)?.name}</span>}</span>}
                {e.invoice_no && <span className="block"><span>Loan account</span>: <span data-no-translate>{e.invoice_no}</span></span>}{e.invoice_date && <span className="block"><span>Sanctioned date</span>: {fmtDate(e.invoice_date)}</span>}
                {e.vehicle_ref && <span className="block"><span>RC number</span>: <span data-no-translate>{e.vehicle_ref}</span></span>}{e.customer_ref && <span className="block"><span>Customer</span>: <span data-no-translate>{e.customer_ref}</span></span>}
                {e.employee_name && <span className="block"><span>Responsible</span>: <span data-no-translate>{e.employee_name}</span></span>}
                {e.remarks && <span className="block text-ink-soft">{e.remarks}</span>}
                {e.exception_reason && <span className="block text-red-700">Owner exception: {e.exception_reason}</span>}
                {e.document_path && <button type="button" className="mt-0.5 inline-flex items-center gap-1 text-navy-700 underline" onClick={() => void openRcDocument(e.document_path!).catch((x) => alert(rcError(x)))}><Paperclip size={12} />Document</button>}
              </td>
              <td><Badge tone={st.tone}>{st.label}</Badge>{st.reversedBy && <span className="block text-xs text-ink-faint">by <span data-no-translate>{st.reversedBy.txn_no}</span></span>}</td>
              <td className="text-xs">{e.created_by_name}<span className="block text-ink-faint">{fmtDateTime(e.created_at)}</span>
                {e.verified_by_name && <span className="block text-emerald-700">Confirmed: {e.verified_by_name}</span>}</td>
              <td>{reversible && (open === e.id
                ? <Button size="sm" variant="outline" className="text-red-600" icon={<Undo2 size={13} />} onClick={() => onReverse(e)}>Reverse…</Button>
                : <button type="button" className="text-xs text-ink-faint underline" onClick={() => setOpen(e.id)}>Correct</button>)}</td>
            </tr></Fragment>
          );
        })}</tbody>
      </table>
    </TableWrap>
  );
}

// ===================================================================== change the limit, correct an entry
type EntryKind = 'limit_enhancement' | 'limit_reduction' | 'limit_renewal' | 'reversal';
const FORM_TITLE: Record<EntryKind, string> = { limit_enhancement: 'Enhance sanctioned limit', limit_reduction: 'Reduce sanctioned limit', limit_renewal: 'Renew RC limit', reversal: 'Correct an entry' };

function EntryModal({ account, kind, parent, ledger, onClose, onDone }: { account: RcAccount; kind: EntryKind; parent?: RcEntry; ledger?: RcEntry[]; onClose: () => void; onDone: () => void }) {
  const { toast } = useStore();
  const [clientKey] = useState(() => crypto.randomUUID());
  const fixedAmount = kind === 'reversal';
  const [f, setF] = useState({ amount: fixedAmount ? String(parent!.amount) : kind === 'limit_renewal' ? String(account.sanctioned) : '', date: today(), reference: '', remarks: '', validTo: '' });
  const [file, setFile] = useState<File | null>(null);
  const [step, setStep] = useState<'edit' | 'review'>('edit');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  // preview of the effect, computed exactly in paise from the live figures
  const amt = fixedAmount ? parent!.amount : parseAmount(f.amount);
  const closed = !!parent && !/limit/.test(parent.kind) && countsIn(parent, new Map((ledger ?? []).map((e) => [e.id, e]))) < thisMonth(); // that month is over: nothing changes today
  const preview = useMemo(() => {
    if (amt === null) return null;
    const P = toPaise(amt); let out = toPaise(account.outstanding); let sanc = toPaise(account.sanctioned);
    if (kind === 'limit_enhancement') sanc += P;
    if (kind === 'limit_reduction') sanc -= P;
    if (kind === 'limit_renewal') sanc = P;
    if (kind === 'reversal' && parent && !closed) {
      if (parent.kind === 'utilization') out -= P;
      if (parent.kind === 'confirmed_recovery') out += P;
      if (parent.limit_before !== null) sanc = toPaise(parent.limit_before);
    }
    return { out: fromPaise(out), sanc: fromPaise(sanc), avail: fromPaise(sanc - out - toPaise(account.held_amount)) };
  }, [amt, account, kind, parent, closed]);
  const overLimit = preview !== null && toPaise(preview.avail) < -toPaise(account.overdraft_limit) && preview.avail < account.available;

  const review = () => {
    setErr('');
    if (amt === null || (amt <= 0 && kind !== 'limit_renewal')) return setErr('Enter a valid amount in rupees (up to 2 decimals).');
    if (!f.date || f.date > today()) return setErr('Enter the transaction date (not in the future).');
    if (yearProblem(f.date) || yearProblem(f.validTo)) return setErr(yearProblem(f.date) ?? yearProblem(f.validTo)!);
    if (!f.remarks.trim()) return setErr('Enter the reason for this change.');
    if (kind === 'limit_renewal' && (!f.validTo || f.validTo <= today())) return setErr('Enter the new validity date (after today).');
    if (overLimit) return setErr(`The available limit would fall to ${rupee(-preview!.avail)} below zero. Make a used amount available first.`);
    setStep('review');
  };
  const save = async () => {
    setBusy(true); setErr('');
    try {
      const document = file ? await uploadRcDocument(account.partner_id, account.account_id, file) : null;
      await rcRecord({ account: account.account_id, kind, amount: fixedAmount ? null : amt, date: f.date, reference: f.reference,
        remarks: f.remarks, document, parent: parent?.id ?? null, validTo: kind === 'limit_renewal' ? f.validTo : null, clientKey });
      toast('Saved');
      onDone();
    } catch (x) { setErr(rcError(x)); setStep('edit'); } finally { setBusy(false); }
  };
  const title = FORM_TITLE[kind];

  return (
    <Modal open onClose={onClose} size="lg" title={title} subtitle={`${account.account_name} · ${account.partner_name}`}
      footer={step === 'edit'
        ? <><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="gold" onClick={review}>Review</Button></>
        : <><Button variant="outline" onClick={() => setStep('edit')} disabled={busy}>Back</Button><Button variant="gold" disabled={busy} icon={busy ? <Loader2 size={15} className="animate-spin" /> : <ShieldCheck size={15} />} onClick={() => void save()}>Confirm and save</Button></>}>
      {step === 'edit' ? (
        <div className="space-y-4">
          {parent && <InfoNote>This adds a correction entry that cancels <b data-no-translate>{parent.txn_no}</b> — {KIND_LABEL[parent.kind]} of {rupee(parent.amount)} on {fmtDate(parent.txn_date)}. The original entry stays in the history.</InfoNote>}
          {closed && <InfoNote>{`This entry counts in ${monthText(countsIn(parent!, new Map((ledger ?? []).map((e) => [e.id, e]))) + '-01')}. The limit of this month does not change.`}</InfoNote>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={kind === 'limit_renewal' ? 'Renewed sanctioned limit (₹)' : 'Amount (₹)'} required>
              <Input value={f.amount} disabled={!!fixedAmount} inputMode="decimal" placeholder="e.g. 2,50,000" leading={<IndianRupee size={15} />} onChange={(e) => setF({ ...f, amount: e.target.value })} />
            </Field>
            <Field label="Transaction date" required><Input type="date" value={f.date} max={today()} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
            {kind === 'limit_renewal' && <Field label="New validity date" required><Input type="date" value={f.validTo} min={today()} onChange={(e) => setF({ ...f, validTo: e.target.value })} /></Field>}
            <Field label="Reference number"><Input value={f.reference} maxLength={120} placeholder="Letter or email no." onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>
          </div>
          <Field label="Reason" required><Textarea rows={2} value={f.remarks} maxLength={1000} onChange={(e) => setF({ ...f, remarks: e.target.value })} placeholder="Why is this change being made?" /></Field>
          <Field label="Supporting document (optional)" hint="PDF or photo, up to 10 MB. Kept private.">
            <FileInput accept={FILES} onFiles={(l) => setFile(l[0] ?? null)} />
          </Field>
          {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-ink-soft">Please check before saving. Saved entries cannot be edited or deleted.</p>
          <dl className="grid gap-x-6 gap-y-2 rounded-xl bg-surface-muted p-4 text-sm sm:grid-cols-2">
            <Row k="Transaction" v={title} /><Row k="Amount" v={rupee(amt)} /><Row k="Date" v={fmtDate(f.date)} />
            {f.reference && <Row k="Reference" v={f.reference} />}{f.validTo && kind === 'limit_renewal' && <Row k="Valid until" v={fmtDate(f.validTo)} />}<Row k="Reason" v={f.remarks} />
            {file && <Row k="Document" v={file.name} />}
          </dl>
          {preview && (
            <div className="grid gap-3 sm:grid-cols-3">
              <Effect label="Sanctioned" before={account.sanctioned} after={preview.sanc} />
              <Effect label="Utilized (outstanding)" before={account.outstanding} after={preview.out} />
              <Effect label="Available" before={account.available} after={preview.avail} />
            </div>
          )}
          {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
        </div>
      )}
    </Modal>
  );
}
// ===================================================================== reports
function statementRows(s: Statement, categories: RcCategory[]) {
  return [
    ['Date', 'Txn ID', 'Type', 'Agreement no. / reference', 'Product', 'Loan account no.', 'Customer / RC number', 'Responsible company employee', 'Remarks', 'Amount (₹)', 'Change in utilized (₹)', 'Utilized after (₹)', 'Sanctioned after (₹)', 'Available after (₹)', 'Created by', 'Verified by'],
    ['', '', 'Opening balance', '', '', '', '', '', '', null, null, s.opening.outstanding, s.opening.sanctioned, s.opening.sanctioned - s.opening.outstanding, '', ''],
    ...s.lines.map((l) => [l.entry.txn_date, l.entry.txn_no, KIND_LABEL[l.entry.kind], l.entry.reference ?? '', [categories.find((c) => c.id === l.entry.category_id)?.name, l.entry.product_name].filter(Boolean).join(' · '), l.entry.invoice_no ?? '', [l.entry.customer_ref, l.entry.vehicle_ref].filter(Boolean).join(' / '), l.entry.employee_name ?? '', [l.entry.remarks, l.entry.exception_reason && `Owner exception: ${l.entry.exception_reason}`].filter(Boolean).join(' — '),
      l.entry.amount, l.change, l.outstanding, l.sanctioned, l.available, l.entry.created_by_name, l.entry.verified_by_name ?? '']),
    ['', '', 'Closing balance', '', '', '', '', '', '', null, null, s.closing.outstanding, s.closing.sanctioned, s.closing.available, '', ''],
  ] as (string | number | null)[][];
}
function StatementButtons({ accounts, ledger, categories, from, to }: { accounts: RcAccount[]; ledger: RcEntry[]; categories: RcCategory[]; from: string; to: string }) {
  const valid = from && to && from <= to;
  const excel = () => {
    for (const acc of accounts) {
      const s = buildStatement(ledger.filter((e) => e.account_id === acc.account_id), from, to);
      const blob = buildXlsx('RC statement', statementRows(s, categories), [9, 10, 11, 12, 13], [`LOVEWANSHI ENTERPRISES AND AUTO DEALER — RC statement`, `${acc.partner_name} · ${acc.account_name}`, `Period ${fmtDate(from)} to ${fmtDate(to)} · generated ${fmtDateTime(new Date().toISOString())}`]);
      downloadBlob(blob, `RC-statement_${acc.account_name.replace(/[^\w-]+/g, '_')}_${from}_${to}.xlsx`);
    }
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" icon={<Download size={15} />} disabled={!valid} onClick={excel}>Excel</Button>
      <Button variant="outline" icon={<Printer size={15} />} disabled={!valid} onClick={() => printStatements(accounts, ledger, from, to)}>PDF / print</Button>
    </div>
  );
}
function esc(s: unknown) { return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!)); }
/** Opens a print-ready statement; the browser's “Save as PDF” produces the PDF. */
function printStatements(accounts: RcAccount[], ledger: RcEntry[], from: string, to: string) {
  const w = window.open('', '_blank'); if (!w) { alert('Allow pop-ups for this site to print or save the PDF.'); return; }
  const sections = accounts.map((acc) => {
    const s = buildStatement(ledger.filter((e) => e.account_id === acc.account_id), from, to);
    const rows = s.lines.map((l) => `<tr><td>${esc(fmtDate(l.entry.txn_date))}</td><td>${esc(l.entry.txn_no)}</td><td>${esc(KIND_LABEL[l.entry.kind])}${l.entry.remarks ? `<br><small>${esc(l.entry.remarks)}</small>` : ''}</td><td>${esc(l.entry.reference ?? '')}</td><td class="r">${esc(rupee(l.entry.amount))}</td><td class="r">${esc(rupee(l.outstanding))}</td><td class="r">${esc(rupee(l.available))}</td><td>${esc(l.entry.created_by_name)}${l.entry.verified_by_name ? `<br><small>Verified: ${esc(l.entry.verified_by_name)}</small>` : ''}</td></tr>`).join('');
    return `<section><h2>${esc(acc.partner_name)} — ${esc(acc.account_name)}</h2><p class="m">Period ${esc(fmtDate(from))} to ${esc(fmtDate(to))}</p>
      <div class="k"><div><span>Opening utilized</span><b>${esc(rupee(s.opening.outstanding))}</b></div><div><span>Utilized in period</span><b>${esc(rupee(s.totals.utilized))}</b></div><div><span>Available again in period</span><b>${esc(rupee(s.totals.recovered))}</b></div><div><span>Renewed on the 1st</span><b>${esc(rupee(s.totals.renewed))}</b></div><div><span>Closing utilized</span><b>${esc(rupee(s.closing.outstanding))}</b></div><div><span>Sanctioned</span><b>${esc(rupee(s.closing.sanctioned))}</b></div><div><span>Available</span><b>${esc(rupee(s.closing.available))}</b></div></div>
      <table><thead><tr><th>Date</th><th>Txn ID</th><th>Type</th><th>Reference</th><th class="r">Amount</th><th class="r">Utilized after</th><th class="r">Available after</th><th>By</th></tr></thead><tbody>${rows || '<tr><td colspan="8">No transactions in this period.</td></tr>'}</tbody></table></section>`;
  }).join('');
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>RC statement ${esc(from)} to ${esc(to)}</title><style>
    body{font-family:Arial,Helvetica,sans-serif;color:#1f2937;margin:28px;font-size:12px}h1{color:#073B32;font-size:18px;margin:0}h2{font-size:15px;margin:22px 0 2px;color:#073B32}.m{color:#6b7280;margin:0 0 10px}
    .k{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin:8px 0 12px}.k div{border:1px solid #e5e7eb;border-radius:8px;padding:6px}.k span{display:block;color:#6b7280;font-size:10px}.k b{font-size:13px}
    table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #e5e7eb;padding:5px 6px;text-align:left;vertical-align:top}th{background:#f3f4f6;font-size:11px}.r{text-align:right;white-space:nowrap}small{color:#6b7280}
    section{page-break-inside:auto}footer{margin-top:24px;color:#9ca3af;font-size:10px}@media print{body{margin:12mm}}</style></head><body>
    <h1>LOVEWANSHI ENTERPRISES AND AUTO DEALER — RC Limit Statement</h1><p class="m">Generated ${esc(fmtDateTime(new Date().toISOString()))}</p>${sections}
    <footer>Figures from the LOVEWANSHI RC ledger. The limit is full again on the 1st of every month. Submitted amounts count when they are confirmed.</footer></body></html>`);
  w.document.close();
  setTimeout(() => { if (!w.closed) { w.focus(); w.print(); } }, 300); // from here: the security rules allow no script inside the new page
}

function ReportsPanel({ accounts, ledger, categories }: { accounts: RcAccount[]; ledger: RcEntry[]; categories: RcCategory[] }) {
  const [partner, setPartner] = useState('all');
  const [account, setAccount] = useState('all');
  const [mode, setMode] = useState<'month' | 'range'>('month');
  const [month, setMonth] = useState(today().slice(0, 7));
  const [range, setRange] = useState({ from: `${today().slice(0, 7)}-01`, to: today() });
  if (!accounts.length) return <Card><EmptyBlock icon={<FileText />} title="No RC yet" text="Reports appear once an RC is added." /></Card>;
  const partners = Array.from(new Map(accounts.map((a) => [a.partner_id, a.partner_name])).entries());
  const inPartner = partner === 'all' ? accounts : accounts.filter((a) => a.partner_id === partner);
  const chosen = account === 'all' ? inPartner : inPartner.filter((a) => a.account_id === account);
  const last = (m: string) => { const [y, mo] = m.split('-').map(Number); return new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10); };
  const from = mode === 'month' ? `${month}-01` : range.from;
  const to = mode === 'month' ? (last(month) > today() ? today() : last(month)) : range.to;
  const summaries = chosen.map((a) => ({ a, s: buildStatement(ledger.filter((e) => e.account_id === a.account_id), from, to) }));
  const summaryExcel = () => {
    const rows: (string | number | null)[][] = [['Finance partner', 'RC account', 'Opening utilized (₹)', 'Utilized in period (₹)', 'Available again in period (₹)', 'Renewed on the 1st (₹)', 'Submitted (₹)', 'Closing utilized (₹)', 'Sanctioned (₹)', 'Available (₹)', 'Transactions']];
    for (const { a, s } of summaries) rows.push([a.partner_name, a.account_name, s.opening.outstanding, s.totals.utilized, s.totals.recovered, s.totals.renewed, s.totals.pendingRecorded, s.closing.outstanding, s.closing.sanctioned, s.closing.available, s.lines.length]);
    downloadBlob(buildXlsx('RC summary', rows, [2, 3, 4, 5, 6, 7, 8, 9], ['LOVEWANSHI ENTERPRISES AND AUTO DEALER — RC summary', `Period ${fmtDate(from)} to ${fmtDate(to)}`]), `RC-summary_${from}_${to}.xlsx`);
  };
  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Finance partner"><Select value={partner} onChange={(e) => { setPartner(e.target.value); setAccount('all'); }}><option value="all">All partners</option>{partners.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</Select></Field>
          <Field label="RC account"><Select value={account} onChange={(e) => setAccount(e.target.value)}><option value="all">All accounts</option>{inPartner.map((a) => <option key={a.account_id} value={a.account_id}>{a.account_name}</option>)}</Select></Field>
          <Field label="Period"><Select value={mode} onChange={(e) => setMode(e.target.value as 'month' | 'range')}><option value="month">Monthly statement</option><option value="range">Date range</option></Select></Field>
          {mode === 'month' ? <Field label="Month"><Input type="month" value={month} max={today().slice(0, 7)} onChange={(e) => setMonth(e.target.value)} /></Field> : <>
            <Field label="From"><Input type="date" value={range.from} max={range.to} onChange={(e) => setRange({ ...range, from: e.target.value })} /></Field>
            <Field label="To"><Input type="date" value={range.to} min={range.from} max={today()} onChange={(e) => setRange({ ...range, to: e.target.value })} /></Field></>}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="gold" icon={<Download size={15} />} onClick={summaryExcel}>Summary (Excel)</Button>
          <StatementButtons accounts={chosen} ledger={ledger} categories={categories} from={from} to={to} />
        </div>
        <p className="mt-2 text-xs text-ink-faint">“Excel” downloads one statement per account. “PDF / print” opens a printable statement — choose “Save as PDF” in the print window.</p>
      </Card>
      <TableWrap>
        <table className="table-x min-w-[900px]">
          <thead><tr><th>RC account</th><th className="text-right">Opening utilized</th><th className="text-right">Utilized</th><th className="text-right">Available again</th><th className="text-right">Renewed on the 1st</th><th className="text-right">Submitted</th><th className="text-right">Closing utilized</th><th className="text-right">Sanctioned</th><th className="text-right">Available</th><th className="text-right">Entries</th></tr></thead>
          <tbody>{summaries.map(({ a, s }) => (
            <tr key={a.account_id}><td>{a.account_name}<span className="block text-xs text-ink-faint">{a.partner_name}</span></td>
              <td className="text-right tabular-nums">{rupee(s.opening.outstanding)}</td><td className="text-right tabular-nums">{rupee(s.totals.utilized)}</td><td className="text-right tabular-nums">{rupee(s.totals.recovered)}</td><td className="text-right tabular-nums">{rupee(s.totals.renewed)}</td>
              <td className="text-right tabular-nums">{rupee(s.totals.pendingRecorded)}</td><td className="text-right tabular-nums">{rupee(s.closing.outstanding)}</td><td className="text-right tabular-nums">{rupee(s.closing.sanctioned)}</td>
              <td className={cn('text-right font-semibold tabular-nums', s.closing.available < 0 && 'text-red-600')}>{rupee(s.closing.available)}</td><td className="text-right">{s.lines.length}</td></tr>
          ))}</tbody>
        </table>
      </TableWrap>
    </div>
  );
}

// ===================================================================== activity (staff)
function ActivityPanel({ accounts }: { accounts: RcAccount[] }) {
  const { state } = useStore();
  const log = useAsync(() => fetchRcActivity(300), []);
  if (log.loading) return <LoadingBlock />;
  if (log.error || !log.data) return <ErrorBlock message={log.error} onRetry={log.reload} />;
  const accName = (id: unknown) => accounts.find((a) => a.account_id === id)?.account_name ?? '';
  const who = (r: Record<string, unknown> | null) => {
    if (!r) return '';
    const m = state.managers.find((x) => x.id === r.manager_id); const e = state.employees.find((x) => x.id === r.employee_id);
    return m ? `${m.name} (${m.code ?? 'manager'})` : e ? `${e.name} (${e.code})` : '';
  };
  const describe = (x: (typeof log.data)[number]) => {
    const n = x.new_data ?? {}; const o = x.old_data ?? {};
    if (x.table_name === 'rc_ledger') return `${n.txn_no} · ${KIND_LABEL[n.kind as RcKind] ?? n.kind} ${rupee(n.amount as number)} · ${accName(n.account_id)}`;
    if (x.table_name === 'rc_accounts') return x.action === 'insert' ? `New RC added: ${n.account_name}` : `RC updated: ${n.account_name}${o.status !== n.status ? ` (status ${o.status} → ${n.status})` : ''}`;
    if (x.table_name === 'rc_settlements') return `${n.settlement_no ?? o.settlement_no} · ${SETTLEMENT_LABEL[(n.status ?? o.status) as RcSettlementStatus] ?? ''}${x.action === 'delete' ? ' (deleted)' : ''} · ${rupee((n.amount ?? o.amount) as number)} · ${accName(n.account_id ?? o.account_id)}`;
    if (x.table_name === 'rc_documents') return `Document added: ${n.name} · ${accName(n.account_id)}`;
    if (x.table_name === 'rc_categories' || x.table_name === 'rc_products') return `Product list: ${n.name}`;
    if (x.table_name === 'rc_access') return x.action === 'delete' ? `Access removed: ${who(o)}` : `Access ${x.action === 'insert' ? 'given' : 'changed'}: ${who(n)}${n.can_record ? ' · record' : ''}${n.can_verify ? ' · verify' : ''}${n.can_manage_limits ? ' · limits' : ''}`;
    return `${x.table_name} ${x.action}`;
  };
  return (
    <Card title="Activity" subtitle="Every RC change, who made it and when (kept permanently)">
      {log.data.length === 0 ? <p className="py-8 text-center text-sm text-ink-faint">No activity yet.</p> : (
        <ul className="divide-y divide-line">{log.data.map((x) => (
          <li key={x.id} className="flex items-start justify-between gap-3 py-2.5 text-sm"><span className="flex items-start gap-2"><History size={15} className="mt-0.5 shrink-0 text-ink-faint" />{describe(x)}</span>
            <span className="shrink-0 text-right text-xs text-ink-faint">{x.actor_name ?? 'System'}<br />{fmtDateTime(x.created_at)}</span></li>
        ))}</ul>
      )}
    </Card>
  );
}

// ===================================================================== access (owner)
function AccessPanel() {
  const { state, toast } = useStore();
  const access = useAsync(async () => ({ rows: await fetchAccessRows(), partners: await fetchMyAccess() }), []);
  const [partner, setPartner] = useState('');
  const [busy, setBusy] = useState('');
  if (access.loading) return <LoadingBlock />;
  if (access.error || !access.data) return <ErrorBlock message={access.error} onRetry={access.reload} />;
  const partners = access.data.partners;
  const p = partner || partners[0]?.partner_id || '';
  const rows = access.data.rows.filter((r) => r.partner_id === p);
  const managers = state.managers.filter((m) => m.code);
  const employees = state.employees.filter((e) => /^EMP-/.test(e.code));
  const set = async (key: string, fn: () => Promise<unknown>, msg: string) => { setBusy(key); try { await fn(); toast(msg); await access.reload(); } catch (x) { toast(rcError(x), 'error'); } finally { setBusy(''); } };
  return (
    <div className="space-y-5">
      <Card title="Who can see and update RC limits" subtitle="The owner and every manager can do everything. Choose a finance partner to take something away, or to let an employee look.">
        <Field label="Finance partner"><Select value={p} onChange={(e) => setPartner(e.target.value)}>{partners.map((x) => <option key={x.partner_id} value={x.partner_id}>{x.partner_name}</option>)}</Select></Field>
        <InfoNote className="mt-3">Finance-company employees see only their own company’s RC accounts. They can confirm or dispute an entry, but only the owner or a manager makes the limit available again. Add them in Finance Partners → the partner → Team.</InfoNote>
      </Card>
      <Card title="Managers">
        {managers.length === 0 ? <p className="text-sm text-ink-faint">No managers yet.</p> : (
          <TableWrap><table className="table-x min-w-[640px]"><thead><tr><th>Manager</th><th>Access</th><th>Utilize limit & utilization of limit</th><th>Confirm & correct</th><th>Limits, add & delete RC</th></tr></thead>
            <tbody>{managers.map((m) => {
              const row = rows.find((x) => x.manager_id === m.id), r = row ?? { can_view: true, can_record: true, can_verify: true, can_manage_limits: true };
              const apply = (next: { on: boolean; record?: boolean; verify?: boolean; limits?: boolean }) => {
                const rights = { record: next.record ?? (r.can_view ? r.can_record : true), verify: next.verify ?? (r.can_view ? r.can_verify : true), limits: next.limits ?? (r.can_view ? r.can_manage_limits : true) };
                if (!next.on && !window.confirm(`Remove ${m.name}'s RC access for this finance partner?`)) return;
                void set(m.id, () => rcSetAccess(p, { manager: m.id }, next.on, rights), next.on ? 'RC access updated' : 'RC access removed');
              };
              return (
                <tr key={m.id}><td><b>{m.name}</b><span className="block text-xs text-ink-faint" data-no-translate>{m.code}</span></td>
                  <td><input type="checkbox" checked={r.can_view} disabled={busy === m.id} onChange={(e) => apply({ on: e.target.checked })} aria-label={`Access for ${m.name}`} /></td>
                  <td><input type="checkbox" checked={r.can_record} disabled={!r.can_view || busy === m.id} onChange={(e) => apply({ on: true, record: e.target.checked })} aria-label="Record" /></td>
                  <td><input type="checkbox" checked={r.can_verify} disabled={!r.can_view || busy === m.id} onChange={(e) => apply({ on: true, verify: e.target.checked })} aria-label="Verify" /></td>
                  <td><input type="checkbox" checked={r.can_manage_limits} disabled={!r.can_view || busy === m.id} onChange={(e) => apply({ on: true, limits: e.target.checked })} aria-label="Manage limits" /></td></tr>
              );
            })}</tbody></table></TableWrap>
        )}
      </Card>
      <Card title="LOVEWANSHI employees" subtitle="Employees can only view RC figures and history">
        {employees.length === 0 ? <p className="text-sm text-ink-faint">No employees yet.</p> : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{employees.map((e) => {
            const on = rows.some((x) => x.employee_id === e.id);
            return (
              <label key={e.id} className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm">
                <input type="checkbox" checked={on} disabled={busy === e.id} onChange={(ev) => void set(e.id, () => rcSetAccess(p, { employee: e.id }, ev.target.checked), ev.target.checked ? 'View access given' : 'View access removed')} />
                <span><b>{e.name}</b> <span className="text-xs text-ink-faint" data-no-translate>{e.code}</span></span>
              </label>
            );
          })}</div>
        )}
      </Card>
    </div>
  );
}

// ===================================================================== route entry points
export const OwnerRcPage = () => <RcHome role="owner" />;
export const OwnerRcAccount = () => <RcAccountPage role="owner" />;
export const ManagerRcPage = () => <RcHome role="manager" />;
export const ManagerRcAccount = () => <RcAccountPage role="manager" />;
export const EmployeeRcPage = () => <RcHome role="employee" />;
export const EmployeeRcAccount = () => <RcAccountPage role="employee" />;
export const BankRcAccount = () => <RcAccountPage role="bank" />;
