import { useMemo, useState } from 'react';
import { CheckCircle2, Landmark, Loader2, Pencil, Plus, XCircle } from 'lucide-react';
import { Badge, Button, Card, Field, Input, Modal, Select, StatCard, Textarea } from '@/components/ui';
import { TableWrap } from '@/components/dashboard/modules/common';
import { EmptyBlock, ErrorBlock, LoadingBlock } from '@/components/service/ServiceUi';
import { useStore } from '@/store/AppStore';
import { fmtDate, fmtDateTime } from '@/lib/date';
import {
  errMessage, fetchRc, money, outstanding, rcDecideDrawdown, rcDecideSettlement, rcRequestDrawdown, rcRequestSettlement, rcSaveAccount, useAsync, type RcSummary, type RcTx,
} from '@/services/financePartners';

/**
 * RC limit management.
 *  side "dealer"  = LOVEWANSHI owner: requests drawdowns and settlements, decides settlements the lender raises.
 *  side "partner" = a finance partner's portal: approves drawdowns and dealer settlements (partner admins), raises settlements.
 * Sanctioned limit − approved drawdowns + approved repayments = available. Every change is audited in the database.
 */
export function RcModule({ side, isAdmin, partners }: { side: 'dealer' | 'partner'; isAdmin: boolean; partners?: { id: string; display_name: string }[] }) {
  const { toast } = useStore();
  const data = useAsync(fetchRc, []);
  const [acct, setAcct] = useState<null | { id?: string; partner_id: string; name: string; last4: string; limit: string; from: string; to: string; status: string; notes: string }>(null);
  const [draw, setDraw] = useState<null | { account: RcSummary; amount: string; reference: string; due: string; note: string }>(null);
  const [settle, setSettle] = useState<null | { tx: RcTx; amount: string; note: string; max: number }>(null);
  const [decide, setDecide] = useState<null | { kind: 'drawdown' | 'settlement'; id: string; approve: boolean; note: string; label: string }>(null);
  const [busy, setBusy] = useState('');
  const run = async (key: string, fn: () => Promise<unknown>, ok: string) => { setBusy(key); try { await fn(); toast(ok); await data.reload(); return true; } catch (x) { toast(errMessage(x), 'error'); return false; } finally { setBusy(''); } };
  const totals = useMemo(() => (data.data?.accounts ?? []).reduce((t, a) => ({ s: t.s + a.sanctioned_limit, u: t.u + a.utilized, a: t.a + a.available, o: t.o + a.overdue }), { s: 0, u: 0, a: 0, o: 0 }), [data.data]);

  if (data.loading) return <LoadingBlock />;
  if (data.error || !data.data) return <ErrorBlock message={data.error} onRetry={data.reload} />;
  const { accounts, transactions, settlements } = data.data;
  const canManageAccounts = side === 'dealer' || isAdmin;
  const pendingDraws = transactions.filter((t) => t.kind === 'drawdown' && t.status === 'pending');
  const pendingSettle = settlements.filter((s) => s.status === 'pending');
  const accName = (id: string) => accounts.find((a) => a.account_id === id)?.account_name ?? '';

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Sanctioned limits" value={money(totals.s) ?? '₹0'} icon={<Landmark size={18} />} />
        <StatCard label="Utilised" value={money(totals.u) ?? '₹0'} />
        <StatCard label="Available" value={money(totals.a) ?? '₹0'} />
        <StatCard label="Overdue receivables" value={money(totals.o) ?? '₹0'} hint="Past due date, not yet settled" />
      </div>

      <Card title="RC accounts" action={canManageAccounts && (side === 'partner' || (partners?.length ?? 0) > 0) ? <Button size="sm" variant="gold" icon={<Plus size={14} />} onClick={() => setAcct({ partner_id: side === 'dealer' ? partners?.[0]?.id ?? '' : '', name: '', last4: '', limit: '', from: '', to: '', status: 'active', notes: '' })}>New RC account</Button> : undefined}>
        {accounts.length === 0 ? <EmptyBlock icon={<Landmark />} title="No RC accounts yet" text="Record each sanctioned limit here to track utilisation, receivables and settlements." /> : (
          <TableWrap>
            <table className="w-full min-w-[860px] text-sm">
              <thead className="bg-surface-muted text-left text-[11.5px] uppercase tracking-wider text-ink-faint"><tr>{side === 'dealer' && <th className="px-4 py-3 font-normal">Partner</th>}<th className="px-3 py-3 font-normal">Account</th><th className="px-3 py-3 text-right font-normal">Sanctioned</th><th className="px-3 py-3 text-right font-normal">Utilised</th><th className="px-3 py-3 text-right font-normal">Available</th><th className="px-3 py-3 text-right font-normal">Overdue</th><th className="px-3 py-3 font-normal">Status</th><th className="px-4 py-3" /></tr></thead>
              <tbody>{accounts.map((a) => (
                <tr key={a.account_id} className="border-t border-[#f0f2f5]">
                  {side === 'dealer' && <td className="px-4 py-2.5">{a.partner_name}</td>}
                  <td className="px-3 py-2.5">{a.account_name}{a.account_number_last4 && <span className="block text-[11.5px] text-ink-faint" data-no-translate>•••• {a.account_number_last4}</span>}{a.valid_to && <span className="block text-[11.5px] text-ink-faint">Valid till {fmtDate(a.valid_to)}</span>}</td>
                  <td className="px-3 py-2.5 text-right">{money(a.sanctioned_limit)}</td>
                  <td className="px-3 py-2.5 text-right">{money(a.utilized)}{a.pending_drawdowns > 0 && <span className="block text-[11px] text-gold-700">+{money(a.pending_drawdowns)} pending</span>}</td>
                  <td className="px-3 py-2.5 text-right font-medium">{money(a.available)}</td>
                  <td className="px-3 py-2.5 text-right">{a.overdue > 0 ? <span className="text-red-600">{money(a.overdue)}</span> : '—'}</td>
                  <td className="px-3 py-2.5"><Badge tone={a.status === 'active' ? 'green' : a.status === 'suspended' ? 'amber' : 'gray'}>{a.status}</Badge></td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right">
                    {side === 'dealer' && a.status === 'active' && <Button size="sm" variant="outline" onClick={() => setDraw({ account: a, amount: '', reference: '', due: '', note: '' })}>Request drawdown</Button>}
                    {canManageAccounts && <button type="button" aria-label={`Edit ${a.account_name}`} className="ml-1 p-1 text-ink-soft hover:text-navy-700" onClick={() => setAcct({ id: a.account_id, partner_id: a.partner_id, name: a.account_name, last4: a.account_number_last4 ?? '', limit: String(a.sanctioned_limit), from: a.valid_from ?? '', to: a.valid_to ?? '', status: a.status, notes: '' })}><Pencil size={15} /></button>}
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </TableWrap>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Approvals waiting" subtitle={side === 'partner' ? (isAdmin ? 'Drawdowns and settlement requests from LOVEWANSHI' : 'Only your organisation’s admin can approve') : 'Settlement requests raised by lenders'}>
          {pendingDraws.length + pendingSettle.length === 0 ? <p className="text-sm text-ink-faint">Nothing waiting.</p> : (
            <ul className="divide-y divide-[#f0f2f5] text-sm">
              {pendingDraws.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <span>Drawdown <b>{money(t.amount)}</b> · {accName(t.account_id)}<span className="block text-[11.5px] text-ink-faint">{t.reference ?? ''}{t.due_date ? ` · due ${fmtDate(t.due_date)}` : ''} · by {t.requested_by_name}</span></span>
                  {side === 'partner' && isAdmin ? <span className="flex gap-1.5"><Button size="sm" variant="gold" onClick={() => setDecide({ kind: 'drawdown', id: t.id, approve: true, note: '', label: `drawdown of ${money(t.amount)}` })}>Approve</Button><Button size="sm" variant="ghost" onClick={() => setDecide({ kind: 'drawdown', id: t.id, approve: false, note: '', label: `drawdown of ${money(t.amount)}` })}>Reject</Button></span> : <Badge tone="gold">Awaiting lender</Badge>}
                </li>
              ))}
              {pendingSettle.map((s) => {
                const mine = (side === 'dealer' && s.requested_side === 'partner') || (side === 'partner' && isAdmin && s.requested_side === 'dealer');
                return (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span>Settlement <b>{money(s.amount)}</b> · {accName(s.account_id)}<span className="block text-[11.5px] text-ink-faint">Raised by {s.requested_side === 'dealer' ? 'LOVEWANSHI' : 'lender'} · {s.requested_by_name}{s.note ? ` · ${s.note}` : ''}</span></span>
                    {mine ? <span className="flex gap-1.5"><Button size="sm" variant="gold" onClick={() => setDecide({ kind: 'settlement', id: s.id, approve: true, note: '', label: `settlement of ${money(s.amount)}` })}>Approve</Button><Button size="sm" variant="ghost" onClick={() => setDecide({ kind: 'settlement', id: s.id, approve: false, note: '', label: `settlement of ${money(s.amount)}` })}>Reject</Button></span> : <Badge tone="gold">Awaiting {s.requested_side === 'dealer' ? 'lender' : 'LOVEWANSHI'}</Badge>}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card title="Receivables" subtitle="Approved drawdowns with an outstanding balance">
          {(() => {
            const open = transactions.filter((t) => t.kind === 'drawdown' && t.status === 'approved').map((t) => ({ t, o: outstanding(transactions, t) })).filter((x) => x.o > 0);
            return open.length === 0 ? <p className="text-sm text-ink-faint">Nothing outstanding.</p> : (
              <ul className="divide-y divide-[#f0f2f5] text-sm">{open.map(({ t, o }) => {
                const overdue = t.due_date && t.due_date < new Date().toISOString().slice(0, 10);
                return (
                  <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span><b>{money(o)}</b> of {money(t.amount)} · {accName(t.account_id)}<span className={overdue ? 'block text-[11.5px] text-red-600' : 'block text-[11.5px] text-ink-faint'}>{t.reference ?? 'Drawdown'}{t.due_date ? ` · due ${fmtDate(t.due_date)}` : ''}{overdue ? ' · overdue' : ''}</span></span>
                    <Button size="sm" variant="outline" onClick={() => setSettle({ tx: t, amount: String(o), note: '', max: o })}>Request settlement</Button>
                  </li>
                );
              })}</ul>
            );
          })()}
        </Card>
      </div>

      <Card title="Transaction history">
        {transactions.length === 0 ? <p className="text-sm text-ink-faint">No transactions yet.</p> : (
          <TableWrap>
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-surface-muted text-left text-[11.5px] uppercase tracking-wider text-ink-faint"><tr><th className="px-4 py-3 font-normal">Date</th><th className="px-3 py-3 font-normal">Account</th><th className="px-3 py-3 font-normal">Type</th><th className="px-3 py-3 text-right font-normal">Amount</th><th className="px-3 py-3 font-normal">Status</th><th className="px-4 py-3 font-normal">Decided</th></tr></thead>
              <tbody>{transactions.map((t) => (
                <tr key={t.id} className="border-t border-[#f0f2f5]">
                  <td className="px-4 py-2.5">{fmtDate(t.created_at)}</td><td className="px-3 py-2.5">{accName(t.account_id)}<span className="block text-[11.5px] text-ink-faint">{t.reference ?? ''}</span></td>
                  <td className="px-3 py-2.5">{t.kind === 'drawdown' ? 'Drawdown' : 'Settlement'}</td><td className="px-3 py-2.5 text-right">{money(t.amount)}</td>
                  <td className="px-3 py-2.5"><Badge tone={t.status === 'approved' ? 'green' : t.status === 'rejected' ? 'red' : 'gold'}>{t.status}</Badge></td>
                  <td className="px-4 py-2.5 text-[12px] text-ink-faint">{t.decided_at ? `${t.decided_by_name} · ${fmtDateTime(t.decided_at)}` : '—'}</td>
                </tr>
              ))}</tbody>
            </table>
          </TableWrap>
        )}
      </Card>

      {/* modals */}
      <Modal open={!!acct} onClose={() => setAcct(null)} title={acct?.id ? 'Edit RC account' : 'New RC account'} footer={<><Button variant="ghost" onClick={() => setAcct(null)}>Cancel</Button><Button variant="gold" disabled={busy === 'acct'} onClick={() => {
        if (!acct) return; const lim = Number(acct.limit);
        if (acct.name.trim().length < 2) { toast('Enter an account name', 'error'); return; }
        if (!(lim >= 0) || acct.limit === '') { toast('Enter the sanctioned limit', 'error'); return; }
        if (acct.last4 && !/^\d{4}$/.test(acct.last4)) { toast('Enter only the last 4 digits of the account number', 'error'); return; }
        if (side === 'dealer' && !acct.partner_id) { toast('Choose the finance partner', 'error'); return; }
        void run('acct', () => rcSaveAccount({ id: acct.id, partner_id: acct.partner_id, name: acct.name, last4: acct.last4, limit: lim, from: acct.from || null, to: acct.to || null, status: acct.status, notes: acct.id ? null : acct.notes }), 'RC account saved').then((ok) => ok && setAcct(null));
      }}>Save</Button></>}>
        {acct && <div className="grid gap-4 sm:grid-cols-2">
          {side === 'dealer' && !acct.id && <Field label="Finance partner" className="sm:col-span-2"><Select value={acct.partner_id} onChange={(e) => setAcct({ ...acct, partner_id: e.target.value })}>{partners?.map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}</Select></Field>}
          <Field label="Account name" required><Input value={acct.name} onChange={(e) => setAcct({ ...acct, name: e.target.value })} placeholder="e.g. Trade advance — tractors" /></Field>
          <Field label="Account no. (last 4 digits)"><Input inputMode="numeric" maxLength={4} value={acct.last4} onChange={(e) => setAcct({ ...acct, last4: e.target.value.replace(/\D/g, '') })} /></Field>
          <Field label="Sanctioned limit (₹)" required><Input inputMode="numeric" value={acct.limit} onChange={(e) => setAcct({ ...acct, limit: e.target.value.replace(/[^\d.]/g, '') })} /></Field>
          <Field label="Status"><Select value={acct.status} onChange={(e) => setAcct({ ...acct, status: e.target.value })}><option value="active">Active</option><option value="suspended">Suspended</option><option value="closed">Closed</option></Select></Field>
          <Field label="Valid from"><Input type="date" value={acct.from} onChange={(e) => setAcct({ ...acct, from: e.target.value })} /></Field>
          <Field label="Valid till"><Input type="date" value={acct.to} onChange={(e) => setAcct({ ...acct, to: e.target.value })} /></Field>
          {!acct.id && <Field label="Notes" className="sm:col-span-2"><Textarea rows={2} value={acct.notes} onChange={(e) => setAcct({ ...acct, notes: e.target.value })} /></Field>}
          <p className="text-[12px] text-ink-faint sm:col-span-2">Store only the last 4 digits of any account number. Limit changes are recorded in the audit history.</p>
        </div>}
      </Modal>

      <Modal open={!!draw} onClose={() => setDraw(null)} title="Request drawdown" subtitle={draw ? `${draw.account.account_name} · available ${money(draw.account.available - draw.account.pending_drawdowns)}` : ''} footer={<><Button variant="ghost" onClick={() => setDraw(null)}>Cancel</Button><Button variant="gold" disabled={busy === 'draw'} onClick={() => {
        if (!draw) return; const amt = Number(draw.amount);
        if (!(amt > 0)) { toast('Enter a positive amount', 'error'); return; }
        if (amt > draw.account.available - draw.account.pending_drawdowns) { toast('Amount is more than the available limit', 'error'); return; }
        void run('draw', () => rcRequestDrawdown(draw.account.account_id, amt, draw.reference, draw.due || null, draw.note), 'Drawdown sent to the lender for approval').then((ok) => ok && setDraw(null));
      }}>Send for approval</Button></>}>
        {draw && <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount (₹)" required><Input inputMode="numeric" value={draw.amount} onChange={(e) => setDraw({ ...draw, amount: e.target.value.replace(/[^\d.]/g, '') })} /></Field>
          <Field label="Due date"><Input type="date" value={draw.due} onChange={(e) => setDraw({ ...draw, due: e.target.value })} /></Field>
          <Field label="Reference" className="sm:col-span-2"><Input value={draw.reference} onChange={(e) => setDraw({ ...draw, reference: e.target.value })} placeholder="e.g. vehicle / invoice reference" /></Field>
          <Field label="Note" className="sm:col-span-2"><Textarea rows={2} value={draw.note} onChange={(e) => setDraw({ ...draw, note: e.target.value })} /></Field>
        </div>}
      </Modal>

      <Modal open={!!settle} onClose={() => setSettle(null)} title="Request settlement" subtitle={settle ? `Outstanding ${money(settle.max)}` : ''} footer={<><Button variant="ghost" onClick={() => setSettle(null)}>Cancel</Button><Button variant="gold" disabled={busy === 'settle'} onClick={() => {
        if (!settle) return; const amt = Number(settle.amount);
        if (!(amt > 0) || amt > settle.max) { toast('Amount must be positive and not more than the outstanding amount', 'error'); return; }
        void run('settle', () => rcRequestSettlement(settle.tx.id, amt, settle.note), 'Settlement request sent for approval').then((ok) => ok && setSettle(null));
      }}>Send for approval</Button></>}>
        {settle && <div className="grid gap-4">
          <Field label="Amount (₹)" required><Input inputMode="numeric" value={settle.amount} onChange={(e) => setSettle({ ...settle, amount: e.target.value.replace(/[^\d.]/g, '') })} /></Field>
          <Field label="Note / payment reference"><Textarea rows={2} value={settle.note} onChange={(e) => setSettle({ ...settle, note: e.target.value })} /></Field>
          <p className="text-[12px] text-ink-faint">The other side approves it. The person who raises a request cannot approve it.</p>
        </div>}
      </Modal>

      <Modal open={!!decide} onClose={() => setDecide(null)} title={decide ? `${decide.approve ? 'Approve' : 'Reject'} ${decide.label}` : ''} footer={<><Button variant="ghost" onClick={() => setDecide(null)}>Cancel</Button><Button variant={decide?.approve ? 'gold' : 'danger'} disabled={busy === 'decide'} icon={busy === 'decide' ? <Loader2 size={14} className="animate-spin" /> : decide?.approve ? <CheckCircle2 size={14} /> : <XCircle size={14} />} onClick={() => {
        if (!decide) return;
        const fn = decide.kind === 'drawdown' ? () => rcDecideDrawdown(decide.id, decide.approve, decide.note) : () => rcDecideSettlement(decide.id, decide.approve, decide.note);
        void run('decide', fn, decide.approve ? 'Approved' : 'Rejected').then((ok) => ok && setDecide(null));
      }}>{decide?.approve ? 'Approve' : 'Reject'}</Button></>}>
        {decide && <Field label="Note (optional)"><Textarea rows={3} value={decide.note} onChange={(e) => setDecide({ ...decide, note: e.target.value })} /></Field>}
      </Modal>
    </div>
  );
}
