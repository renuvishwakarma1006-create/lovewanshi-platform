import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, Download, IndianRupee, Landmark, UserPlus } from 'lucide-react';
import { Badge, Button, Card, Field, Input, Select, StatCard } from '@/components/ui';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { EmptyBlock, ErrorBlock, LoadingBlock } from '@/components/service/ServiceUi';
import { EnquiryStatusPill } from '@/components/finance/EnquiryAdmin';
import { RcModule } from '@/components/finance/RcModule';
import { Audit } from '@/pages/owner/FinancePartnersAdmin';
import { useStore } from '@/store/AppStore';
import { supabase } from '@/lib/supabase';
import { fmtDate } from '@/lib/date';
import { downloadCsv } from '@/lib/analytics';
import {
  ENQUIRY_STATUSES, errMessage, fetchEnquiryBoard, fetchMyMembership, fetchRc, money, requestMember, setMember, useAsync, type MemberRow,
} from '@/services/financePartners';

function useMembership() { return useAsync(fetchMyMembership, []); }
function NoAccess() {
  return <EmptyBlock title="Partner access is not active" text="Your account is not linked to an active finance partner. Please contact LOVEWANSHI to enable access." />;
}

export function PortalOverview() {
  const me = useMembership();
  const board = useAsync(fetchEnquiryBoard, []);
  const rc = useAsync(fetchRc, []);
  if (me.loading || board.loading) return <LoadingBlock />;
  if (!me.data || !me.data.active) return <NoAccess />;
  if (board.error) return <ErrorBlock message={board.error} onRetry={board.reload} />;
  const org = board.data?.partners.find((p) => p.id === me.data!.partner_id)?.display_name ?? 'Your organisation';
  const enquiries = board.data?.enquiries ?? [];
  const open = enquiries.filter((e) => !['approved', 'rejected', 'disbursed', 'closed'].includes(e.status));
  const acc = rc.data?.accounts ?? [];
  return (
    <>
      <PageHeader title={`${org} — partner portal`} sub="Enquiries assigned to you by LOVEWANSHI, your RC limits and approvals" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Assigned enquiries" value={enquiries.length} icon={<ClipboardList size={18} />} />
        <StatCard label="Open" value={open.length} />
        <StatCard label="Sanctioned RC limits" value={money(acc.reduce((a, x) => a + x.sanctioned_limit, 0)) ?? '₹0'} icon={<Landmark size={18} />} />
        <StatCard label="Available RC limits" value={money(acc.reduce((a, x) => a + x.available, 0)) ?? '₹0'} icon={<IndianRupee size={18} />} />
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card title="Latest enquiries" action={<Link to="/app/bank/enquiries" className="text-sm text-navy-700 hover:underline">All</Link>}>
          {enquiries.length === 0 ? <p className="text-sm text-ink-faint">No enquiries assigned yet.</p> : (
            <ul className="divide-y divide-[#f0f2f5] text-sm">{enquiries.slice(0, 6).map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><Link to={`/app/bank/enquiries/${e.id}`} className="text-navy-700 hover:underline">{e.ref} · {e.name}</Link><EnquiryStatusPill status={e.status} /></li>
            ))}</ul>
          )}
        </Card>
        <Card title="Your role">
          <p className="text-sm">{me.data.member_role === 'partner_admin' ? 'Partner admin — you approve RC drawdowns and settlements and manage your team.' : 'Partner staff — you work on assigned enquiries. RC approvals are made by your admin.'}</p>
          <p className="mt-2 text-[12.5px] text-ink-faint">You can see only enquiries assigned to your organisation and your own RC accounts.</p>
        </Card>
      </div>
    </>
  );
}

export function PortalRc() {
  const me = useMembership();
  if (me.loading) return <LoadingBlock />;
  if (!me.data || !me.data.active) return <NoAccess />;
  return (<><PageHeader title="RC limits" sub="Sanctioned, utilised and available limits, receivables and settlement approvals" /><RcModule side="partner" isAdmin={me.data.member_role === 'partner_admin'} /></>);
}

export function PortalTeam() {
  const { toast } = useStore();
  const me = useMembership();
  const team = useAsync(async () => {
    const [m, r] = await Promise.all([
      supabase.from('finance_partner_members').select('*, profile:profiles(full_name, email)').order('created_at'),
      supabase.from('finance_partner_member_requests').select('*').order('created_at', { ascending: false }),
    ]);
    if (m.error) throw m.error;
    return { members: m.data as MemberRow[], requests: (r.data ?? []) as { id: string; name: string; email: string; member_role: string; status: string; created_at: string }[] };
  }, []);
  const [req, setReq] = useState({ name: '', email: '', role: 'partner_staff' });
  if (me.loading || team.loading) return <LoadingBlock />;
  if (!me.data || !me.data.active) return <NoAccess />;
  if (team.error || !team.data) return <ErrorBlock message={team.error} onRetry={team.reload} />;
  const admin = me.data.member_role === 'partner_admin';
  const act = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); toast(ok); await team.reload(); } catch (x) { toast(errMessage(x), 'error'); } };
  return (
    <>
      <PageHeader title="Team" sub="Staff of your organisation who can use this portal" />
      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <Card title="Members">
          <ul className="divide-y divide-[#f0f2f5] text-sm">{team.data.members.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <span>{m.profile?.full_name ?? '—'}<span className="block text-[11.5px] text-ink-faint">{m.profile?.email} · {m.member_role === 'partner_admin' ? 'Admin' : 'Staff'}</span></span>
              <span className="flex items-center gap-2">{!m.active && <Badge tone="gray">No access</Badge>}
                {admin && m.id !== me.data!.id && <>
                  <Button size="sm" variant="ghost" onClick={() => void act(() => setMember(m.id, m.member_role === 'partner_admin' ? 'partner_staff' : 'partner_admin', m.active), 'Role changed')}>{m.member_role === 'partner_admin' ? 'Make staff' : 'Make admin'}</Button>
                  <Button size="sm" variant="ghost" onClick={() => void act(() => setMember(m.id, m.member_role, !m.active), m.active ? 'Access removed' : 'Access restored')}>{m.active ? 'Remove access' : 'Restore'}</Button>
                </>}
              </span>
            </li>
          ))}</ul>
        </Card>
        {admin ? (
          <Card title="Request access for a colleague" subtitle="They must first sign up on the website. LOVEWANSHI verifies and grants access.">
            <div className="grid gap-3">
              <Field label="Name"><Input value={req.name} onChange={(e) => setReq({ ...req, name: e.target.value })} /></Field>
              <Field label="Email used to sign up"><Input type="email" value={req.email} onChange={(e) => setReq({ ...req, email: e.target.value })} /></Field>
              <Field label="Role"><Select value={req.role} onChange={(e) => setReq({ ...req, role: e.target.value })}><option value="partner_staff">Staff</option><option value="partner_admin">Admin</option></Select></Field>
              <Button icon={<UserPlus size={14} />} disabled={req.name.trim().length < 2 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(req.email)} onClick={() => void act(() => requestMember(req.name, req.email, req.role), 'Request sent to LOVEWANSHI').then(() => setReq({ name: '', email: '', role: 'partner_staff' }))}>Send request</Button>
            </div>
            {team.data.requests.length > 0 && <ul className="mt-4 space-y-1 text-[12.5px]">{team.data.requests.map((r) => <li key={r.id}>{r.name} ({r.email}) — <Badge tone={r.status === 'approved' ? 'green' : r.status === 'rejected' ? 'red' : 'gold'}>{r.status}</Badge></li>)}</ul>}
          </Card>
        ) : <Card title="Team changes"><p className="text-sm text-ink-soft">Ask your organisation’s admin to request access for a colleague.</p></Card>}
      </div>
    </>
  );
}

export function PortalReports() {
  const board = useAsync(fetchEnquiryBoard, []);
  const rc = useAsync(fetchRc, []);
  const counts = useMemo(() => ENQUIRY_STATUSES.map((s) => ({ s, n: (board.data?.enquiries ?? []).filter((e) => e.status === s.id).length })), [board.data]);
  if (board.loading || rc.loading) return <LoadingBlock />;
  if (board.error) return <ErrorBlock message={board.error} onRetry={board.reload} />;
  const enquiries = board.data?.enquiries ?? [];
  return (
    <>
      <PageHeader title="Reports" sub="Your assigned enquiries and RC position"
        actions={<Button variant="outline" icon={<Download size={15} />} onClick={() => downloadCsv('assigned-enquiries.csv', [['Enquiry', 'Date', 'Customer', 'City', 'Vehicle', 'Finance amount', 'Status'], ...enquiries.map((e) => [e.ref, fmtDate(e.created_at), e.name, e.city, e.vehicle_description, String(e.loan_amount), e.status])])}>Export enquiries (CSV)</Button>} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Enquiries by status"><ul className="space-y-1.5 text-sm">{counts.filter((c) => c.n).map(({ s, n }) => <li key={s.id} className="flex justify-between"><span>{s.label}</span><b>{n}</b></li>)}{!enquiries.length && <li className="text-ink-faint">No enquiries yet.</li>}</ul></Card>
        <Card title="RC accounts">{(rc.data?.accounts ?? []).length ? <ul className="space-y-2 text-sm">{rc.data!.accounts.map((a) => <li key={a.account_id} className="flex justify-between gap-2"><span>{a.account_name}</span><span>{money(a.utilized)} / {money(a.sanctioned_limit)}</span></li>)}</ul> : <p className="text-sm text-ink-faint">No RC accounts.</p>}</Card>
      </div>
    </>
  );
}

export function PortalAudit() {
  const me = useMembership();
  if (me.loading) return <LoadingBlock />;
  if (!me.data || !me.data.active) return <NoAccess />;
  return (<><PageHeader title="Audit history" sub="Every change to your RC accounts, drawdowns and settlements" /><Audit partners={[]} /></>);
}
