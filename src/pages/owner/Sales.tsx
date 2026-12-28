/** Owner → Sales: every single sale, what was received and what is still to be paid. */
import { useMemo, useState } from 'react';
import { Ban, Download, IndianRupee, Pencil } from 'lucide-react';
import { useStore } from '@/store/AppStore';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { FilterBar, TableWrap } from '@/components/dashboard/modules/common';
import { CancelSaleModal, RecordSaleModal } from '@/components/dashboard/modules/Sales';
import { Badge, Button, EmptyState, SearchBox, Select, StatCard } from '@/components/ui';
import { downloadCsv } from '@/lib/analytics';
import { fmtDate, monthLabel } from '@/lib/date';
import { inr } from '@/lib/format';
import { paymentLabel, type Sale } from '@/services/sales';

/** Text typed by people must not start a formula when the file is opened in Excel. */
const cell = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);

export default function OwnerSales() {
  const { state } = useStore();
  const [month, setMonth] = useState('');
  const [show, setShow] = useState<'' | 'due' | 'cancelled'>('');
  const [q, setQ] = useState('');
  const [form, setForm] = useState<Sale | 'new' | null>(null);
  const [cancel, setCancel] = useState<Sale | null>(null);
  const all = state.sales;
  const months = useMemo(() => [...new Set((all ?? []).map((s) => s.date.slice(0, 7)))].sort().reverse(), [all]);
  const years = [...new Set(months.map((m) => m.slice(0, 4)))];
  const buyerOf = (s: Sale) => state.customers.find((c) => c.id === s.customerId)?.name ?? s.buyer;
  const sellerOf = (s: Sale) => state.employees.find((e) => e.id === s.employeeId)?.name ?? '';
  const list = (all ?? []).filter((s) => s.date.startsWith(month)
    && (show === 'cancelled' ? s.cancelled : show === 'due' ? !s.cancelled && s.received < s.price : true)
    && (!q || `${s.ref} ${s.title} ${buyerOf(s)} ${sellerOf(s)} ${s.notes}`.toLowerCase().includes(q.trim().toLowerCase())));
  const live = list.filter((s) => !s.cancelled);
  const sum = (f: (s: Sale) => number) => live.reduce((n, s) => n + f(s), 0);
  const due = live.filter((s) => s.received < s.price).length;
  const exportCsv = () => downloadCsv(`lovewanshi-sales${month ? `-${month}` : ''}.csv`, [['Sale', 'Date', 'Vehicle', 'Buyer', 'Price', 'Received', 'Balance', 'Payment', 'Sold by', 'Status', 'Notes'],
    ...list.map((s) => [s.ref, s.date, cell(s.title), cell(buyerOf(s)), s.price, s.received, s.price - s.received, paymentLabel(s.paymentType), cell(sellerOf(s)), s.cancelled ? `Cancelled: ${s.cancelReason}` : 'Recorded', cell(s.notes)])]);

  if (!all) return <><PageHeader title="Sales" /><EmptyState title="The sales list is not switched on yet" text="Until then, sales are kept as monthly totals on the Overview page." /></>;
  return (
    <>
      <PageHeader title="Sales" sub="Every sale, what was received and what is still to be paid" actions={<>
        <Button variant="outline" icon={<Download size={15} />} disabled={!list.length} onClick={exportCsv}>Download list</Button>
        <Button variant="gold" icon={<IndianRupee size={15} />} onClick={() => setForm('new')}>Record a sale</Button>
      </>} />
      {state.salesFailed && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">The sales list could not be loaded, so it may be incomplete. Please reload the page.</p>}
      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Vehicles sold" value={live.length} />
        <StatCard label="Sales value" value={inr(sum((s) => s.price))} />
        <StatCard label="Received" value={inr(sum((s) => s.received))} />
        <StatCard label="Balance to receive" value={inr(sum((s) => s.price - s.received))} hint={due ? `from ${due} ${due === 1 ? 'sale' : 'sales'}` : undefined} />
      </div>
      <FilterBar>
        <SearchBox value={q} onChange={setQ} placeholder="Search vehicle, buyer or number…" className="sm:w-72" />
        <Select value={month} onChange={(e) => setMonth(e.target.value)} className="h-10 sm:w-48" aria-label="Period"><option value="">All dates</option>
          {years.map((y) => <option key={y} value={y}>{`Year ${y}`}</option>)}{months.map((m) => <option key={m} value={m}>{monthLabel(m, true)}</option>)}</Select>
        <Select value={show} onChange={(e) => setShow(e.target.value as 'due')} className="h-10 sm:w-48" aria-label="Show"><option value="">All sales</option><option value="due">Balance to receive</option><option value="cancelled">Cancelled</option></Select>
      </FilterBar>
      {list.length === 0 ? <EmptyState title={all.length ? 'No sale matches' : 'No sales yet'} text={all.length ? 'Try another period or search.' : 'Record a sale to start the list. Sales from before are only in the monthly figures; you can add them here too.'} /> : (
        <TableWrap>
          <table className="table-x min-w-[980px]">
            <thead><tr><th>Date</th><th>Vehicle</th><th>Buyer</th><th className="text-right">Price</th><th className="text-right">Received</th><th className="text-right">Balance</th><th>Payment</th><th>Sold by</th><th /></tr></thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.id} className={s.cancelled ? 'opacity-60' : undefined}>
                  <td className="whitespace-nowrap">{fmtDate(s.date)}</td>
                  <td><p className="font-medium" data-no-translate>{s.title}</p><p className="text-xs text-ink-faint" data-no-translate>{s.ref}</p>{s.notes && <p className="max-w-[260px] truncate text-xs text-ink-faint" title={s.notes} data-no-translate>{s.notes}</p>}</td>
                  <td data-no-translate>{buyerOf(s) || '—'}</td>
                  <td className="text-right font-semibold tabular-nums">{inr(s.price)}</td>
                  <td className="text-right tabular-nums">{inr(s.received)}</td>
                  <td className="text-right tabular-nums">{s.cancelled ? <Badge tone="gray">Cancelled</Badge> : s.received < s.price ? <span className="font-semibold text-red-700">{inr(s.price - s.received)}</span> : <Badge tone="green">Paid</Badge>}</td>
                  <td>{paymentLabel(s.paymentType) || '—'}</td>
                  <td data-no-translate>{sellerOf(s) || '—'}</td>
                  <td>{!s.cancelled ? <div className="flex items-center justify-end gap-1">
                    <button type="button" className="flex h-11 w-11 items-center justify-center rounded-lg text-ink-faint hover:bg-brand-cream/70 hover:text-ink" aria-label={`Edit ${s.ref}`} title="Edit or add a payment" onClick={() => setForm(s)}><Pencil size={15} /></button>
                    <button type="button" className="flex h-11 w-11 items-center justify-center rounded-lg text-ink-faint hover:bg-red-50 hover:text-red-600" aria-label={`Cancel ${s.ref}`} title="Cancel sale" onClick={() => setCancel(s)}><Ban size={15} /></button>
                  </div> : <span className="text-xs" data-no-translate>{s.cancelReason}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
      {form && <RecordSaleModal sale={form === 'new' ? undefined : form} onClose={() => setForm(null)} />}
      {cancel && <CancelSaleModal sale={cancel} onClose={() => setCancel(null)} />}
    </>
  );
}
