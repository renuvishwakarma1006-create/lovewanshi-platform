import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCheck, Eye, Trash2 } from 'lucide-react';
import type { AppNotification, Customer, GoldLead, ServiceRequest } from '@/types';
import { useStore } from '@/store/AppStore';
import { useScope } from '../useScope';
import { Avatar, Badge, Button, Card, EmptyState, Modal, SearchBox, Select, StatusBadge, Tabs } from '@/components/ui';
import { FilterBar, InfoRow, KindIcon, TableWrap, Timeline } from './common';
import { BankChip } from './Finance';
import { fmtDate, fmtDateTime, relTime } from '@/lib/date';
import { cn, inr, title } from '@/lib/format';
import { dashboardLink } from '@/lib/links';
import { LogCallButton } from './LogCall';
import { WalkInButton } from './WalkIn';
import { ExcelButton } from './ExcelButton';
import { DeletedButton } from './Deleted';
import { askDelete } from '@/components/ui/AskDelete';
import { CustomerDetails, HandledBySelect } from './CustomerDetails';
import { fullAddress } from '@/lib/customer';
import { interestName } from '@/lib/analytics';

export const SV_STATUSES: ServiceRequest['status'][] = ['requested', 'scheduled', 'in-progress', 'completed', 'cancelled'];
export const GOLD_STATUSES: GoldLead['status'][] = ['new', 'contacted', 'referred', 'disbursed', 'closed'];

export function ServiceTable({ base, canManage = true, showStaff = true }: { base?: ServiceRequest[]; canManage?: boolean; showStaff?: boolean }) {
  const { state, actions } = useStore();
  const scope = useScope();
  const rows = base ?? scope.serviceRequests;
  const [status, setStatus] = useState<'all' | ServiceRequest['status']>('all');
  const [q, setQ] = useState('');
  const list = useMemo(() => rows.filter((r) => (status === 'all' || r.status === status) && (!q || `${r.id} ${r.customerName} ${r.brand} ${r.model} ${r.requirement}`.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [rows, status, q]);
  return (
    <>
      <Tabs className="mb-4 w-full" value={status} onChange={setStatus} tabs={[{ id: 'all', label: 'All', count: rows.length }, ...SV_STATUSES.map((s) => ({ id: s, label: title(s), count: rows.filter((r) => r.status === s).length }))]} />
      <FilterBar><SearchBox value={q} onChange={setQ} placeholder="Search customer, vehicle, issue…" className="sm:w-72" /></FilterBar>
      {list.length === 0 ? <Card><EmptyState title="No service requests" /></Card> : (
        <TableWrap>
          <table className="table-x min-w-[880px]">
            <thead><tr><th>Request</th><th>Customer</th><th>Vehicle</th><th>Requirement</th><th>Preferred date</th>{showStaff && <th>Handled by</th>}<th>Estimate</th><th>Status</th></tr></thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id}>
                  <td className="font-mono text-xs font-semibold text-navy-700">{r.id}</td>
                  <td><p className="font-medium">{r.customerName}</p><p className="text-xs text-ink-faint">{r.phone} · {r.location}</p></td>
                  <td><p>{r.brand} {r.model}</p><p className="text-xs capitalize text-ink-faint">{r.vehicleType}</p></td>
                  <td className="max-w-[200px]"><p className="truncate">{r.requirement}</p>{r.notes && <p className="truncate text-xs text-ink-faint">{r.notes}</p>}</td>
                  <td className="whitespace-nowrap text-sm">{fmtDate(r.preferredDate, { weekday: 'short', day: 'numeric', month: 'short' })}</td>
                  {showStaff && <td className="text-sm">{state.employees.find((e) => e.id === r.employeeId)?.name}</td>}
                  <td className="tabular-nums">{r.estimate ? inr(r.estimate) : '—'}</td>
                  <td>
                    {canManage ? (
                      <select value={r.status} onChange={(e) => actions.updateServiceStatus(r.id, e.target.value as ServiceRequest['status'])} className="h-8 rounded-md border border-line bg-white px-2.5 text-xs font-semibold capitalize" aria-label={`Status of ${r.id}`}>
                        {SV_STATUSES.map((s) => <option key={s} value={s}>{title(s)}</option>)}
                      </select>
                    ) : <StatusBadge status={r.status} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}

/** Father's name and address of the person, when they are known. */
function GoldPerson({ id }: { id?: string }) {
  const { state } = useStore();
  const c = state.customers.find((x) => x.id === id), line = [c?.fatherName && `Father: ${c.fatherName}`, fullAddress(c)].filter(Boolean);
  return line.length ? <p className="max-w-[260px] text-xs text-ink-soft">{line.map((x) => <span key={x as string} className="block">{x}</span>)}</p> : null;
}

export function GoldTable() {
  const { state, actions } = useStore();
  const [status, setStatus] = useState<'all' | GoldLead['status']>('all');
  const [q, setQ] = useState('');
  const rows = state.goldLeads;
  const list = rows.filter((r) => (status === 'all' || r.status === status) && (!q || `${r.id} ${r.name} ${r.location}`.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <>
      <Tabs className="mb-4 w-full" value={status} onChange={setStatus} tabs={[{ id: 'all', label: 'All', count: rows.length }, ...GOLD_STATUSES.map((s) => ({ id: s, label: title(s), count: rows.filter((r) => r.status === s).length }))]} />
      <FilterBar><SearchBox value={q} onChange={setQ} placeholder="Search name, ID, location…" className="sm:w-72" /></FilterBar>
      <TableWrap>
        <table className="table-x min-w-[860px]">
          <thead><tr><th>Lead</th><th>Customer</th><th className="text-right">Gold (g)</th><th className="text-right">Loan requested</th><th>Preferred lender</th><th>Executive</th><th>Received</th><th>Status</th></tr></thead>
          <tbody>
            {list.map((g) => (
              <tr key={g.id}>
                <td className="font-mono text-xs font-semibold text-navy-700">{g.id}</td>
                <td><p className="font-medium">{g.name}</p><p className="text-xs text-ink-faint">{g.phone} · {g.location}</p><GoldPerson id={g.customerId} />{g.notes && <p className="max-w-[220px] truncate text-xs text-ink-faint">{g.notes}</p>}</td>
                <td className="text-right tabular-nums">{g.goldGrams}</td>
                <td className="text-right font-semibold tabular-nums">{inr(g.loanAmount)}</td>
                <td><BankChip id={g.bankId} /></td>
                <td className="text-sm">{state.employees.find((e) => e.id === g.employeeId)?.name}</td>
                <td className="whitespace-nowrap text-xs text-ink-soft">{relTime(g.createdAt)}</td>
                <td>
                  <select value={g.status} onChange={(e) => actions.updateGoldStatus(g.id, e.target.value as GoldLead['status'])} className="h-8 rounded-md border border-line bg-white px-2.5 text-xs font-semibold" aria-label={`Status of ${g.id}`}>
                    {GOLD_STATUSES.map((s) => <option key={s} value={s}>{title(s)}</option>)}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
    </>
  );
}

export function NotificationsView() {
  const { actions } = useStore();
  const { notifications, role, uid } = useScope();
  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const list = notifications.filter((n) => tab === 'all' || !n.read);
  const unread = notifications.filter((n) => !n.read).length;
  const mine = (n: AppNotification) => !!n.userId || role === 'owner'; // a message to everybody of a role stays for the others
  const remove = async (l: AppNotification[]) => {
    if (await askDelete(l.length === 1 ? { what: 'Delete this message?', name: l[0].title } : { what: 'Delete all these messages?', name: String(l.length) })) actions.deleteNotifications(l.map((n) => n.id));
  };
  return (
    <Card title="Notification centre" subtitle={`${unread} unread`} action={<div className="flex flex-wrap gap-2"><Tabs value={tab} onChange={setTab} tabs={[{ id: 'all', label: 'All' }, { id: 'unread', label: 'Unread', count: unread }]} />{unread > 0 && <Button size="sm" variant="outline" icon={<CheckCheck size={14} />} onClick={() => actions.markAllRead(role!, uid)}>Mark all read</Button>}{list.some(mine) && <Button size="sm" variant="outline" className="text-red-600" icon={<Trash2 size={14} />} onClick={() => void remove(list.filter(mine))}>Delete all</Button>}</div>} bodyClass="p-0">
      {list.length === 0 ? <EmptyState title="You’re all caught up" text="New alerts will appear here." /> : (
        <ul>
          {list.map((n: AppNotification) => {
            const I = KindIcon[n.kind];
            return (
              <li key={n.id} className={cn('flex gap-4 border-b border-line/60 px-5 py-4 last:border-0', !n.read && 'bg-gold-50/40')}>
                <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', n.kind === 'overdue' || n.kind === 'alert' ? 'bg-red-50 text-red-600' : n.kind === 'callback' ? 'bg-gold-100 text-gold-800' : 'bg-navy-50 text-navy-700')}><I size={18} /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><p className="text-sm font-semibold">{n.title}</p>{!n.read && <Badge tone="gold">New</Badge>}</div>
                  <p className="mt-0.5 text-sm text-ink-soft">{n.body}</p>
                  <p className="mt-1 text-xs text-ink-faint">{fmtDateTime(n.at)} · {relTime(n.at)}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  {dashboardLink(n.link) && <Link to={dashboardLink(n.link)!} onClick={() => actions.markRead(n.id)} className="btn btn-sm btn-outline">Open</Link>}
                  {!n.read && <button onClick={() => actions.markRead(n.id)} className="text-xs font-medium text-navy-600 hover:underline">Mark read</button>}
                  {mine(n) && <button type="button" onClick={() => void remove([n])} className="inline-flex min-h-8 items-center gap-1 text-xs font-medium text-red-600 hover:underline"><Trash2 size={13} />Delete</button>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

export function CustomersView({ base, showOwner = true }: { base?: Customer[]; showOwner?: boolean }) {
  const { state, actions, toast } = useStore();
  const scope = useScope();
  const canDelete = scope.role === 'owner' || scope.role === 'manager';
  const remove = async (c: Customer) => {
    if (!(await askDelete({ what: 'Delete this customer?', name: `${c.name} · ${c.phone}`, text: 'All enquiries, reminders, calls, finance and service requests of this customer go out of the lists too.', kept: true }))) return;
    try { await actions.deleteItem('customer', c.id); setOpen(null); } catch (e) { toast((e as Error).message, 'error'); }
  };
  const rows = base ?? scope.customers;
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [emp, setEmp] = useState('');
  const [open, setOpen] = useState<Customer | null>(null);
  const [limit, setLimit] = useState(50);
  const team = state.employees.filter((e) => rows.some((c) => c.employeeId === e.id));
  const count = useMemo(() => { const m = new Map<string, number>(); for (const e of state.enquiries) m.set(e.customerId, (m.get(e.customerId) ?? 0) + 1); return m; }, [state.enquiries]);
  const list = rows.filter((c) => (!status || c.status === status) && (!emp || (emp === 'none' ? !c.employeeId : c.employeeId === emp)) && (!q || `${c.name} ${c.phone} ${c.phone.replace(/\D/g, '')} ${c.location} ${c.fatherName ?? ''} ${fullAddress(c)}`.toLowerCase().includes(q.toLowerCase())));
  const live = open ? state.customers.find((c) => c.id === open.id) ?? open : null;
  const bought = (state.sales ?? []).filter((s) => !s.cancelled && s.customerId === live?.id);
  return (
    <>
      <FilterBar main={<WalkInButton />} foot={<>
        <span className="text-sm text-ink-faint sm:mr-auto">{list.length} customers</span>
        <ExcelButton list="customers" ids={list.map((c) => c.id)} />
        {canDelete && <DeletedButton kind="customer" />}
      </>}>
        <SearchBox value={q} onChange={setQ} placeholder="Search name, phone, village…" className="sm:w-72" />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="h-11 sm:w-44" aria-label="Status"><option value="">All statuses</option>{['lead', 'active', 'customer', 'inactive'].map((s) => <option key={s} value={s}>{title(s)}</option>)}</Select>
        {showOwner && <Select value={emp} onChange={(e) => setEmp(e.target.value)} className="h-11 sm:w-52" aria-label="Handled by"><option value="">Handled by anyone</option>{team.map((e) => <option key={e.id} value={e.id}>{e.name} · {e.code}</option>)}{rows.some((c) => !c.employeeId) && <option value="none">Nobody yet</option>}</Select>}
      </FilterBar>
      <TableWrap footer={list.length > limit ? <button className="font-semibold text-navy-700" onClick={() => setLimit((l) => l + 50)}>Show more ({list.length - limit} remaining)</button> : undefined}>
        <table className="table-x min-w-[820px]">
          <thead><tr><th>Customer</th><th>Location</th><th>Interest</th><th>Source</th>{showOwner && <th>Handled by</th>}<th>Enquiries</th><th>Since</th><th>Status</th><th /></tr></thead>
          <tbody>
            {list.slice(0, limit).map((c) => (
              <tr key={c.id}>
                <td><div className="flex items-center gap-2.5"><Avatar name={c.name} size={32} /><div><p className="font-medium">{c.name}</p>{c.fatherName && <p className="text-xs text-ink-soft">{`Father: ${c.fatherName}`}</p>}<p className="whitespace-nowrap text-xs text-ink-faint">{c.phone}</p></div></div></td>
                <td>{fullAddress(c) ? <span className="block max-w-[240px] text-sm" data-no-translate>{fullAddress(c)}</span> : c.location}</td>
                <td className="capitalize max-sm:!hidden">{interestName(c.interest)}</td>
                <td className="max-sm:!hidden"><Badge className="capitalize">{c.source}</Badge></td>
                {showOwner && <td className="text-sm">{state.employees.find((e) => e.id === c.employeeId)?.name ?? 'Nobody yet'}</td>}
                <td className="tabular-nums">{count.get(c.id) ?? 0}</td>
                <td className="whitespace-nowrap text-xs text-ink-soft max-sm:!hidden">{fmtDate(c.joinedAt, { month: 'short', year: 'numeric' })}</td>
                <td><StatusBadge status={c.status} /></td>
                <td><div className="flex gap-2 whitespace-nowrap"><button onClick={() => setOpen(c)} className="btn btn-sm btn-outline"><Eye size={13} />View</button>{canDelete && <button type="button" onClick={() => void remove(c)} className="btn btn-sm btn-outline text-red-600"><Trash2 size={13} />Delete</button>}</div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
      {live && (
        <Modal open onClose={() => setOpen(null)} size="lg" title={live.name} subtitle={`${live.phone} · ${live.location}`}
          footer={<>{canDelete && <Button variant="outline" className="text-red-600 sm:mr-auto" icon={<Trash2 size={15} />} onClick={() => void remove(live)}>Delete</Button>}<a href={`tel:${live.phone.replace(/\s/g, '')}`} className="btn btn-md btn-outline">Call</a><LogCallButton customerId={live.id} customerName={live.name} size="md" variant="gold" /></>}>
          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <InfoRow label="Status"><select value={live.status} onChange={(e) => actions.updateCustomerStatus(live.id, e.target.value as Customer['status'])} className="h-8 rounded-md border border-line px-2.5 text-xs font-semibold">{['lead', 'active', 'customer', 'inactive'].map((s) => <option key={s} value={s}>{title(s)}</option>)}</select></InfoRow>
              <InfoRow label="Email">{live.email ?? '—'}</InfoRow>
              <InfoRow label="Source"><span className="capitalize">{live.source}</span></InfoRow>
              <InfoRow label="Interest"><span className="capitalize">{interestName(live.interest)}</span></InfoRow>
              <InfoRow label="Handled by"><HandledBySelect c={live} /></InfoRow>
              <InfoRow label="Customer since">{fmtDate(live.joinedAt)}</InfoRow>
              <CustomerDetails customerId={live.id} className="mt-4" />
              {bought.length > 0 && <><p className="label mt-5">Bought from us</p>
                <ul className="space-y-2">{bought.map((s) => <li key={s.id} className="flex items-center justify-between gap-3 rounded-lg bg-brand-ivory px-3 py-2 text-sm"><span data-no-translate><b className="font-mono text-xs">{s.ref}</b> · {s.title}<span className="block text-xs text-ink-faint">{fmtDate(s.date)}</span></span><b className="tabular-nums">{inr(s.price)}</b></li>)}</ul></>}
              <p className="label mt-5">Enquiries</p>
              <ul className="space-y-2">{state.enquiries.filter((e) => e.customerId === live.id).slice(0, 5).map((e) => <li key={e.id} className="flex items-center justify-between rounded-lg bg-brand-ivory px-3 py-2 text-sm"><span><b className="font-mono text-xs">{e.id}</b> · <span className="capitalize">{e.type}</span></span><StatusBadge status={e.status} /></li>)}</ul>
            </div>
            <div><p className="label">Interaction timeline</p><div className="scrollbar-thin max-h-[420px] overflow-y-auto pr-1"><Timeline items={state.interactions.filter((i) => i.customerId === live.id)} /></div></div>
          </div>
        </Modal>
      )}
    </>
  );
}
