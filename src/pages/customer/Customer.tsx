import { waMessage } from '@/lib/whatsapp';
import { waLink } from '@/components/site/WhatsAppButton';
import { Link } from 'react-router-dom';
import { ArrowRight, Banknote, Bell, ClipboardList, FileText, Heart, MessageSquareQuote, Plus, Wrench, Phone } from 'lucide-react';
import { useStore } from '@/store/AppStore';
import { useScope } from '@/components/dashboard/useScope';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { Avatar, Badge, Card, EmptyState, StatCard, StatusBadge, Stars } from '@/components/ui';
import { Timeline } from '@/components/dashboard/modules/common';
import { NotificationsView } from '@/components/dashboard/modules/Ops';
import { FinanceTracker } from '@/pages/site/Finance';
import { ReviewForm } from '@/components/shared/Forms';
import { VehicleCard } from '@/components/site/VehicleCard';
import { ProfilePage } from '@/pages/shared/Profile';
import { fmtDate, relTime } from '@/lib/date';
import { inr, title } from '@/lib/format';
import { RequestActions } from '@/components/customer/RequestActions';
import { MyDetails } from '@/components/customer/MyDetails';

export function CustomerOverview() {
  const { state } = useStore();
  const scope = useScope();
  const c = scope.customer;
  const emp = state.employees.find((e) => e.id === c?.employeeId);
  const latestApp = [...scope.financeApps].sort((a, b) => b.appliedAt.localeCompare(a.appliedAt))[0];
  const saved = state.vehicles.filter((v) => state.saved.includes(v.id));
  return (
    <>
      <PageHeader title={`Welcome, ${scope.session?.name.split(' ')[0]}`} sub="Track your enquiries, finance applications and service bookings" actions={<Link to="/inventory" className="btn btn-md btn-gold">Browse vehicles</Link>} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Saved vehicles" value={saved.length} icon={<Heart size={17} />} tone="red" />
        <StatCard label="My enquiries" value={scope.enquiries.length} icon={<ClipboardList size={17} />} />
        <StatCard label="Finance applications" value={scope.financeLeads.length} icon={<FileText size={17} />} tone="gold" />
        <StatCard label="Service requests" value={scope.serviceRequests.length} icon={<Wrench size={17} />} tone="violet" />
      </div>
      {latestApp && (
        <Card className="mt-5" title={`Finance application ${latestApp.id}`} subtitle={`${latestApp.vehicleName} · ${inr(latestApp.loanAmount)} requested`} action={<Link to="/app/customer/finance" className="text-xs font-semibold text-navy-700">Details →</Link>}>
          <FinanceTracker status={latestApp.status} />
          {latestApp.status === 'documents-required' && <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-900"><span><b>Action needed:</b> the bank has requested your 6-month bank statement.</span><a href={`tel:${state.settings.phone.replace(/\s/g, '')}`} className="btn btn-sm btn-navy"><Phone size={13} />Call your executive</a></div>}
        </Card>
      )}
      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2" title="Quick actions">
          <div className="grid gap-3 sm:grid-cols-2">
            {[[Banknote, 'Apply for vehicle finance', '/finance'], [Wrench, 'Book a service', '/service'], [ClipboardList, 'Enquire about a vehicle', '/inventory'], [MessageSquareQuote, 'Write a review', '/app/customer/reviews']].map(([I, l, to]) => {
              const Icon = I as typeof Banknote;
              return <Link key={l as string} to={to as string} className="flex items-center gap-3 rounded-xl border border-line/70 p-4 transition hover:border-gold-400 hover:bg-gold-50/40"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-gold-400"><Icon size={18} /></span><span className="flex-1 text-sm font-semibold">{l as string}</span><ArrowRight size={16} className="text-ink-faint" /></Link>;
            })}
          </div>
        </Card>
        <Card title="Your sales executive">
          {emp && <div className="flex items-center gap-3"><Avatar name={emp.name} hue={emp.hue} size={46} /><div><p className="font-semibold">{emp.name}</p><p className="text-xs text-ink-faint">{emp.designation} · {emp.location}</p></div></div>}
          <div className="mt-4 grid grid-cols-2 gap-2"><a href={`tel:${emp?.phone.replace(/\s/g, '')}`} className="btn btn-sm btn-navy"><Phone size={13} />Call</a><a href={waLink(state.settings.whatsapp, waMessage.account)} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline">WhatsApp</a></div>
        </Card>
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card title="Enquiry status" action={<Link to="/app/customer/enquiries" className="text-xs font-semibold text-navy-700">All →</Link>} bodyClass="p-0">
          {scope.enquiries.length === 0 ? <EmptyState title="No enquiries yet" action={<Link to="/inventory" className="btn btn-sm btn-navy">Find a vehicle</Link>} /> : (
            <ul>{scope.enquiries.slice(0, 5).map((e) => { const v = state.vehicles.find((x) => x.id === e.vehicleId); return <li key={e.id} className="flex items-center justify-between gap-3 border-b border-line/60 px-5 py-3 last:border-0"><div className="min-w-0"><p className="truncate text-sm font-medium">{v ? `${v.brand} ${v.model}` : <span className="capitalize">{e.type} enquiry</span>}</p><p className="text-xs text-ink-faint">{e.id} · {relTime(e.createdAt)}</p></div><StatusBadge status={e.status} /></li>; })}</ul>
          )}
        </Card>
        <Card title="Recent notifications" action={<Link to="/app/customer/notifications" className="text-xs font-semibold text-navy-700">All →</Link>} bodyClass="p-0">
          <ul>{scope.notifications.slice(0, 4).map((n) => <li key={n.id} className="flex gap-3 border-b border-line/60 px-5 py-3 last:border-0"><Bell size={16} className="mt-0.5 shrink-0 text-gold-600" /><div><p className="text-sm font-medium">{n.title}</p><p className="text-xs text-ink-faint">{n.body}</p></div></li>)}
            {scope.notifications.length === 0 && <li className="px-5 py-8 text-center text-sm text-ink-faint">No notifications yet.</li>}</ul>
        </Card>
      </div>
      {saved.length > 0 && <><h2 className="mb-4 mt-8 font-display text-lg font-semibold">Saved vehicles</h2><div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-3">{saved.slice(0, 3).map((v) => <VehicleCard key={v.id} v={v} />)}</div></>}
    </>
  );
}

export function CustomerSaved() {
  const { state } = useStore();
  const saved = state.vehicles.filter((v) => state.saved.includes(v.id));
  return (
    <>
      <PageHeader title="Saved vehicles" sub="Your shortlist — tap the heart on any vehicle to save it" />
      {saved.length === 0 ? <Card><EmptyState figure="basket" icon={<Heart size={22} />} title="No saved vehicles" text="Browse our inventory and save vehicles you like." action={<Link to="/inventory" className="btn btn-md btn-navy">Browse vehicles</Link>} /></Card> : <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-3">{saved.map((v) => <VehicleCard key={v.id} v={v} />)}</div>}
    </>
  );
}

export function CustomerEnquiries() {
  const { state } = useStore();
  const { enquiries, uid } = useScope();
  const gold = state.goldLeads.filter((g) => g.customerId === uid);
  return (
    <>
      <PageHeader title="My enquiries" sub="Status of every enquiry you’ve made. You can change or cancel one until it is finished." actions={<Link to="/inventory" className="btn btn-md btn-gold"><Plus size={15} />New enquiry</Link>} />
      {enquiries.length === 0 ? <Card><EmptyState title="No enquiries yet" action={<Link to="/inventory" className="btn btn-md btn-navy">Find a vehicle</Link>} /></Card> : (
        <div className="grid gap-4 md:grid-cols-2">
          {enquiries.map((e) => {
            const v = state.vehicles.find((x) => x.id === e.vehicleId);
            const emp = state.employees.find((x) => x.id === e.employeeId);
            return (
              <Card key={e.id}>
                <div className="flex items-start justify-between gap-3"><div><p className="font-mono text-xs text-ink-faint">{e.id}</p><p className="mt-1 font-semibold">{v ? `${v.brand} ${v.model}` : <span className="capitalize">{e.type} enquiry</span>}</p></div><StatusBadge status={e.status} /></div>
                <p className="mt-3 text-sm text-ink-soft">“{e.message}”</p>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-3 text-xs text-ink-faint"><span>{fmtDate(e.createdAt)} · handled by {emp?.name}</span>{e.quotedPrice && <Badge tone="gold">Quoted {inr(e.quotedPrice)}</Badge>}</div>
                <RequestActions kind="enquiry" id={e.id} values={{ message: e.message, budget: e.budget }} canEdit={!['converted', 'lost'].includes(e.status)} canCancel={!['converted', 'lost'].includes(e.status)} />
              </Card>
            );
          })}
        </div>
      )}
      {gold.length > 0 && (
        <>
          <h2 className="mb-4 mt-8 font-display text-lg font-semibold">Gold loan requests</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {gold.map((g) => (
              <Card key={g.id}>
                <div className="flex items-start justify-between gap-3"><div><p className="font-mono text-xs text-ink-faint">{g.id}</p><p className="mt-1 font-semibold">{`${g.goldGrams} g · ${inr(g.loanAmount)}`}</p></div><Badge tone={g.status === 'closed' ? 'gray' : g.status === 'new' ? 'blue' : 'gold'}>{title(g.status)}</Badge></div>
                <p className="mt-3 text-xs text-ink-faint">{fmtDate(g.createdAt)}</p>
                <RequestActions kind="gold" id={g.id} values={{ gold_grams: g.goldGrams, loan_amount: g.loanAmount }} canEdit={g.status === 'new'} canCancel={['new', 'contacted'].includes(g.status)} />
              </Card>
            ))}
          </div>
        </>
      )}
    </>
  );
}



export function CustomerInteractions() {
  const { state } = useStore();
  const { uid } = useScope();
  return (<><PageHeader title="Previous interactions" sub="Your calls, visits, quotes and messages with our team" /><Card><Timeline items={state.interactions.filter((i) => i.customerId === uid)} empty="No interactions yet — send an enquiry to get started." /></Card></>);
}

export function CustomerReviews() {
  const { state } = useStore();
  const { uid } = useScope();
  const mine = state.reviews.filter((r) => r.customerId === uid);
  return (
    <>
      <PageHeader title="Reviews & feedback" sub="Share your experience — it helps other customers and our team" />
      <div className="grid gap-5 xl:grid-cols-[1.2fr_1fr]">
        <Card title="Write a review"><ReviewForm /></Card>
        <Card title="My reviews">
          {mine.length === 0 ? <p className="py-6 text-center text-sm text-ink-faint">You haven’t written any reviews yet.</p> : (
            <ul className="space-y-3">{mine.map((r) => <li key={r.id} className="rounded-xl border border-line/70 p-3"><div className="flex items-center justify-between"><Stars value={r.rating} size={13} /><StatusBadge status={r.status} /></div><p className="mt-2 text-sm text-ink-soft">{r.text}</p><p className="mt-1 text-xs text-ink-faint">{fmtDate(r.date)}</p>{r.response && <p className="mt-2 rounded-lg bg-brand-ivory p-2 text-xs"><b>Lovewanshi:</b> {r.response}</p>}<RequestActions kind="review" id={r.id} values={{ rating: r.rating, text: r.text }} /></li>)}</ul>
          )}
        </Card>
      </div>
    </>
  );
}

export const CustomerNotifications = () => (<><PageHeader title="Notifications" /><NotificationsView /></>);
export function CustomerProfile() {
  const { customer } = useScope();
  const { state } = useStore();
  return <ProfilePage more={<MyDetails key={customer?.id ?? 'new'} />} details={[['Customer ID', customer?.id.slice(0, 8).toUpperCase()], ['Location', customer?.location], ['Member since', customer ? fmtDate(customer.joinedAt) : '—'], ['Sales executive', state.employees.find((e) => e.id === customer?.employeeId)?.name]]} />;
}
