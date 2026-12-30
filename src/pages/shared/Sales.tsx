/** Sales: everything sold, who bought it, what was received and what is still to be paid. The owner sees all, a manager the own team, an employee the own sales. */
import { useMemo, useState } from 'react';
import { Ban, Eye, IndianRupee, Pencil, Trash2 } from 'lucide-react';
import { useStore } from '@/store/AppStore';
import { useScope } from '@/components/dashboard/useScope';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { FilterBar, TableWrap } from '@/components/dashboard/modules/common';
import { DeletedButton } from '@/components/dashboard/modules/Deleted';
import { ExcelButton } from '@/components/dashboard/modules/ExcelButton';
import { CancelSaleModal, RecordSaleModal, SaleDetail } from '@/components/dashboard/modules/Sales';
import { askDelete } from '@/components/ui/AskDelete';
import { Badge, Button, EmptyState, SearchBox, Select, StatCard } from '@/components/ui';
import { fullAddress } from '@/lib/customer';
import { fmtDate, monthLabel } from '@/lib/date';
import { inr } from '@/lib/format';
import { paymentLabel, saleKindLabel, SOLD_VIA, soldViaLabel, type Sale } from '@/services/sales';

const SUB = { owner: 'Everything sold, who bought it and what is still to be paid', manager: 'What your team sold, who bought it and what is still to be paid', employee: 'What you sold, who bought it and what is still to be paid' };

export default function Sales() {
  const { state, actions, toast } = useStore();
  const { role } = useScope();
  const remove = async (s: Sale) => {
    const sold = !s.cancelled && state.vehicles.find((v) => v.id === s.vehicleId)?.status === 'sold';
    const yes = await askDelete({ what: 'Delete this sale?', name: `${s.ref} · ${s.title} · ${inr(s.price)}`, text: s.inTotals && !s.cancelled ? 'It goes out of the list and out of the monthly figures. The customer stays.' : 'It goes out of the list. The customer stays.', kept: true,
      option: sold ? { label: 'Offer the vehicle again', hint: 'It is shown on the website as available.' } : undefined });
    if (yes) try { await actions.deleteItem('sale', s.id, yes.option); } catch (e) { toast((e as Error).message, 'error'); }
  };
  const [month, setMonth] = useState('');
  const [show, setShow] = useState<'' | 'due' | 'cancelled'>('');
  const [via, setVia] = useState('');
  const [emp, setEmp] = useState('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [form, setForm] = useState<Sale | 'new' | null>(null);
  const [cancel, setCancel] = useState<Sale | null>(null);
  const all = state.sales;
  const months = useMemo(() => [...new Set((all ?? []).map((s) => s.date.slice(0, 7)))].sort().reverse(), [all]);
  const years = [...new Set(months.map((m) => m.slice(0, 4)))];
  const buyerOf = (s: Sale) => state.customers.find((c) => c.id === s.customerId);
  const sellerOf = (s: Sale) => state.employees.find((e) => e.id === s.employeeId);
  const sellers = state.employees.filter((e) => (all ?? []).some((s) => s.employeeId === e.id));
  const list = (all ?? []).filter((s) => {
    const c = buyerOf(s), e = sellerOf(s);
    return s.date.startsWith(month) && (show === 'cancelled' ? s.cancelled : show === 'due' ? !s.cancelled && s.received < s.price : true) && (!via || s.via === via) && (!emp || s.employeeId === emp)
      && (!q || `${s.ref} ${s.title} ${c?.name ?? s.buyer} ${c?.phone ?? ''} ${c?.phone.replace(/\D/g, '') ?? ''} ${c?.fatherName ?? ''} ${fullAddress(c)} ${e?.name ?? ''} ${s.notes}`.toLowerCase().includes(q.trim().toLowerCase()));
  });
  const live = list.filter((s) => !s.cancelled);
  const sum = (f: (s: Sale) => number) => live.reduce((n, s) => n + f(s), 0);
  const due = live.filter((s) => s.received < s.price).length;
  const canEdit = role === 'owner' || role === 'manager';
  const shown = open ? all?.find((s) => s.id === open) : undefined;

  if (!all) return <><PageHeader title="Sales" /><EmptyState title="The sales list is not switched on yet" text="Until then, sales are kept as monthly totals on the Overview page." /></>;
  return (
    <>
      <PageHeader title="Sales" sub={SUB[role as 'owner'] ?? SUB.employee} actions={<>
        {(role === 'owner' || role === 'manager') && <DeletedButton kind="sale" />}
        <ExcelButton list="sales" ids={list.map((s) => s.id)} />
        <Button variant="gold" icon={<IndianRupee size={15} />} onClick={() => setForm('new')}>Record a sale</Button>
      </>} />
      {state.salesFailed && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">The sales list could not be loaded, so it may be incomplete. Please reload the page.</p>}
      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Vehicles sold" value={live.filter((s) => s.kind === 'vehicle').length} />
        <StatCard label="Sales value" value={inr(sum((s) => s.price))} />
        <StatCard label="Received" value={inr(sum((s) => s.received))} />
        <StatCard label="Balance to receive" value={inr(sum((s) => s.price - s.received))} hint={due ? `from ${due} ${due === 1 ? 'sale' : 'sales'}` : undefined} />
      </div>
      <FilterBar>
        <SearchBox value={q} onChange={setQ} placeholder="Search vehicle, buyer, village…" className="sm:w-72" />
        <Select value={month} onChange={(e) => setMonth(e.target.value)} className="h-11 sm:w-44" aria-label="Period"><option value="">All dates</option>
          {years.map((y) => <option key={y} value={y}>{`Year ${y}`}</option>)}{months.map((m) => <option key={m} value={m}>{monthLabel(m, true)}</option>)}</Select>
        <Select value={show} onChange={(e) => setShow(e.target.value as 'due')} className="h-11 sm:w-44" aria-label="Show"><option value="">All sales</option><option value="due">Balance to receive</option><option value="cancelled">Cancelled</option></Select>
        <Select value={via} onChange={(e) => setVia(e.target.value)} className="h-11 sm:w-44" aria-label="Sold through"><option value="">Sold anywhere</option>{SOLD_VIA.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</Select>
        {canEdit && sellers.length > 0 && <Select value={emp} onChange={(e) => setEmp(e.target.value)} className="h-11 sm:w-52" aria-label="Employee"><option value="">Sold by anyone</option>{sellers.map((e) => <option key={e.id} value={e.id}>{e.name} · {e.code}</option>)}</Select>}
      </FilterBar>
      {list.length === 0 ? <EmptyState figure={all.length ? 'loupe' : 'drawer'} title={all.length ? 'No sale matches' : 'No sales yet'} text={all.length ? 'Try another period or search.' : role === 'owner' ? 'Record a sale to start the list. Sales from before are only in the monthly figures; you can add them here too.' : 'Record a sale to start the list.'} /> : (
        <TableWrap>
          <table className="table-x min-w-[1080px]">
            <thead><tr><th>Date</th><th>What was sold</th><th>Buyer</th><th className="text-right">Price</th><th className="text-right">Received</th><th className="text-right">Balance</th><th>Sold through</th><th>Sold by</th><th /></tr></thead>
            <tbody>
              {list.map((s) => {
                const c = buyerOf(s), e = sellerOf(s);
                return (
                  <tr key={s.id} className={s.cancelled ? 'opacity-60' : undefined}>
                    <td className="whitespace-nowrap">{fmtDate(s.date)}</td>
                    <td><p className="font-medium" data-no-translate>{s.title}</p><p className="whitespace-nowrap text-xs text-ink-faint"><span data-no-translate>{s.ref}</span>{s.kind !== 'vehicle' && <> · <span>{saleKindLabel(s.kind)}</span></>}</p>{s.notes && <p className="max-w-[240px] truncate text-xs text-ink-faint" title={s.notes} data-no-translate>{s.notes}</p>}</td>
                    <td><p className="font-medium" data-no-translate>{(c?.name ?? s.buyer) || '—'}</p>{c?.fatherName && <p className="text-xs text-ink-soft">{`Father: ${c.fatherName}`}</p>}{c && <p className="whitespace-nowrap text-xs text-ink-faint">{c.phone}</p>}{fullAddress(c) && <p className="max-w-[220px] text-xs text-ink-faint" data-no-translate>{fullAddress(c)}</p>}</td>
                    <td className="text-right font-semibold tabular-nums">{inr(s.price)}</td>
                    <td className="text-right tabular-nums">{inr(s.received)}</td>
                    <td className="text-right tabular-nums">{s.cancelled ? <><Badge tone="gray">Cancelled</Badge>{s.cancelReason && <p className="mt-1 max-w-[160px] text-xs" data-no-translate>{s.cancelReason}</p>}</> : s.received < s.price ? <span className="font-semibold text-red-700">{inr(s.price - s.received)}</span> : <Badge tone="green">Paid</Badge>}</td>
                    <td><p>{soldViaLabel(s.via) || '—'}</p>{s.paymentType && <p className="text-xs text-ink-faint">{paymentLabel(s.paymentType)}</p>}</td>
                    <td data-no-translate>{e ? <><p>{e.name}</p><p className="whitespace-nowrap text-xs text-ink-faint">{e.code}</p></> : '—'}</td>
                    <td><div className="flex items-center justify-end gap-1">
                      <button type="button" className="flex h-11 w-11 items-center justify-center rounded-lg text-ink-faint hover:bg-brand-cream/70 hover:text-ink" aria-label={`Open ${s.ref}`} title="All details" onClick={() => setOpen(s.id)}><Eye size={15} /></button>
                      {canEdit && !s.cancelled && <button type="button" className="flex h-11 w-11 items-center justify-center rounded-lg text-ink-faint hover:bg-brand-cream/70 hover:text-ink" aria-label={`Edit ${s.ref}`} title="Edit or add a payment" onClick={() => setForm(s)}><Pencil size={15} /></button>}
                      {role === 'owner' && !s.cancelled && <button type="button" className="flex h-11 w-11 items-center justify-center rounded-lg text-ink-faint hover:bg-red-50 hover:text-red-600" aria-label={`Cancel ${s.ref}`} title="Cancel sale" onClick={() => setCancel(s)}><Ban size={15} /></button>}
                      {canEdit && <button type="button" className="flex h-11 w-11 items-center justify-center rounded-lg text-red-600 hover:bg-red-50" aria-label={`Delete ${s.ref}`} title="Delete" onClick={() => void remove(s)}><Trash2 size={15} /></button>}
                    </div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      )}
      {shown && <SaleDetail sale={shown} onClose={() => setOpen(null)} onEdit={canEdit ? () => { setOpen(null); setForm(shown); } : undefined} />}
      {form && <RecordSaleModal sale={form === 'new' ? undefined : form} onClose={() => setForm(null)} />}
      {cancel && <CancelSaleModal sale={cancel} onClose={() => setCancel(null)} />}
    </>
  );
}
