import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Download, ExternalLink, FileText, Loader2, Phone, Plus, Upload, X } from 'lucide-react';
import { Badge, Button, Card, Field, Input, Modal, SearchBox, Select, Textarea, Toggle } from '@/components/ui';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { TableWrap } from '@/components/dashboard/modules/common';
import { CustomerDetails, WrittenDetails } from '@/components/dashboard/modules/CustomerDetails';
import { RequestActions } from '@/components/customer/RequestActions';
import { EmptyBlock, ErrorBlock, LoadingBlock } from '@/components/service/ServiceUi';
import { useStore } from '@/store/AppStore';
import { fmtDate, fmtDateTime, relTime } from '@/lib/date';
import { cn, fmtPhone } from '@/lib/format';
import {
  EMPLOYMENT_TYPES, ENQUIRY_STATUSES, OPEN_ENQUIRY, PARTNER_STATUSES, addEnquiryNote, assignEnquiry, catLabel, documentUrl, enquiryStatusLabel, enquiryTone, errMessage,
  fetchEnquiry, fetchEnquiryBoard, money, requestDocument, reviewDocument, setEnquiryEmployee, setEnquiryStatus, setLenderReference, uploadDocument, useAsync, withdrawAssignment,
  type EnquiryDoc, type EnquiryStatus,
} from '@/services/financePartners';

export type FinRole = 'owner' | 'manager' | 'employee' | 'bank';
export const EnquiryStatusPill = ({ status }: { status: string }) => <Badge tone={enquiryTone(status)} dot>{enquiryStatusLabel(status)}</Badge>;

// ---------------------------------------------------------------- board
export function EnquiryBoard({ role, detailBase, title = 'Finance enquiries', bare }: { role: FinRole; detailBase: string; title?: string; bare?: boolean }) {
  const { data, error, loading, reload } = useAsync(fetchEnquiryBoard, [], 'finance-board');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'open' | 'all' | EnquiryStatus>('open');
  const [partner, setPartner] = useState('');
  const list = useMemo(() => {
    if (!data) return [];
    const term = q.trim().toLowerCase();
    return data.enquiries.filter((e) => (status === 'all' || (status === 'open' ? OPEN_ENQUIRY.includes(e.status) : e.status === status))
      && (!partner || data.assignments.some((a) => a.enquiry_id === e.id && a.partner_id === partner && a.active))
      && (!term || [e.ref, e.name, e.phone, e.city, e.vehicle_description].join(' ').toLowerCase().includes(term)));
  }, [data, q, status, partner]);
  const pName = (id: string) => data?.partners.find((p) => p.id === id)?.display_name ?? '';
  const sub = role === 'bank' ? 'Enquiries assigned to your organisation' : role === 'employee' ? 'Enquiries from your customers' : role === 'manager' ? 'Your team’s enquiries and unassigned ones' : 'Every finance enquiry';
  return (
    <>
      {!bare && <PageHeader title={title} sub={sub} />}
      <div className="mb-3 flex gap-1.5 max-sm:-mx-4 max-sm:overflow-x-auto max-sm:px-4 max-sm:pb-1 max-sm:[&>*]:min-h-10 max-sm:[&>*]:shrink-0 max-sm:[scrollbar-width:none] sm:flex-wrap">
        {(['open', 'all'] as const).map((s) => <button key={s} type="button" onClick={() => setStatus(s)} className={cn('rounded-md px-3 py-1.5 text-sm', status === s ? 'bg-navy-900 text-white' : 'bg-white shadow-card')}>{s === 'open' ? 'Open' : 'All'}</button>)}
        {ENQUIRY_STATUSES.map((s) => <button key={s.id} type="button" onClick={() => setStatus(s.id)} className={cn('rounded-md px-3 py-1.5 text-sm', status === s.id ? 'bg-navy-900 text-white' : 'bg-white shadow-card')}>{s.label}</button>)}
      </div>
      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_240px]">
        <SearchBox value={q} onChange={setQ} placeholder="Search enquiry number, name, phone, vehicle…" />
        {role !== 'bank' ? <Select aria-label="Partner" className="h-11" value={partner} onChange={(e) => setPartner(e.target.value)}><option value="">All partners</option>{data?.partners.map((p) => <option key={p.id} value={p.id}>{p.display_name}</option>)}</Select> : <span />}
      </div>
      {loading && <LoadingBlock />}
      {error && <ErrorBlock message={error} onRetry={reload} />}
      {data && (list.length === 0 ? <EmptyBlock figure={data.enquiries.length ? 'loupe' : 'drawer'} title="No enquiries here" text={data.enquiries.length ? 'Try another filter.' : role === 'bank' ? 'Enquiries assigned to you will appear here.' : 'Website finance enquiries will appear here.'} /> : (
        <TableWrap>
          <table className="table-x min-w-[880px]">
            <thead className="bg-surface-muted text-left text-xs text-ink-faint">
              <tr><th className="px-4 py-3 font-normal">Enquiry</th><th className="px-3 py-3 font-normal">Customer</th><th className="px-3 py-3 font-normal">Vehicle</th><th className="px-3 py-3 text-right font-normal">Finance</th>{role !== 'bank' && <th className="px-3 py-3 font-normal">Assigned to</th>}<th className="px-4 py-3 font-normal">Status</th></tr>
            </thead>
            <tbody>{list.map((e) => {
              const asg = data.assignments.filter((a) => a.enquiry_id === e.id && a.active);
              return (
                <tr key={e.id} className="border-t border-line/60 hover:bg-gold-50/40">
                  <td className="px-4 py-3"><Link to={`${detailBase}/${e.id}`} className="font-medium text-navy-700 hover:underline" data-no-translate>{e.ref}</Link><p className="text-xs text-ink-faint">{relTime(e.created_at)}</p></td>
                  <td className="px-3 py-3">{e.name}<p className="text-xs text-ink-faint">{e.city}, {e.state}</p></td>
                  <td className="px-3 py-3">{e.vehicle_description}<p className="text-xs text-ink-faint">{catLabel(e.vehicle_category)} · {e.vehicle_condition}</p></td>
                  <td className="px-3 py-3 text-right">{money(e.loan_amount)}<p className="text-xs text-ink-faint">of {money(e.vehicle_price)}</p></td>
                  {role !== 'bank' && <td className="px-3 py-3">{asg.length ? asg.map((a) => pName(a.partner_id)).join(', ') : <Badge tone="amber">Not assigned</Badge>}</td>}
                  <td className="px-4 py-3"><EnquiryStatusPill status={e.status} /></td>
                </tr>
              );
            })}</tbody>
          </table>
        </TableWrap>
      ))}
    </>
  );
}

// ---------------------------------------------------------------- detail
export function EnquiryDetail({ role, backTo }: { role: FinRole; backTo: string }) {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const { toast, state } = useStore();
  const d = useAsync(() => fetchEnquiry(id), [id]);
  const board = useAsync(fetchEnquiryBoard, [], 'finance-board');
  const [busy, setBusy] = useState('');
  const [statusModal, setStatusModal] = useState<{ status: EnquiryStatus; note: string } | null>(null);
  const [assign, setAssign] = useState({ partner: '', note: '' });
  const [note, setNote] = useState({ text: '', visible: false });
  const [docReq, setDocReq] = useState({ label: '', note: '' });
  const actor = state.session?.name ?? 'Staff';

  if (d.loading && !d.data) return <LoadingBlock />;
  if (d.error) return <ErrorBlock message={d.error} onRetry={d.reload} />;
  if (!d.data) return null;
  const { enquiry: e, preferences, assignments, history, documents } = d.data;
  const partners = board.data?.partners ?? [];
  const pName = (pid: string | null) => partners.find((p) => p.id === pid)?.display_name ?? (role === 'bank' ? 'Your organisation' : '');
  const staff = role !== 'bank';
  const allowed: EnquiryStatus[] = staff ? ENQUIRY_STATUSES.map((s) => s.id) : PARTNER_STATUSES;
  const active = assignments.filter((a) => a.active);
  const run = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try { await fn(); toast(ok); await d.reload(); return true; } catch (x) { toast(errMessage(x), 'error'); return false; } finally { setBusy(''); }
  };

  return (
    <>
      <button type="button" onClick={() => nav(backTo)} className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink"><ArrowLeft size={14} />All enquiries</button>
      <PageHeader title={<span className="flex flex-wrap items-center gap-3"><span data-no-translate>{e.ref}</span><EnquiryStatusPill status={e.status} /></span>}
        sub={`${e.name} · ${e.vehicle_description} · received ${fmtDateTime(e.created_at)}`} actions={<a href={`tel:${e.phone}`} className="btn btn-md btn-outline"><Phone size={15} />Call</a>} />
      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-5">
          <Card title="Status">
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Change status" className="min-w-[240px] flex-1">
                <Select value="" onChange={(ev) => ev.target.value && setStatusModal({ status: ev.target.value as EnquiryStatus, note: '' })}>
                  <option value="">Choose new status…</option>
                  {allowed.filter((s) => s !== e.status).map((s) => <option key={s} value={s}>{enquiryStatusLabel(s)}</option>)}
                </Select>
              </Field>
              {staff && (
                <Field label="Responsible employee" className="min-w-[220px] flex-1">
                  <Select value={e.employee_id ?? ''} disabled={role === 'employee' || busy === 'emp'} onChange={(ev) => void run('emp', () => setEnquiryEmployee(e.id, ev.target.value || null), 'Employee assigned')}>
                    <option value="">Unassigned</option>{board.data?.employees.filter((x) => x.status === 'active').map((x) => <option key={x.id} value={x.id}>{x.name} ({x.code})</option>)}
                  </Select>
                </Field>
              )}
            </div>
            <p className="mt-3 text-xs text-ink-faint">{staff ? 'Approved, rejected and disbursed need an assigned finance partner; approval and rejection need the lender’s decision details. Nothing is ever approved automatically.' : 'You can record documents pending, lender review, approval, rejection and disbursal for enquiries assigned to you.'}</p>
          </Card>

          {staff && (
            <Card title="Finance partners" subtitle="Assigning shares this enquiry with the partner’s portal and notifies them">
              {preferences.length > 0 && partners.length > 0 && <p className="mb-3 text-sm"><span className="text-ink-faint">Customer prefers: </span>{preferences.map(pName).join(', ')}</p>}
              {e.recommend_partners && <p className="mb-3 text-sm text-ink-soft">The customer asked LOVEWANSHI to recommend suitable partners.</p>}
              <ul className="mb-4 space-y-2">
                {assignments.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-muted px-3 py-2 text-sm">
                    <span><b className="font-medium">{pName(a.partner_id)}</b>{a.lender_reference && <span className="ml-2 text-ink-faint">Lender ref: {a.lender_reference}</span>}<span className="block text-xs text-ink-faint">{a.active ? `Assigned ${fmtDate(a.assigned_at)} by ${a.assigned_by ?? '—'}` : `Withdrawn ${a.withdrawn_at ? fmtDate(a.withdrawn_at) : ''}`}</span></span>
                    {a.active ? <Button size="sm" variant="ghost" onClick={() => void run('w' + a.id, () => withdrawAssignment(e.id, a.partner_id), 'Assignment withdrawn')}>Withdraw</Button> : <Badge tone="gray">Withdrawn</Badge>}
                  </li>
                ))}
              </ul>
              <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <Select aria-label="Partner to assign" value={assign.partner} onChange={(ev) => setAssign({ ...assign, partner: ev.target.value })}><option value="">Choose partner…</option>{partners.filter((p) => !active.some((a) => a.partner_id === p.id)).map((p) => <option key={p.id} value={p.id}>{p.display_name}{preferences.includes(p.id) ? ' (preferred)' : ''}</option>)}</Select>
                <Input aria-label="Note for the partner" placeholder="Note for the partner (optional)" value={assign.note} onChange={(ev) => setAssign({ ...assign, note: ev.target.value })} />
                <Button variant="gold" disabled={!assign.partner || busy === 'assign'} onClick={() => void run('assign', () => assignEnquiry(e.id, assign.partner, assign.note), 'Enquiry assigned to partner').then((ok) => ok && setAssign({ partner: '', note: '' }))}>Assign</Button>
              </div>
            </Card>
          )}
          {!staff && active.map((a) => (
            <Card key={a.id} title="Your reference">
              <div className="flex gap-2"><Input defaultValue={a.lender_reference ?? ''} id={`ref-${a.id}`} placeholder="Your application / loan reference" /><Button onClick={() => { const v = (document.getElementById(`ref-${a.id}`) as HTMLInputElement).value.trim(); void run('ref', () => setLenderReference(a.id, v), 'Reference saved'); }}>Save</Button></div>
              {a.note && <p className="mt-2 text-sm text-ink-soft">Note from LOVEWANSHI: {a.note}</p>}
            </Card>
          ))}

          <DocumentsCard docs={documents} canRequest canReview canUpload={staff} enquiryId={e.id} actor={actor} reload={d.reload} docReq={docReq} setDocReq={setDocReq} />

          <Card title="History & notes">
            <div className="mb-4 space-y-2">
              <Textarea rows={2} placeholder="Add a note…" value={note.text} onChange={(ev) => setNote({ ...note, text: ev.target.value })} />
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-sm"><Toggle checked={note.visible} onChange={(v) => setNote({ ...note, visible: v })} label="Visible to customer" />Customer can see</label>
                <Button size="sm" disabled={note.text.trim().length < 2 || busy === 'note'} onClick={() => void run('note', () => addEnquiryNote(e.id, note.text.trim(), note.visible), 'Note added').then((ok) => ok && setNote({ text: '', visible: false }))}>Add note</Button>
              </div>
            </div>
            <ol className="space-y-3 border-l border-line pl-5">
              {history.slice().reverse().map((h) => (
                <li key={h.id} className="relative text-sm">
                  <span className={cn('absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-white', h.to_status ? 'bg-gold-500' : 'bg-navy-400')} aria-hidden />
                  <p>{h.to_status && h.from_status !== h.to_status ? <b className="font-medium">{h.from_status ? `${enquiryStatusLabel(h.from_status)} → ` : ''}{enquiryStatusLabel(h.to_status)}</b> : null}{h.to_status && h.note ? ' — ' : ''}{h.note}</p>
                  <p className="text-xs text-ink-faint">{fmtDateTime(h.created_at)} · {h.actor ?? '—'}{h.actor_role === 'bank' ? ' (lender)' : ''}{!h.visible_to_customer ? ' · internal' : ''}</p>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="space-y-5">
          <Card title="Customer & vehicle">
            <dl className="space-y-2 text-sm">
              {([['Name', e.name], ['Mobile', fmtPhone(e.phone)], ['Email', e.email ?? '—'], ['City', `${e.city}, ${e.state}`], ['Employment', EMPLOYMENT_TYPES.find((x) => x.id === e.employment_type)?.label ?? e.employment_type],
                ['Vehicle', e.vehicle_description], ['Category', `${catLabel(e.vehicle_category)} · ${e.vehicle_condition}`], ['Vehicle price', money(e.vehicle_price) ?? ''],
                ['Finance needed', `${money(e.loan_amount)} (${Math.round((e.loan_amount / e.vehicle_price) * 100)}%)`]] as const).map(([l, v]) => <div key={l} className="flex justify-between gap-4"><dt className="text-ink-faint">{l}</dt><dd className="text-right">{v}</dd></div>)}
            </dl>
            {e.requirements && <p className="mt-3 rounded-xl bg-surface-muted p-3 text-sm"><span className="text-ink-faint">Requirements: </span>{e.requirements}</p>}
            {e.vehicle_id && <Link to={`/vehicle/${e.vehicle_id}`} target="_blank" className="mt-3 inline-flex items-center gap-1.5 text-sm text-navy-700 hover:underline"><ExternalLink size={13} />Vehicle listing</Link>}
            {role !== 'bank' && <CustomerDetails customerId={e.customer_id} className="mt-4" />}
            {role !== 'bank' && <WrittenDetails enquiryId={e.id} customerId={e.customer_id} className="mt-3" />}
          </Card>
          <Card title="Consent">
            <p className="text-sm text-ink-soft">“{e.consent_text}”</p>
            <p className="mt-1 text-xs text-ink-faint">Given {fmtDateTime(e.consent_at)}</p>
          </Card>
        </div>
      </div>

      <Modal open={!!statusModal} onClose={() => setStatusModal(null)} title={statusModal ? `Change status to “${enquiryStatusLabel(statusModal.status)}”` : ''} footer={<>
        <Button variant="ghost" onClick={() => setStatusModal(null)}>Cancel</Button>
        <Button variant="gold" disabled={busy === 'status'} onClick={() => statusModal && void run('status', () => setEnquiryStatus(e.id, statusModal.status, statusModal.note.trim()), `Status: ${enquiryStatusLabel(statusModal.status)}`).then((ok) => ok && setStatusModal(null))}>Save status</Button>
      </>}>
        {statusModal && <Field label={['approved', 'rejected'].includes(statusModal.status) ? 'Lender’s decision details (required)' : 'Note (optional)'}><Textarea rows={3} value={statusModal.note} onChange={(ev) => setStatusModal({ ...statusModal, note: ev.target.value })} placeholder={statusModal.status === 'approved' ? 'e.g. Sanctioned ₹6,00,000 for 60 months — sanction letter dated …' : ''} /></Field>}
        <p className="mt-2 text-xs text-ink-faint">The customer is notified and the change is recorded in the history.</p>
      </Modal>
    </>
  );
}

function DocumentsCard({ docs, canRequest, canReview, canUpload, enquiryId, actor, reload, docReq, setDocReq }: {
  docs: EnquiryDoc[]; canRequest: boolean; canReview: boolean; canUpload: boolean; enquiryId: string; actor: string; reload: () => Promise<void>;
  docReq: { label: string; note: string }; setDocReq: (v: { label: string; note: string }) => void;
}) {
  const { toast } = useStore();
  const [busy, setBusy] = useState('');
  const open = async (path: string) => { try { window.open(await documentUrl(path), '_blank', 'noopener'); } catch (x) { toast(errMessage(x), 'error'); } };
  const act = async (key: string, fn: () => Promise<unknown>, ok: string) => { setBusy(key); try { await fn(); toast(ok); await reload(); return true; } catch (x) { toast(errMessage(x), 'error'); return false; } finally { setBusy(''); } };
  return (
    <Card title={<span className="flex items-center gap-2"><FileText size={16} className="text-gold-600" />Documents</span>} subtitle="Stored privately. Visible only to LOVEWANSHI staff on this case, the assigned lender and the customer.">
      {docs.length === 0 ? <p className="text-sm text-ink-soft">No documents requested yet.</p> : (
        <ul className="divide-y divide-line/60">
          {docs.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <span><b className="font-medium">{x.label}</b>{x.note && <span className="block text-xs text-ink-faint">{x.note}</span>}<span className="block text-xs text-ink-faint">Requested by {x.requested_by ?? '—'}{x.uploaded_at ? ` · uploaded ${fmtDate(x.uploaded_at)}` : ''}</span></span>
              <span className="flex flex-wrap items-center gap-2">
                <Badge tone={x.status === 'accepted' ? 'green' : x.status === 'rejected' ? 'red' : x.status === 'uploaded' ? 'gold' : 'gray'}>{x.status}</Badge>
                {x.storage_path && <Button size="sm" variant="outline" icon={<Download size={13} />} onClick={() => open(x.storage_path!)}>View</Button>}
                {canReview && x.status === 'uploaded' && <>
                  <Button size="sm" variant="gold" onClick={() => void act('a' + x.id, () => reviewDocument(x.id, 'accepted'), 'Document accepted')}>Accept</Button>
                  <Button size="sm" variant="ghost" icon={<X size={13} />} onClick={() => { const n = prompt('Why is it rejected? (shown to the customer)') ?? ''; void act('r' + x.id, () => reviewDocument(x.id, 'rejected', n), 'Document rejected — customer can upload again'); }}>Reject</Button>
                </>}
                {canUpload && ['requested', 'rejected'].includes(x.status) && (
                  <label className="btn btn-sm btn-outline cursor-pointer">{busy === 'u' + x.id ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}Upload on behalf<input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="hidden" onChange={(ev) => { const f = ev.target.files?.[0]; ev.target.value = ''; if (f) void act('u' + x.id, () => uploadDocument(x, f), 'Document uploaded'); }} /></label>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {canRequest && (
        <div className="mt-4 grid gap-2 rounded-2xl bg-surface-muted p-3 sm:grid-cols-[1fr_1fr_auto]">
          <Input aria-label="Document to request" placeholder="Document to request, e.g. PAN" value={docReq.label} onChange={(ev) => setDocReq({ ...docReq, label: ev.target.value })} />
          <Input aria-label="Instructions" placeholder="Instructions (optional)" value={docReq.note} onChange={(ev) => setDocReq({ ...docReq, note: ev.target.value })} />
          <Button icon={<Plus size={14} />} disabled={docReq.label.trim().length < 2 || busy === 'req'} onClick={() => void act('req', () => requestDocument(enquiryId, docReq.label.trim(), docReq.note.trim(), actor), 'Document requested — the customer uploads it from their account').then((ok) => ok && setDocReq({ label: '', note: '' }))}>Request</Button>
          <p className="text-xs text-ink-faint sm:col-span-3">Request only what the lender needs. If identity proof is required, ask for a masked Aadhaar (last 4 digits visible).</p>
        </div>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------- customer view
export function CustomerFinanceEnquiries() {
  const { toast } = useStore();
  const data = useAsync(async () => {
    const { supabase } = await import('@/lib/supabase');
    const [e, h, docs] = await Promise.all([
      supabase.from('finance_enquiries').select('*').order('created_at', { ascending: false }),
      supabase.from('finance_enquiry_status_history').select('*').order('created_at'),
      supabase.from('finance_enquiry_documents').select('*').order('created_at'),
    ]);
    if (e.error) throw e.error;
    return { enquiries: e.data ?? [], history: h.data ?? [], docs: (docs.data ?? []) as EnquiryDoc[] };
  }, []);
  const [busy, setBusy] = useState('');
  const upload = async (doc: EnquiryDoc, f: File) => { setBusy(doc.id); try { await uploadDocument(doc, f); toast('Document uploaded securely'); await data.reload(); } catch (x) { toast(errMessage(x), 'error'); } finally { setBusy(''); } };
  return (
    <>
      <PageHeader title="My finance enquiries" sub="Track each enquiry and upload documents when they are requested" actions={<Link to="/finance#apply" className="btn btn-md btn-gold">New enquiry</Link>} />
      {data.loading && <LoadingBlock />}
      {data.error && <ErrorBlock message={data.error} onRetry={data.reload} />}
      {data.data && (data.data.enquiries.length === 0 ? <EmptyBlock title="No finance enquiries yet" text="Enquiries you send after logging in appear here." action={<Link to="/finance-partners" className="btn btn-sm btn-navy">See finance partners</Link>} /> : (
        <div className="space-y-5">
          {data.data.enquiries.map((e) => {
            const docs = data.data!.docs.filter((x) => x.enquiry_id === e.id);
            const hist = data.data!.history.filter((x) => x.enquiry_id === e.id);
            return (
              <Card key={e.id} title={<span className="flex flex-wrap items-center gap-2"><span data-no-translate>{e.ref}</span><EnquiryStatusPill status={e.status} /></span>} subtitle={`${e.vehicle_description} · ${money(Number(e.loan_amount))} · ${fmtDate(e.created_at)}`}>
                {docs.length > 0 && (
                  <div className="mb-4">
                    <p className="mb-2 text-sm font-medium">Documents requested</p>
                    <ul className="space-y-2">{docs.map((x) => (
                      <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-muted px-3 py-2 text-sm">
                        <span>{x.label}{x.note && <span className="block text-xs text-ink-faint">{x.note}</span>}</span>
                        {['requested', 'rejected'].includes(x.status) ? (
                          <label className="btn btn-sm btn-gold cursor-pointer">{busy === x.id ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}{x.status === 'rejected' ? 'Upload again' : 'Upload'}<input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="hidden" onChange={(ev) => { const f = ev.target.files?.[0]; ev.target.value = ''; if (f) void upload(x, f); }} /></label>
                        ) : <Badge tone={x.status === 'accepted' ? 'green' : 'gold'}>{x.status === 'uploaded' ? 'Received' : 'Accepted'}</Badge>}
                      </li>
                    ))}</ul>
                    <p className="mt-1.5 text-xs text-ink-faint">PDF, JPG, PNG or WebP · up to 10 MB · stored privately</p>
                  </div>
                )}
                <ol className="space-y-2 border-l border-line pl-4 text-sm">
                  {hist.slice().reverse().map((h) => <li key={h.id}><b className="font-medium">{h.to_status ? enquiryStatusLabel(h.to_status) : 'Update'}</b>{h.note ? ` — ${h.note}` : ''}<span className="block text-xs text-ink-faint">{fmtDateTime(h.created_at)}</span></li>)}
                </ol>
                <p className="mt-3 text-xs text-ink-faint">The lender decides approval, interest rate and terms.</p>
                <RequestActions kind="finance" id={e.id} onChanged={() => void data.reload()} canEdit={['new', 'under-review'].includes(e.status)} canCancel={['new', 'under-review', 'contacted'].includes(e.status)}
                  values={{ vehicle_description: e.vehicle_description, vehicle_price: Math.round(Number(e.vehicle_price)), loan_amount: Math.round(Number(e.loan_amount)), employment_type: e.employment_type, city: e.city, requirements: e.requirements }} />
              </Card>
            );
          })}
        </div>
      ))}
    </>
  );
}
