import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Circle, Clock, FileCheck2, MessageSquare, Send } from 'lucide-react';
import type { FinanceApplication, FinanceStatus } from '@/types';
import { useStore } from '@/store/AppStore';
import { useScope } from '../useScope';
import { Avatar, Button, Card, EmptyState, Field, SearchBox, Select, StatusBadge, Tabs, Textarea } from '@/components/ui';
import { FilterBar, InfoRow, TableWrap } from './common';
import { FinanceTracker } from '@/pages/site/Finance';
import { fmtDate, fmtDateTime, relTime } from '@/lib/date';
import { cn, inr, pct, title } from '@/lib/format';
import { PageHeader } from '../DashboardLayout';

export const FIN_STATUSES: FinanceStatus[] = ['submitted', 'under-review', 'documents-required', 'approved', 'rejected', 'completed'];
const UNKNOWN_BANK = { id: '', name: 'Bank', short: 'Bank', branch: '', contactPerson: '', phone: '', color: '#46526b', rate: '', products: [] as string[] };
/** The bank record for an id, from the store (falls back to a neutral placeholder while loading). */
export function useBankOf() {
  const { state } = useStore();
  return (id: string) => state.banks.find((b) => b.id === id) ?? UNKNOWN_BANK;
}

export function BankChip({ id }: { id: string }) {
  const b = useBankOf()(id);
  return <span className="inline-flex items-center gap-2 text-sm"><span className="flex h-6 w-6 items-center justify-center rounded-md text-[8px] font-bold text-white" style={{ background: b.color }}>{b.short.slice(0, 4)}</span>{b.short}</span>;
}

export function FinanceTable({ base, showBank = true, linkBase }: { base?: FinanceApplication[]; showBank?: boolean; linkBase: string }) {
  const scope = useScope();
  const { state: { banks } } = useStore();
  const apps = base ?? scope.financeApps;
  const [status, setStatus] = useState<'all' | FinanceStatus>('all');
  const [bank, setBank] = useState('');
  const [q, setQ] = useState('');
  const list = useMemo(() => apps.filter((a) => (status === 'all' || a.status === status) && (!bank || a.bankId === bank) && (!q || `${a.id} ${a.customerName} ${a.vehicleName} ${a.location}`.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => b.appliedAt.localeCompare(a.appliedAt)), [apps, status, bank, q]);
  return (
    <>
      <Tabs className="mb-4 w-full sm:w-fit" value={status} onChange={setStatus} tabs={[{ id: 'all', label: 'All', count: apps.length }, ...FIN_STATUSES.map((s) => ({ id: s, label: title(s), count: apps.filter((a) => a.status === s).length }))]} />
      <FilterBar>
        <SearchBox value={q} onChange={setQ} placeholder="Search customer, vehicle, ID…" className="sm:w-72" />
        {showBank && <Select value={bank} onChange={(e) => setBank(e.target.value)} className="h-10 sm:w-56" aria-label="Bank"><option value="">All banks</option>{banks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>}
        <span className="text-xs text-ink-faint sm:ml-auto">{list.length} applications · {inr(list.reduce((a, x) => a + x.loanAmount, 0), true)} requested</span>
      </FilterBar>
      {list.length === 0 ? <Card><EmptyState title="No applications" text="Nothing matches this filter." /></Card> : (
        <TableWrap>
          <table className="table-x min-w-[900px]">
            <thead><tr><th>Application</th><th>Customer</th><th>Vehicle</th><th className="text-right">Vehicle price</th><th className="text-right">Loan amount</th>{showBank && <th>Bank</th>}<th>Applied</th><th>Status</th></tr></thead>
            <tbody>
              {list.map((a) => (
                <tr key={a.id}>
                  <td><Link to={`${linkBase}/${a.id}`} className="font-mono text-xs font-semibold text-navy-700 hover:underline">{a.id}</Link></td>
                  <td><Link to={`${linkBase}/${a.id}`} className="flex items-center gap-2.5"><Avatar name={a.customerName} size={30} /><div><p className="font-medium">{a.customerName}</p><p className="text-xs text-ink-faint">{a.phone} · {a.location}</p></div></Link></td>
                  <td className="max-w-[200px]"><p className="truncate">{a.vehicleName}</p><p className="text-xs capitalize text-ink-faint">{a.vehicleCategory}</p></td>
                  <td className="text-right tabular-nums">{inr(a.vehiclePrice)}</td>
                  <td className="text-right font-semibold tabular-nums">{inr(a.loanAmount)}<p className="text-[11px] font-normal text-ink-faint">{pct(a.loanAmount, a.vehiclePrice)}% LTV</p></td>
                  {showBank && <td><BankChip id={a.bankId} /></td>}
                  <td className="whitespace-nowrap text-xs text-ink-soft">{fmtDate(a.appliedAt, { day: 'numeric', month: 'short' })}</td>
                  <td><StatusBadge status={a.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}

export function FinanceDetailPage({ backTo, canUpdate, canEditDocs = true }: { backTo: string; canUpdate: boolean; canEditDocs?: boolean }) {
  const { id } = useParams();
  const { state, actions } = useStore();
  const scope = useScope();
  const bankOf = useBankOf();
  const app = scope.financeApps.find((a) => a.id === id);
  const [nextSel, setNext] = useState<FinanceStatus | ''>('');
  const [statusNote, setStatusNote] = useState('');
  const [note, setNote] = useState('');
  if (!app) return <Card><EmptyState title="Application not available" text="It doesn’t exist or isn’t assigned to your account." action={<Link to={backTo} className="btn btn-md btn-navy">Back to applications</Link>} /></Card>;
  const bank = bankOf(app.bankId);

  const flow: FinanceStatus[] = ['submitted', 'under-review', 'documents-required', 'approved', 'completed'];
  const next: FinanceStatus = nextSel || flow[Math.min(flow.length - 1, Math.max(0, flow.indexOf(app.status)) + 1)];
  const emp = state.employees.find((e) => e.id === app.employeeId);
  const docsDone = app.documents.filter((d) => d.status !== 'pending').length;
  return (
    <>
      <Link to={backTo} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-ink"><ArrowLeft size={15} />All applications</Link>
      <PageHeader title={<span className="flex flex-wrap items-center gap-3">{app.id}<StatusBadge status={app.status} /></span>} sub={`${app.customerName} · ${app.vehicleName} · applied ${fmtDate(app.appliedAt)} (${relTime(app.appliedAt)})`} />
      <Card className="mb-5"><FinanceTracker status={app.status} /></Card>
      <div className="grid gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          <div className="grid gap-5 md:grid-cols-2">
            <Card title="Customer details">
              <div className="mb-3 flex items-center gap-3"><Avatar name={app.customerName} size={42} /><div><p className="font-semibold">{app.customerName}</p><p className="text-xs text-ink-faint">{app.phone}</p></div></div>
              <InfoRow label="Location">{app.location}, MP</InfoRow>
              <InfoRow label="Employment">{app.employment}</InfoRow>
              <InfoRow label="Dealer executive">{emp?.name}</InfoRow>
            </Card>
            <Card title="Vehicle & loan requirement">
              <InfoRow label="Vehicle">{app.vehicleName}</InfoRow>
              <InfoRow label="Category"><span className="capitalize">{app.vehicleCategory}</span></InfoRow>
              <InfoRow label="Vehicle price">{inr(app.vehiclePrice)}</InfoRow>
              <InfoRow label="Requested loan">{inr(app.loanAmount)} · {pct(app.loanAmount, app.vehiclePrice)}%</InfoRow>
              <InfoRow label="Down payment">{inr(app.vehiclePrice - app.loanAmount)}</InfoRow>
              <InfoRow label="Assigned bank"><BankChip id={app.bankId} /></InfoRow>
            </Card>
          </div>
          <Card title="Document checklist" subtitle={`${docsDone} of ${app.documents.length} received`} action={<span className="text-sm font-semibold">{pct(docsDone, app.documents.length)}%</span>}>
            <ul className="divide-y divide-[#f0f2f5]">
              {app.documents.map((d) => (
                <li key={d.name} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                  <span className="flex items-center gap-2.5 text-sm">{d.status === 'verified' ? <CheckCircle2 size={17} className="text-emerald-600" /> : d.status === 'received' ? <FileCheck2 size={17} className="text-blue-600" /> : <Circle size={17} className="text-slate-300" />}{d.name}</span>
                  {canEditDocs ? (
                    <select value={d.status} onChange={(e) => actions.setDocumentStatus(app.id, d.name, e.target.value as 'pending')} className="h-8 rounded-full border border-[#e4e7ee] bg-white px-3 text-xs font-medium" aria-label={`${d.name} status`}>
                      <option value="pending">Pending</option><option value="received">Received</option><option value="verified">Verified</option>
                    </select>
                  ) : <StatusBadge status={d.status} />}
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Communication notes">
            <ul className="mb-4 space-y-3">
              {app.notes.map((n, i) => <li key={i} className="flex gap-3"><Avatar name={n.by} size={30} /><div className="flex-1 rounded-xl bg-[#f5f6f8] p-3"><p className="text-sm">{n.text}</p><p className="mt-1 text-[11px] text-ink-faint">{n.by} · {fmtDateTime(n.at)}</p></div></li>)}
              {app.notes.length === 0 && <p className="text-sm text-ink-faint">No notes yet.</p>}
            </ul>
            <form onSubmit={(e) => { e.preventDefault(); if (note.trim()) { actions.addFinanceNote(app.id, note.trim()); setNote(''); } }} className="flex gap-2">
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Write a note to the dealer / bank…" className="input" aria-label="New note" />
              <Button type="submit" icon={<Send size={15} />} disabled={!note.trim()}>Send</Button>
            </form>
          </Card>
        </div>
        <div className="space-y-5">
          {canUpdate && (
            <Card title="Update status" subtitle="Customer & dealer are notified automatically">
              <div className="grid gap-3">
                <Field label="New status"><Select value={next} onChange={(e) => setNext(e.target.value as FinanceStatus)}>{FIN_STATUSES.map((s) => <option key={s} value={s}>{title(s)}</option>)}</Select></Field>
                <Field label="Remark"><Textarea rows={2} value={statusNote} onChange={(e) => setStatusNote(e.target.value)} placeholder={next === 'documents-required' ? 'Which documents are needed?' : 'Optional remark'} /></Field>
                <Button variant="gold" disabled={next === app.status} onClick={() => { actions.updateFinanceStatus(app.id, next, statusNote || undefined); setStatusNote(''); }}>Update to “{title(next)}”</Button>
              </div>
            </Card>
          )}
          <Card title="Application history">
            <ol className="relative space-y-4 before:absolute before:bottom-1 before:left-[11px] before:top-1 before:w-px before:bg-[#e4e7ee]">
              {[...app.history].reverse().map((h, i) => (
                <li key={i} className="relative flex gap-3">
                  <span className={cn('relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ring-4 ring-white', i === 0 ? 'bg-gold-400 text-navy-900' : 'bg-[#eef0f4] text-ink-faint')}><Clock size={12} /></span>
                  <div><p className="text-sm font-semibold capitalize">{h.status.replace('-', ' ')}</p>{h.note && <p className="text-xs text-ink-soft">{h.note}</p>}<p className="text-[11px] text-ink-faint">{h.by} · {fmtDateTime(h.at)}</p></div>
                </li>
              ))}
            </ol>
          </Card>
          <Card title="Bank partner">
            <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl text-[10px] font-bold text-white" style={{ background: bank.color }}>{bank.short.slice(0, 4)}</span><div><p className="text-sm font-semibold">{bank.name}</p><p className="text-xs text-ink-faint">{bank.branch}</p></div></div>
            <InfoRow label="Contact" icon={<MessageSquare size={13} />}>{bank.contactPerson}</InfoRow>
            <InfoRow label="Rate">{bank.rate}</InfoRow>
          </Card>
        </div>
      </div>
    </>
  );
}
