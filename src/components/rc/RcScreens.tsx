/**
 * RC Limit Management screens, shared by every role.
 *
 *   owner / manager : dashboard, accounts, record & verify transactions (what each may do
 *                     is decided by the database — buttons only appear when allowed)
 *   employee        : read-only view of the finance partners the owner has shared
 *   bank            : read-only view of their own company's RC accounts
 *
 * Nothing here calculates official figures: the dashboard shows rc_overview() from the
 * database. Statements and trends are re-built from the ledger in integer paise.
 */
import { Roll } from '@/motion/parts';
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, BadgeCheck, CalendarClock, CheckCircle2, Download, FileText, History, IndianRupee, Landmark, Loader2, Paperclip, Pencil, Plus, Printer, RotateCcw, ShieldCheck, Undo2, Wallet, XCircle } from 'lucide-react';
import { Badge, Button, Card, Field, InfoNote, Input, Modal, Progress, Select, Tabs, Textarea } from '@/components/ui';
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
  KIND_LABEL, buildStatement, entryState, fetchAccessRows, fetchLedger, fetchMyAccess, fetchOverview, fetchRcActivity, monthlyTrend, openRcDocument, parseAmount,
  rcBase, rcCreateAccount, rcError, rcRecord, rcSetAccess, rcUpdateAccount, rupee, rupeeShort, toPaise, fromPaise, uploadRcDocument,
  type RcAccount, type RcEntry, type RcKind, type RcPartnerAccess, type RcRole, type Statement,
} from '@/services/rc';

const today = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); // India date
const monthName = (k: string) => new Date(`${k}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
const pctTone = (p: number | null) => (p === null ? 'navy' : p >= 90 ? 'red' : p >= 75 ? 'gold' : 'green') as 'red' | 'gold' | 'green' | 'navy';
const statusTone = (s: string) => (s === 'active' ? 'green' : s === 'suspended' ? 'amber' : 'gray') as 'green' | 'amber' | 'gray';

function sumBy(accounts: RcAccount[], k: keyof Pick<RcAccount, 'sanctioned' | 'outstanding' | 'recovered' | 'available' | 'pending_recovery' | 'utilized_total'>) {
  return fromPaise(accounts.reduce((a, x) => a + toPaise(x[k]), 0));
}

function useRcData(accountId?: string) {
  return useAsync(async () => {
    const [accounts, ledger, access] = await Promise.all([fetchOverview(), fetchLedger(accountId), fetchMyAccess()]);
    return { accounts, ledger, access };
  }, [accountId]);
}

// ===================================================================== dashboard
export function RcHome({ role, embedded }: { role: RcRole; embedded?: boolean }) {
  const data = useRcData();
  const [partner, setPartner] = useState('all');
  const [tab, setTab] = useState<'dashboard' | 'reports' | 'activity' | 'access'>('dashboard');
  const [creating, setCreating] = useState(false);
  if (data.loading) return <LoadingBlock />;
  if (data.error || !data.data) return <ErrorBlock message={data.error} onRetry={data.reload} />;
  const { accounts, ledger, access } = data.data;
  const staff = role === 'owner' || role === 'manager';
  const canCreate = access.some((a) => a.can_manage_limits);
  const partnersWithAccounts = Array.from(new Map(accounts.map((a) => [a.partner_id, a.partner_name])).entries());
  const shown = partner === 'all' ? accounts : accounts.filter((a) => a.partner_id === partner);
  const shownLedger = partner === 'all' ? ledger : ledger.filter((e) => e.partner_id === partner);
  const tabs = [
    { id: 'dashboard' as const, label: 'Dashboard' }, { id: 'reports' as const, label: 'Reports & statements' },
    ...(staff ? [{ id: 'activity' as const, label: 'Activity' }] : []), ...(role === 'owner' ? [{ id: 'access' as const, label: 'Access & permissions' }] : []),
  ];
  const sub = role === 'bank' ? 'Your company’s RC limits with LOVEWANSHI — view only' : role === 'employee' ? 'RC limits you have been given access to — view only' : 'Sanctioned, utilised, recovered and available RC limits for every finance partner';

  return (
    <>
      {!embedded && <PageHeader title="RC Limits" sub={sub} actions={canCreate ? <Button variant="gold" icon={<Plus size={15} />} onClick={() => setCreating(true)}>Add RC account</Button> : undefined} />}
      {embedded && canCreate && <div className="mb-4 flex justify-end"><Button variant="gold" icon={<Plus size={15} />} onClick={() => setCreating(true)}>Add RC account</Button></div>}
      <Tabs className="mb-5 overflow-x-auto" value={tab} onChange={setTab} tabs={tabs} />
      {tab === 'dashboard' && (accounts.length === 0 ? (
        <Card><EmptyBlock icon={<Landmark />} title="No RC accounts to show"
          text={canCreate ? 'Add the first RC account with its sanctioned limit to start tracking utilisation and recoveries.' : role === 'bank' ? 'LOVEWANSHI has not added an RC account for your company yet.' : 'You have not been given access to any finance partner’s RC limits yet. Ask the owner.'}
          action={canCreate ? <Button variant="gold" icon={<Plus size={15} />} onClick={() => setCreating(true)}>Add RC account</Button> : undefined} /></Card>
      ) : (
        <div className="space-y-5">
          {partnersWithAccounts.length > 1 && (
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Finance partner">
              {[['all', 'All partners'] as [string, string], ...partnersWithAccounts].map(([id, name]) => (
                <button key={id} role="tab" aria-selected={partner === id} onClick={() => setPartner(id)}
                  className={cn('rounded-md border px-4 py-1.5 text-sm font-medium transition', partner === id ? 'border-navy-900 bg-navy-900 text-white' : 'border-line bg-white text-ink-soft hover:border-navy-300')}>{name}</button>
              ))}
            </div>
          )}
          <SummaryCards accounts={shown} />
          <Alerts accounts={shown} role={role} />
          <AccountsTable accounts={shown} role={role} showPartner={partner === 'all'} />
          <div className="grid gap-5 xl:grid-cols-[1.2fr_1fr]">
            <TrendCard ledger={shownLedger} />
            <RecentCard ledger={shownLedger} accounts={accounts} role={role} />
          </div>
        </div>
      ))}
      {tab === 'reports' && <ReportsPanel accounts={accounts} ledger={ledger} />}
      {tab === 'activity' && staff && <ActivityPanel accounts={accounts} />}
      {tab === 'access' && role === 'owner' && <AccessPanel />}
      {creating && <CreateAccountModal access={access} onClose={() => setCreating(false)} onDone={() => { setCreating(false); void data.reload(); }} />}
    </>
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
          <p className="flex gap-1.5 text-base text-ink-faint sm:justify-end"><span>Utilisation</span> <b className={cn('font-semibold tabular-nums', pctTone(pct) === 'red' ? 'text-red-700' : 'text-ink')}>{pct === null ? '—' : `${pct.toFixed(2)}%`}</b></p>
        </div>
      </div>
      <LimitBar sanctioned={s} used={o} pending={p} className="mt-5 h-7" />
      <dl className="mt-5 grid grid-cols-2 gap-x-8 gap-y-4 lg:grid-cols-4">
        <LimitFigure label="Currently utilised" value={o} hint="Outstanding after confirmed recoveries" swatch="bg-navy-900" />
        <LimitFigure label="Pending recovery" value={p} hint="Not counted until verified" swatch="lw-hatch" />
        <LimitFigure label="Available" value={a} swatch="bg-[#dfe7e2]" />
        <LimitFigure label="Recovered" value={r} hint="Confirmed recoveries" />
      </dl>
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
      {pending.length > 0 && <AlertBox tone="navy" icon={<ShieldCheck size={18} />} title="Recoveries awaiting verification">{pending.map((a) => <Link key={a.account_id} to={`${base}/${a.account_id}`} className="block hover:underline">{a.account_name} — {rupee(a.pending_recovery)}</Link>)}</AlertBox>}
    </div>
  );
}
function AlertBox({ tone, icon, title, children }: { tone: 'red' | 'amber' | 'navy'; icon: ReactNode; title: string; children: ReactNode }) {
  const c = { red: 'text-red-700', amber: 'text-amber-800', navy: 'text-navy-900' }[tone];
  return <div className="card p-4 text-sm text-ink" role="status"><p className={cn('mb-1.5 flex items-center gap-2 font-semibold', c)}>{icon}{title}</p><div className="space-y-1">{children}</div></div>;
}

function AccountsTable({ accounts, role, showPartner }: { accounts: RcAccount[]; role: RcRole; showPartner: boolean }) {
  return (
    <TableWrap>
      <table className="table-x min-w-[900px]">
        <thead><tr>{showPartner && <th>Finance partner</th>}<th>RC account</th><th className="text-right">Sanctioned</th><th className="text-right">Utilised</th><th className="text-right">Pending recovery</th><th className="text-right">Available</th><th className="w-[170px]">Utilisation</th><th>Status</th></tr></thead>
        <tbody>{accounts.map((a) => (
          <tr key={a.account_id}>
            {showPartner && <td>{a.partner_name}</td>}
            <td><Link to={`${rcBase(role)}/${a.account_id}`} className="font-medium text-navy-900 hover:underline">{a.account_name}</Link>
              <span className="block text-xs text-ink-faint">{[a.branch, a.product_category, a.account_number_last4 && `•••• ${a.account_number_last4}`].filter(Boolean).join(' · ') || '—'}</span></td>
            <td className="text-right tabular-nums">{rupee(a.sanctioned)}</td>
            <td className="text-right tabular-nums">{rupee(a.outstanding)}</td>
            <td className="text-right tabular-nums">{a.pending_recovery > 0 ? <span className="text-gold-700">{rupee(a.pending_recovery)}</span> : '—'}</td>
            <td className={cn('text-right font-semibold tabular-nums', a.available < 0 ? 'text-red-600' : a.is_low ? 'text-amber-700' : 'text-ink')}>{rupee(a.available)}</td>
            <td><div className="flex items-center gap-2"><Progress value={Math.min(100, Math.max(0, a.utilization_pct ?? 0))} tone={pctTone(a.utilization_pct)} className="flex-1" /><span className="w-14 text-right text-xs tabular-nums">{a.utilization_pct === null ? '—' : `${a.utilization_pct.toFixed(1)}%`}</span></div></td>
            <td><Badge tone={statusTone(a.status)} className="capitalize">{a.status}</Badge>{a.days_to_expiry !== null && a.days_to_expiry < 0 && <Badge tone="red" className="ml-1">Expired</Badge>}</td>
          </tr>
        ))}</tbody>
      </table>
    </TableWrap>
  );
}

function TrendCard({ ledger }: { ledger: RcEntry[] }) {
  const t = useMemo(() => monthlyTrend(ledger, 6), [ledger]);
  const empty = t.utilisation.every((v) => v === 0) && t.recovered.every((v) => v === 0);
  return (
    <Card title="Monthly utilisation and recovery" subtitle="Last 6 months, after corrections">
      {empty ? <p className="py-10 text-center text-sm text-ink-faint">No utilisation or recoveries in the last 6 months.</p>
        : <BarChart labels={t.keys.map(monthName)} series={[{ name: 'Utilised', values: t.utilisation }, { name: 'Recovered', values: t.recovered }]} format={(v) => rupeeShort(v)} />}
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
  const [form, setForm] = useState<null | { kind: Exclude<RcKind, 'initial_limit'>; parent?: RcEntry }>(null);
  const [editing, setEditing] = useState(false);
  const [range, setRange] = useState({ from: `${today().slice(0, 7)}-01`, to: today() });
  if (data.loading) return <LoadingBlock />;
  if (data.error || !data.data) return <ErrorBlock message={data.error} onRetry={data.reload} />;
  const acc = data.data.accounts.find((a) => a.account_id === id);
  const back = <Link to={rcBase(role)} className="mb-4 inline-flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink"><ArrowLeft size={15} />All RC accounts</Link>;
  if (!acc) return <>{back}<Card><EmptyBlock icon={<Landmark />} title="RC account not found" text="It does not exist, or you do not have access to it." /></Card></>;
  const ledger = data.data.ledger;
  const pendings = ledger.filter((e) => e.kind === 'pending_recovery' && entryState(e, ledger).label === 'Awaiting verification');
  const closed = acc.status === 'closed';
  const done = () => { setForm(null); void data.reload(); };

  return (
    <>
      {back}
      <PageHeader title={acc.account_name} sub={`${acc.partner_name}${acc.branch ? ` · ${acc.branch}` : ''}${acc.product_category ? ` · ${acc.product_category}` : ''}`}
        actions={acc.can_manage_limits ? <Button variant="outline" icon={<Pencil size={15} />} onClick={() => setEditing(true)}>Edit details</Button> : undefined} />
      <div className="mb-5 flex flex-wrap items-center gap-2 text-sm">
        <Badge tone={statusTone(acc.status)} className="capitalize">{acc.status}</Badge>
        {acc.account_number_last4 && <Badge tone="gray"><span data-no-translate>A/c •••• {acc.account_number_last4}</span></Badge>}
        {acc.valid_to && <Badge tone={acc.days_to_expiry! < 0 ? 'red' : acc.days_to_expiry! <= 30 ? 'amber' : 'gray'}>{acc.days_to_expiry! < 0 ? 'Expired' : 'Valid until'} {fmtDate(acc.valid_to)}</Badge>}
        <Badge tone="gray">Low-limit alert below {acc.low_limit_pct}%</Badge>
        {role === 'bank' || role === 'employee' ? <Badge tone="navy">View only</Badge> : null}
      </div>
      <SummaryCards accounts={[acc]} />
      <p className="mt-2 text-xs text-ink-faint">Total utilised before recoveries (historical): <b className="text-ink-soft">{rupee(acc.utilized_total)}</b></p>

      {!closed && (acc.can_record || acc.can_verify || acc.can_manage_limits) && (
        <Card className="mt-5" title="Record a transaction" subtitle="Every entry is checked by the system and kept permanently. Mistakes are corrected with a reversal.">
          <div className="flex flex-wrap gap-2">
            {acc.can_record && <Button variant="gold" icon={<Wallet size={15} />} onClick={() => setForm({ kind: 'utilization' })}>Record utilisation</Button>}
            {acc.can_record && <Button variant="outline" icon={<IndianRupee size={15} />} onClick={() => setForm({ kind: 'pending_recovery' })}>Record recovery received</Button>}
            {acc.can_verify && <Button variant="outline" icon={<BadgeCheck size={15} />} onClick={() => setForm({ kind: 'confirmed_recovery' })}>Record verified recovery</Button>}
            {acc.can_manage_limits && <Button variant="outline" icon={<Plus size={15} />} onClick={() => setForm({ kind: 'limit_enhancement' })}>Enhance limit</Button>}
            {acc.can_manage_limits && <Button variant="outline" icon={<XCircle size={15} />} onClick={() => setForm({ kind: 'limit_reduction' })}>Reduce limit</Button>}
            {acc.can_manage_limits && <Button variant="outline" icon={<RotateCcw size={15} />} onClick={() => setForm({ kind: 'limit_renewal' })}>Renew limit</Button>}
          </div>
        </Card>
      )}

      {pendings.length > 0 && (
        <Card className="mt-5" title="Recoveries awaiting verification" subtitle="They do not increase the available limit until verified">
          <ul className="divide-y divide-line">{pendings.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div><p className="font-medium">{rupee(e.amount)} <span className="text-xs font-normal text-ink-faint">· <span data-no-translate>{e.txn_no}</span> · {fmtDate(e.txn_date)}{e.reference ? ` · ref ${e.reference}` : ''}</span></p>
                <p className="text-xs text-ink-faint">Recorded by {e.created_by_name}{e.remarks ? ` — ${e.remarks}` : ''}</p></div>
              {acc.can_verify && !closed && <div className="flex gap-2">
                <Button size="sm" variant="gold" icon={<CheckCircle2 size={14} />} onClick={() => setForm({ kind: 'confirmed_recovery', parent: e })}>Verify</Button>
                <Button size="sm" variant="outline" className="text-red-600" icon={<XCircle size={14} />} onClick={() => setForm({ kind: 'reversal', parent: e })}>Reject</Button>
              </div>}
            </li>
          ))}</ul>
        </Card>
      )}

      <Card className="mt-5" title="Transaction history" subtitle="Newest first · nothing is ever deleted">
        <LedgerTable ledger={ledger} canReverse={acc.can_verify && !closed} canReverseLimit={acc.can_manage_limits} onReverse={(e) => setForm({ kind: 'reversal', parent: e })} />
      </Card>

      <Card className="mt-5" title="Statement" subtitle="Opening and closing balances with every entry in the period">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="From"><Input type="date" value={range.from} max={range.to} onChange={(e) => setRange({ ...range, from: e.target.value })} /></Field>
          <Field label="To"><Input type="date" value={range.to} min={range.from} max={today()} onChange={(e) => setRange({ ...range, to: e.target.value })} /></Field>
          <StatementButtons accounts={[acc]} ledger={ledger} from={range.from} to={range.to} />
        </div>
      </Card>

      {form && <EntryModal account={acc} kind={form.kind} parent={form.parent} isOwner={role === 'owner'} onClose={() => setForm(null)} onDone={done} />}
      {editing && <EditAccountModal account={acc} isOwner={role === 'owner'} onClose={() => setEditing(false)} onDone={() => { setEditing(false); void data.reload(); }} />}
    </>
  );
}

/** canReverseLimit: a change of the sanctioned limit is taken back only by those who may change it (the database checks it too). */
function LedgerTable({ ledger, canReverse, canReverseLimit, onReverse }: { ledger: RcEntry[]; canReverse: boolean; canReverseLimit: boolean; onReverse: (e: RcEntry) => void }) {
  const [open, setOpen] = useState('');
  if (!ledger.length) return <p className="py-8 text-center text-sm text-ink-faint">No transactions yet.</p>;
  const byId = new Map(ledger.map((e) => [e.id, e]));
  return (
    <TableWrap>
      <table className="table-x min-w-[1000px]">
        <thead><tr><th>Txn ID</th><th>Date</th><th>Type</th><th className="text-right">Amount</th><th>Reference</th><th>Details</th><th>Status</th><th>Created / verified by</th><th /></tr></thead>
        <tbody>{ledger.map((e) => {
          const st = entryState(e, ledger);
          const parent = e.parent_id ? byId.get(e.parent_id) : undefined;
          const reversible = canReverse && (canReverseLimit || !/limit/.test(e.kind)) && e.kind !== 'reversal' && !st.reversedBy && !(e.kind === 'pending_recovery' && st.confirmedBy);
          return (
            <tr key={e.id} className={cn(st.reversedBy && 'opacity-60')}>
              <td className="font-mono text-xs" data-no-translate>{e.txn_no}</td>
              <td className="whitespace-nowrap">{fmtDate(e.txn_date)}</td>
              <td>{KIND_LABEL[e.kind]}{parent && <span className="block text-xs text-ink-faint">of <span data-no-translate>{parent.txn_no}</span> ({KIND_LABEL[parent.kind]})</span>}
                {e.limit_after !== null && <span className="block text-xs text-ink-faint">Limit {rupee(e.limit_before)} → {rupee(e.limit_after)}{e.valid_to_after ? ` · valid until ${fmtDate(e.valid_to_after)}` : ''}</span>}</td>
              <td className="text-right font-semibold tabular-nums">{rupee(e.amount)}</td>
              <td className="text-xs">{e.reference ?? '—'}</td>
              <td className="max-w-[240px] text-xs">
                {[e.customer_ref && `Customer: ${e.customer_ref}`, e.vehicle_ref && `Vehicle: ${e.vehicle_ref}`].filter(Boolean).join(' · ')}
                {e.remarks && <span className="block text-ink-soft">{e.remarks}</span>}
                {e.exception_reason && <span className="block text-red-700">Owner exception: {e.exception_reason}</span>}
                {e.document_path && <button type="button" className="mt-0.5 inline-flex items-center gap-1 text-navy-700 underline" onClick={() => void openRcDocument(e.document_path!).catch((x) => alert(rcError(x)))}><Paperclip size={12} />Document</button>}
              </td>
              <td><Badge tone={st.tone}>{st.label}</Badge>{st.reversedBy && <span className="block text-xs text-ink-faint">by <span data-no-translate>{st.reversedBy.txn_no}</span></span>}</td>
              <td className="text-xs">{e.created_by_name}<span className="block text-ink-faint">{fmtDateTime(e.created_at)}</span>
                {(e.verified_by_name || st.confirmedBy) && <span className="block text-emerald-700">Verified: {e.verified_by_name ?? st.confirmedBy?.verified_by_name}</span>}</td>
              <td>{reversible && (open === e.id
                ? <Button size="sm" variant="outline" className="text-red-600" icon={<Undo2 size={13} />} onClick={() => onReverse(e)}>Reverse…</Button>
                : <button type="button" className="text-xs text-ink-faint underline" onClick={() => setOpen(e.id)}>Correct</button>)}</td>
            </tr>
          );
        })}</tbody>
      </table>
    </TableWrap>
  );
}

// ===================================================================== record / confirm
const FORM_TITLE: Record<Exclude<RcKind, 'initial_limit'>, string> = {
  utilization: 'Record new utilisation', pending_recovery: 'Record recovery received', confirmed_recovery: 'Record verified recovery',
  limit_enhancement: 'Enhance sanctioned limit', limit_reduction: 'Reduce sanctioned limit', limit_renewal: 'Renew RC limit', reversal: 'Correction / reversal',
};

function EntryModal({ account, kind, parent, isOwner, onClose, onDone }: { account: RcAccount; kind: Exclude<RcKind, 'initial_limit'>; parent?: RcEntry; isOwner: boolean; onClose: () => void; onDone: () => void }) {
  const { toast } = useStore();
  const [clientKey] = useState(() => crypto.randomUUID());
  const fixedAmount = kind === 'reversal' || (kind === 'confirmed_recovery' && parent);
  const [f, setF] = useState({ amount: fixedAmount ? String(parent!.amount) : kind === 'limit_renewal' ? String(account.sanctioned) : '', date: today(), reference: '', customer: '', vehicle: '', remarks: '', validTo: '', exception: '' });
  const [file, setFile] = useState<File | null>(null);
  const [step, setStep] = useState<'edit' | 'review'>('edit');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const needsReason = ['limit_enhancement', 'limit_reduction', 'limit_renewal', 'reversal'].includes(kind);

  // preview of the effect, computed exactly in paise from the live figures
  const amt = fixedAmount ? parent!.amount : parseAmount(f.amount);
  const preview = useMemo(() => {
    if (amt === null) return null;
    const P = toPaise(amt); let out = toPaise(account.outstanding); let sanc = toPaise(account.sanctioned); let pend = toPaise(account.pending_recovery);
    if (kind === 'utilization') out += P;
    if (kind === 'pending_recovery') pend += P;
    if (kind === 'confirmed_recovery') { out -= P; if (parent) pend -= P; }
    if (kind === 'limit_enhancement') sanc += P;
    if (kind === 'limit_reduction') sanc -= P;
    if (kind === 'limit_renewal') sanc = P;
    if (kind === 'reversal' && parent) {
      if (parent.kind === 'utilization') out -= P;
      if (parent.kind === 'confirmed_recovery') out += P;
      if (parent.kind === 'pending_recovery') pend -= P;
      if (parent.limit_before !== null) sanc = toPaise(parent.limit_before);
    }
    return { out: fromPaise(out), sanc: fromPaise(sanc), pend: fromPaise(pend), avail: fromPaise(sanc - out) };
  }, [amt, account, kind, parent]);
  const overLimit = preview !== null && preview.avail < 0 && account.available >= preview.avail;

  const review = () => {
    setErr('');
    if (amt === null || (amt <= 0 && kind !== 'limit_renewal')) return setErr('Enter a valid amount in rupees (up to 2 decimals).');
    if (!f.date || f.date > today()) return setErr('Enter the transaction date (not in the future).');
    if (yearProblem(f.date) || yearProblem(f.validTo)) return setErr(yearProblem(f.date) ?? yearProblem(f.validTo)!);
    if (needsReason && !f.remarks.trim()) return setErr('Enter the reason for this change.');
    if (kind === 'limit_renewal' && (!f.validTo || f.validTo <= today())) return setErr('Enter the new validity date (after today).');
    if (overLimit && !isOwner) return setErr(`Not enough RC limit: ${rupee(account.available)} available. Only the owner can approve an exception.`);
    if (overLimit && isOwner && !f.exception.trim()) return setErr('This goes over the available limit. Enter the reason for the owner exception, or change the amount.');
    setStep('review');
  };
  const save = async () => {
    setBusy(true); setErr('');
    try {
      const document = file ? await uploadRcDocument(account.partner_id, account.account_id, file) : null;
      await rcRecord({ account: account.account_id, kind, amount: fixedAmount ? null : amt, date: f.date, reference: f.reference, customer: f.customer, vehicle: f.vehicle,
        remarks: f.remarks, document, parent: parent?.id ?? null, validTo: kind === 'limit_renewal' ? f.validTo : null, exceptionReason: overLimit ? f.exception : null, clientKey });
      toast(`${FORM_TITLE[kind].replace(/^Record /, '')} saved`);
      onDone();
    } catch (x) { setErr(rcError(x)); setStep('edit'); } finally { setBusy(false); }
  };
  const title = kind === 'confirmed_recovery' && parent ? 'Verify recovery' : kind === 'reversal' && parent?.kind === 'pending_recovery' ? 'Reject recovery' : FORM_TITLE[kind];

  return (
    <Modal open onClose={onClose} size="lg" title={title} subtitle={`${account.account_name} · ${account.partner_name}`}
      footer={step === 'edit'
        ? <><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="gold" onClick={review}>Review</Button></>
        : <><Button variant="outline" onClick={() => setStep('edit')} disabled={busy}>Back</Button><Button variant="gold" disabled={busy} icon={busy ? <Loader2 size={15} className="animate-spin" /> : <ShieldCheck size={15} />} onClick={() => void save()}>Confirm and save</Button></>}>
      {step === 'edit' ? (
        <div className="space-y-4">
          {parent && <InfoNote>{kind === 'reversal' ? 'This adds a correction entry that cancels' : 'This verifies'} <b data-no-translate>{parent.txn_no}</b> — {KIND_LABEL[parent.kind]} of {rupee(parent.amount)} on {fmtDate(parent.txn_date)}. The original entry stays in the history.</InfoNote>}
          {kind === 'pending_recovery' && <InfoNote>A recovery recorded here stays “pending” and does not increase the available limit until another authorised person verifies it.</InfoNote>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={kind === 'limit_renewal' ? 'Renewed sanctioned limit (₹)' : 'Amount (₹)'} required>
              <Input value={f.amount} disabled={!!fixedAmount} inputMode="decimal" placeholder="e.g. 2,50,000" leading={<IndianRupee size={15} />} onChange={(e) => setF({ ...f, amount: e.target.value })} />
            </Field>
            <Field label="Transaction date" required><Input type="date" value={f.date} max={today()} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
            {kind === 'limit_renewal' && <Field label="New validity date" required><Input type="date" value={f.validTo} min={today()} onChange={(e) => setF({ ...f, validTo: e.target.value })} /></Field>}
            <Field label="Reference number"><Input value={f.reference} maxLength={120} placeholder={kind === 'utilization' ? 'Loan / disbursal no.' : 'UTR / cheque / letter no.'} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>
            {(kind === 'utilization' || kind === 'pending_recovery' || (kind === 'confirmed_recovery' && !parent)) && <>
              <Field label="Customer reference"><Input value={f.customer} maxLength={160} placeholder="Customer name / code" onChange={(e) => setF({ ...f, customer: e.target.value })} /></Field>
              <Field label="Vehicle reference"><Input value={f.vehicle} maxLength={160} placeholder="Model / chassis / registration" onChange={(e) => setF({ ...f, vehicle: e.target.value })} /></Field>
            </>}
          </div>
          <Field label={needsReason ? 'Reason' : 'Remarks'} required={needsReason}><Textarea rows={2} value={f.remarks} maxLength={1000} onChange={(e) => setF({ ...f, remarks: e.target.value })} placeholder={needsReason ? 'Why is this change being made?' : 'Optional'} /></Field>
          <Field label="Supporting document (optional)" hint="PDF or photo, up to 10 MB. Kept private.">
            <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" />
          </Field>
          {overLimit && isOwner && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3">
              <p className="text-sm font-semibold text-red-800">This goes over the available limit ({rupee(account.available)} available).</p>
              <Field label="Owner exception — reason" required><Textarea rows={2} value={f.exception} maxLength={500} onChange={(e) => setF({ ...f, exception: e.target.value })} placeholder="Why is this exception approved?" /></Field>
            </div>
          )}
          {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-ink-soft">Please check before saving. Saved entries cannot be edited or deleted.</p>
          <dl className="grid gap-x-6 gap-y-2 rounded-xl bg-surface-muted p-4 text-sm sm:grid-cols-2">
            <Row k="Transaction" v={title} /><Row k="Amount" v={rupee(amt)} /><Row k="Date" v={fmtDate(f.date)} />
            {f.reference && <Row k="Reference" v={f.reference} />}{f.customer && <Row k="Customer" v={f.customer} />}{f.vehicle && <Row k="Vehicle" v={f.vehicle} />}
            {f.validTo && kind === 'limit_renewal' && <Row k="Valid until" v={fmtDate(f.validTo)} />}{f.remarks && <Row k={needsReason ? 'Reason' : 'Remarks'} v={f.remarks} />}
            {file && <Row k="Document" v={file.name} />}{overLimit && <Row k="Owner exception" v={f.exception} />}
          </dl>
          {preview && (
            <div className="grid gap-3 sm:grid-cols-3">
              <Effect label="Sanctioned" before={account.sanctioned} after={preview.sanc} />
              <Effect label="Utilised (outstanding)" before={account.outstanding} after={preview.out} />
              <Effect label="Available" before={account.available} after={preview.avail} />
            </div>
          )}
          {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
        </div>
      )}
    </Modal>
  );
}
const Row = ({ k, v }: { k: string; v: ReactNode }) => <div className="flex justify-between gap-3 sm:block"><dt className="text-ink-faint">{k}</dt><dd className="font-medium text-ink">{v}</dd></div>;
function Effect({ label, before, after }: { label: string; before: number; after: number }) {
  const changed = toPaise(before) !== toPaise(after);
  return <div className={cn('rounded-xl border p-3', changed ? 'border-gold-300 bg-gold-50' : 'border-line')}><p className="text-xs text-ink-faint">{label}</p><p className="text-sm tabular-nums">{rupee(before)} → <b className={after < 0 ? 'text-red-600' : ''}>{rupee(after)}</b></p></div>;
}

function CreateAccountModal({ access, onClose, onDone }: { access: RcPartnerAccess[]; onClose: () => void; onDone: () => void }) {
  const { toast } = useStore();
  const partners = access.filter((a) => a.can_manage_limits);
  const [clientKey] = useState(() => crypto.randomUUID());
  const [f, setF] = useState({ partner: partners[0]?.partner_id ?? '', name: '', limit: '', date: today(), last4: '', branch: '', category: '', validFrom: today(), validTo: '', lowPct: '10', reference: '', remarks: '' });
  const [file, setFile] = useState<File | null>(null);
  const [step, setStep] = useState<'edit' | 'review'>('edit');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const limit = parseAmount(f.limit);
  const review = () => {
    setErr('');
    if (!f.partner) return setErr('Choose the finance partner.');
    if (f.name.trim().length < 2) return setErr('Enter the RC account name.');
    if (limit === null) return setErr('Enter the sanctioned limit in rupees.');
    if (f.last4 && !/^\d{4}$/.test(f.last4)) return setErr('Account number: enter only the last 4 digits.');
    if (!f.date || f.date > today()) return setErr('Enter the sanction date (not in the future).');
    if (yearProblem(f.date) || yearProblem(f.validFrom) || yearProblem(f.validTo)) return setErr(yearProblem(f.date) ?? yearProblem(f.validFrom) ?? yearProblem(f.validTo)!);
    if (f.validTo && f.validFrom && f.validTo < f.validFrom) return setErr('The validity end date must be after the start date.');
    const lp = Number(f.lowPct); if (!(lp >= 0 && lp <= 100)) return setErr('Low-limit alert must be between 0 and 100%.');
    setStep('review');
  };
  const save = async () => {
    setBusy(true); setErr('');
    try {
      const document = file ? await uploadRcDocument(f.partner, null, file) : null;
      await rcCreateAccount({ partner: f.partner, name: f.name.trim(), limit: limit!, date: f.date, last4: f.last4, branch: f.branch, category: f.category, validFrom: f.validFrom || null, validTo: f.validTo || null, lowPct: Number(f.lowPct), reference: f.reference, remarks: f.remarks, document, clientKey });
      toast('RC account added'); onDone();
    } catch (x) { setErr(rcError(x)); setStep('edit'); } finally { setBusy(false); }
  };
  const pName = partners.find((p) => p.partner_id === f.partner)?.partner_name ?? '';
  return (
    <Modal open onClose={onClose} size="lg" title="Add RC account" subtitle="With its initial sanctioned limit"
      footer={step === 'edit' ? <><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="gold" onClick={review}>Review</Button></>
        : <><Button variant="outline" onClick={() => setStep('edit')} disabled={busy}>Back</Button><Button variant="gold" disabled={busy} icon={busy ? <Loader2 size={15} className="animate-spin" /> : <ShieldCheck size={15} />} onClick={() => void save()}>Confirm and save</Button></>}>
      {step === 'edit' ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Finance partner" required><Select value={f.partner} onChange={(e) => setF({ ...f, partner: e.target.value })}>{partners.map((p) => <option key={p.partner_id} value={p.partner_id}>{p.partner_name}</option>)}</Select></Field>
            <Field label="RC account name" required><Input value={f.name} maxLength={120} placeholder="e.g. SK Finance — Tractor RC" onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
            <Field label="Sanctioned limit (₹)" required><Input value={f.limit} inputMode="decimal" placeholder="e.g. 50,00,000" leading={<IndianRupee size={15} />} onChange={(e) => setF({ ...f, limit: e.target.value })} /></Field>
            <Field label="Sanction date" required><Input type="date" value={f.date} max={today()} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
            <Field label="Branch"><Input value={f.branch} maxLength={120} onChange={(e) => setF({ ...f, branch: e.target.value })} /></Field>
            <Field label="Vehicle / product category"><Input value={f.category} maxLength={80} placeholder="e.g. Tractors" onChange={(e) => setF({ ...f, category: e.target.value })} /></Field>
            <Field label="Account number (last 4 digits)"><Input value={f.last4} maxLength={4} inputMode="numeric" onChange={(e) => setF({ ...f, last4: e.target.value.replace(/\D/g, '') })} /></Field>
            <Field label="Low-limit alert below (%)"><Input value={f.lowPct} inputMode="decimal" onChange={(e) => setF({ ...f, lowPct: e.target.value })} /></Field>
            <Field label="Valid from"><Input type="date" value={f.validFrom} onChange={(e) => setF({ ...f, validFrom: e.target.value })} /></Field>
            <Field label="Valid until"><Input type="date" value={f.validTo} onChange={(e) => setF({ ...f, validTo: e.target.value })} /></Field>
            <Field label="Sanction letter / reference no."><Input value={f.reference} maxLength={120} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>
          </div>
          <Field label="Remarks"><Textarea rows={2} value={f.remarks} maxLength={1000} onChange={(e) => setF({ ...f, remarks: e.target.value })} /></Field>
          <Field label="Sanction letter (optional)" hint="PDF or photo, up to 10 MB. Kept private."><input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" /></Field>
          {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
        </div>
      ) : (
        <dl className="grid gap-x-6 gap-y-2 rounded-xl bg-surface-muted p-4 text-sm sm:grid-cols-2">
          <Row k="Finance partner" v={pName} /><Row k="RC account" v={f.name} /><Row k="Sanctioned limit" v={rupee(limit)} /><Row k="Sanction date" v={fmtDate(f.date)} />
          {f.branch && <Row k="Branch" v={f.branch} />}{f.category && <Row k="Category" v={f.category} />}{f.validTo && <Row k="Valid until" v={fmtDate(f.validTo)} />}
          <Row k="Low-limit alert" v={`below ${f.lowPct}%`} />{file && <Row k="Document" v={file.name} />}
          {err && <p role="alert" className="col-span-full text-sm text-red-600">{err}</p>}
        </dl>
      )}
    </Modal>
  );
}

function EditAccountModal({ account, isOwner, onClose, onDone }: { account: RcAccount; isOwner: boolean; onClose: () => void; onDone: () => void }) {
  const { toast } = useStore();
  const [f, setF] = useState({ name: account.account_name, last4: account.account_number_last4 ?? '', branch: account.branch ?? '', category: account.product_category ?? '', validFrom: account.valid_from ?? '', lowPct: String(account.low_limit_pct), status: account.status as string, reason: '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const statusChanged = f.status !== account.status;
  const save = async () => {
    setErr('');
    if (statusChanged && !f.reason.trim()) return setErr('Enter the reason for changing the status.');
    if (statusChanged && !window.confirm(`Change the account status to “${f.status}”?`)) return;
    setBusy(true);
    try { await rcUpdateAccount({ account: account.account_id, name: f.name, last4: f.last4, branch: f.branch, category: f.category, validFrom: f.validFrom || null, lowPct: Number(f.lowPct), status: f.status, reason: f.reason }); toast('RC account updated'); onDone(); }
    catch (x) { setErr(rcError(x)); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="Edit RC account details" subtitle="The sanctioned limit changes only through limit transactions"
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="gold" disabled={busy} onClick={() => void save()}>Save changes</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="RC account name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Account number (last 4)"><Input value={f.last4} maxLength={4} onChange={(e) => setF({ ...f, last4: e.target.value.replace(/\D/g, '') })} /></Field>
        <Field label="Branch"><Input value={f.branch} onChange={(e) => setF({ ...f, branch: e.target.value })} /></Field>
        <Field label="Vehicle / product category"><Input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} /></Field>
        <Field label="Valid from"><Input type="date" value={f.validFrom} onChange={(e) => setF({ ...f, validFrom: e.target.value })} /></Field>
        <Field label="Low-limit alert below (%)"><Input value={f.lowPct} inputMode="decimal" onChange={(e) => setF({ ...f, lowPct: e.target.value })} /></Field>
        {isOwner && <Field label="Account status"><Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="active">Active</option><option value="suspended">Suspended</option><option value="closed">Closed</option></Select></Field>}
        {isOwner && statusChanged && <Field label="Reason for status change" className="sm:col-span-2"><Textarea rows={2} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>}
      </div>
      <p className="mt-3 text-xs text-ink-faint">To change the validity end date, use “Renew limit”.</p>
      {err && <p role="alert" className="mt-2 text-sm text-red-600">{err}</p>}
    </Modal>
  );
}

// ===================================================================== reports
function statementRows(s: Statement) {
  return [
    ['Date', 'Txn ID', 'Type', 'Reference', 'Customer / vehicle', 'Remarks', 'Amount (₹)', 'Change in utilised (₹)', 'Utilised after (₹)', 'Sanctioned after (₹)', 'Available after (₹)', 'Created by', 'Verified by'],
    ['', '', 'Opening balance', '', '', '', null, null, s.opening.outstanding, s.opening.sanctioned, s.opening.sanctioned - s.opening.outstanding, '', ''],
    ...s.lines.map((l) => [l.entry.txn_date, l.entry.txn_no, KIND_LABEL[l.entry.kind], l.entry.reference ?? '', [l.entry.customer_ref, l.entry.vehicle_ref].filter(Boolean).join(' / '), [l.entry.remarks, l.entry.exception_reason && `Owner exception: ${l.entry.exception_reason}`].filter(Boolean).join(' — '),
      l.entry.amount, l.change, l.outstanding, l.sanctioned, l.available, l.entry.created_by_name, l.entry.verified_by_name ?? '']),
    ['', '', 'Closing balance', '', '', '', null, null, s.closing.outstanding, s.closing.sanctioned, s.closing.available, '', ''],
  ] as (string | number | null)[][];
}
function StatementButtons({ accounts, ledger, from, to }: { accounts: RcAccount[]; ledger: RcEntry[]; from: string; to: string }) {
  const valid = from && to && from <= to;
  const excel = () => {
    for (const acc of accounts) {
      const s = buildStatement(ledger.filter((e) => e.account_id === acc.account_id), from, to);
      const blob = buildXlsx('RC statement', statementRows(s), [6, 7, 8, 9, 10], [`LOVEWANSHI ENTERPRISES AND AUTO DEALER — RC statement`, `${acc.partner_name} · ${acc.account_name}`, `Period ${fmtDate(from)} to ${fmtDate(to)} · generated ${fmtDateTime(new Date().toISOString())}`]);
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
      <div class="k"><div><span>Opening utilised</span><b>${esc(rupee(s.opening.outstanding))}</b></div><div><span>Utilised in period</span><b>${esc(rupee(s.totals.utilised))}</b></div><div><span>Recovered in period</span><b>${esc(rupee(s.totals.recovered))}</b></div><div><span>Closing utilised</span><b>${esc(rupee(s.closing.outstanding))}</b></div><div><span>Sanctioned</span><b>${esc(rupee(s.closing.sanctioned))}</b></div><div><span>Available</span><b>${esc(rupee(s.closing.available))}</b></div></div>
      <table><thead><tr><th>Date</th><th>Txn ID</th><th>Type</th><th>Reference</th><th class="r">Amount</th><th class="r">Utilised after</th><th class="r">Available after</th><th>By</th></tr></thead><tbody>${rows || '<tr><td colspan="8">No transactions in this period.</td></tr>'}</tbody></table></section>`;
  }).join('');
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>RC statement ${esc(from)} to ${esc(to)}</title><style>
    body{font-family:Arial,Helvetica,sans-serif;color:#1f2937;margin:28px;font-size:12px}h1{color:#073B32;font-size:18px;margin:0}h2{font-size:15px;margin:22px 0 2px;color:#073B32}.m{color:#6b7280;margin:0 0 10px}
    .k{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin:8px 0 12px}.k div{border:1px solid #e5e7eb;border-radius:8px;padding:6px}.k span{display:block;color:#6b7280;font-size:10px}.k b{font-size:13px}
    table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #e5e7eb;padding:5px 6px;text-align:left;vertical-align:top}th{background:#f3f4f6;font-size:11px}.r{text-align:right;white-space:nowrap}small{color:#6b7280}
    section{page-break-inside:auto}footer{margin-top:24px;color:#9ca3af;font-size:10px}@media print{body{margin:12mm}}</style></head><body>
    <h1>LOVEWANSHI ENTERPRISES AND AUTO DEALER — RC Limit Statement</h1><p class="m">Generated ${esc(fmtDateTime(new Date().toISOString()))}</p>${sections}
    <footer>Figures from the LOVEWANSHI RC ledger. Pending recoveries are not included in the available limit until verified.</footer></body></html>`);
  w.document.close();
  setTimeout(() => { if (!w.closed) { w.focus(); w.print(); } }, 300); // from here: the security rules allow no script inside the new page
}

function ReportsPanel({ accounts, ledger }: { accounts: RcAccount[]; ledger: RcEntry[] }) {
  const [partner, setPartner] = useState('all');
  const [account, setAccount] = useState('all');
  const [mode, setMode] = useState<'month' | 'range'>('month');
  const [month, setMonth] = useState(today().slice(0, 7));
  const [range, setRange] = useState({ from: `${today().slice(0, 7)}-01`, to: today() });
  if (!accounts.length) return <Card><EmptyBlock icon={<FileText />} title="No RC accounts yet" text="Reports appear once RC accounts are added." /></Card>;
  const partners = Array.from(new Map(accounts.map((a) => [a.partner_id, a.partner_name])).entries());
  const inPartner = partner === 'all' ? accounts : accounts.filter((a) => a.partner_id === partner);
  const chosen = account === 'all' ? inPartner : inPartner.filter((a) => a.account_id === account);
  const last = (m: string) => { const [y, mo] = m.split('-').map(Number); return new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10); };
  const from = mode === 'month' ? `${month}-01` : range.from;
  const to = mode === 'month' ? (last(month) > today() ? today() : last(month)) : range.to;
  const summaries = chosen.map((a) => ({ a, s: buildStatement(ledger.filter((e) => e.account_id === a.account_id), from, to) }));
  const summaryExcel = () => {
    const rows: (string | number | null)[][] = [['Finance partner', 'RC account', 'Opening utilised (₹)', 'Utilised in period (₹)', 'Recovered in period (₹)', 'Recoveries recorded, pending (₹)', 'Closing utilised (₹)', 'Sanctioned (₹)', 'Available (₹)', 'Transactions']];
    for (const { a, s } of summaries) rows.push([a.partner_name, a.account_name, s.opening.outstanding, s.totals.utilised, s.totals.recovered, s.totals.pendingRecorded, s.closing.outstanding, s.closing.sanctioned, s.closing.available, s.lines.length]);
    downloadBlob(buildXlsx('RC summary', rows, [2, 3, 4, 5, 6, 7, 8], ['LOVEWANSHI ENTERPRISES AND AUTO DEALER — RC summary', `Period ${fmtDate(from)} to ${fmtDate(to)}`]), `RC-summary_${from}_${to}.xlsx`);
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
          <StatementButtons accounts={chosen} ledger={ledger} from={from} to={to} />
        </div>
        <p className="mt-2 text-xs text-ink-faint">“Excel” downloads one statement per account. “PDF / print” opens a printable statement — choose “Save as PDF” in the print window.</p>
      </Card>
      <TableWrap>
        <table className="table-x min-w-[900px]">
          <thead><tr><th>RC account</th><th className="text-right">Opening utilised</th><th className="text-right">Utilised</th><th className="text-right">Recovered</th><th className="text-right">Pending recorded</th><th className="text-right">Closing utilised</th><th className="text-right">Sanctioned</th><th className="text-right">Available</th><th className="text-right">Entries</th></tr></thead>
          <tbody>{summaries.map(({ a, s }) => (
            <tr key={a.account_id}><td>{a.account_name}<span className="block text-xs text-ink-faint">{a.partner_name}</span></td>
              <td className="text-right tabular-nums">{rupee(s.opening.outstanding)}</td><td className="text-right tabular-nums">{rupee(s.totals.utilised)}</td><td className="text-right tabular-nums">{rupee(s.totals.recovered)}</td>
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
    if (x.table_name === 'rc_accounts') return x.action === 'insert' ? `RC account added: ${n.account_name}` : `RC account updated: ${n.account_name}${o.status !== n.status ? ` (status ${o.status} → ${n.status})` : ''}`;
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
      <Card title="Who can see and update RC limits" subtitle="Choose a finance partner, then give managers and employees access">
        <Field label="Finance partner"><Select value={p} onChange={(e) => setPartner(e.target.value)}>{partners.map((x) => <option key={x.partner_id} value={x.partner_id}>{x.partner_name}</option>)}</Select></Field>
        <InfoNote className="mt-3">The owner always has full access. Finance-company employees see only their own company’s RC accounts, read-only — add them in Finance Partners → the partner → Team.</InfoNote>
      </Card>
      <Card title="Managers">
        {managers.length === 0 ? <p className="text-sm text-ink-faint">No managers yet.</p> : (
          <TableWrap><table className="table-x min-w-[640px]"><thead><tr><th>Manager</th><th>Access</th><th>Record utilisation & recovery</th><th>Verify recoveries & corrections</th><th>Manage limits & accounts</th></tr></thead>
            <tbody>{managers.map((m) => {
              const r = rows.find((x) => x.manager_id === m.id);
              const apply = (next: { on: boolean; record?: boolean; verify?: boolean; limits?: boolean }) => {
                const rights = { record: next.record ?? r?.can_record ?? true, verify: next.verify ?? r?.can_verify ?? false, limits: next.limits ?? r?.can_manage_limits ?? false };
                if (!next.on && !window.confirm(`Remove ${m.name}'s RC access for this finance partner?`)) return;
                void set(m.id, () => rcSetAccess(p, { manager: m.id }, next.on, rights), next.on ? 'RC access updated' : 'RC access removed');
              };
              return (
                <tr key={m.id}><td><b>{m.name}</b><span className="block text-xs text-ink-faint" data-no-translate>{m.code}</span></td>
                  <td><input type="checkbox" checked={!!r} disabled={busy === m.id} onChange={(e) => apply({ on: e.target.checked })} aria-label={`Access for ${m.name}`} /></td>
                  <td><input type="checkbox" checked={!!r?.can_record} disabled={!r || busy === m.id} onChange={(e) => apply({ on: true, record: e.target.checked })} aria-label="Record" /></td>
                  <td><input type="checkbox" checked={!!r?.can_verify} disabled={!r || busy === m.id} onChange={(e) => apply({ on: true, verify: e.target.checked })} aria-label="Verify" /></td>
                  <td><input type="checkbox" checked={!!r?.can_manage_limits} disabled={!r || busy === m.id} onChange={(e) => apply({ on: true, limits: e.target.checked })} aria-label="Manage limits" /></td></tr>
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
