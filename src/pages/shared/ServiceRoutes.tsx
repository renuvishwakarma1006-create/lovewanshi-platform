// Service centre routes for each dashboard (backed by Supabase).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, ChevronRight, PackageSearch, Wrench } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Badge, Card } from '@/components/ui';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { BookingDetail, BookingsBoard } from '@/components/service/BookingAdmin';
import { EmptyBlock, ErrorBlock, LoadingBlock, StatusPill, TrackedBookingView } from '@/components/service/ServiceUi';
import { RequestActions } from '@/components/customer/RequestActions';
import ServiceCentreAdmin from '@/pages/owner/ServiceCentre';
import { fmtDate, relTime } from '@/lib/date';
import { cn } from '@/lib/format';
import { rupees, trackBooking, useAsync, type Booking, type PartEnquiry } from '@/services/serviceCentre';

export const OwnerServiceRoute = () => <ServiceCentreAdmin />;
export const OwnerBookingRoute = () => <BookingDetail role="owner" backTo="/app/owner/service?tab=bookings" />;
export const EmployeeServiceRoute = () => <BookingsBoard role="employee" detailBase="/app/employee/service-leads" title="Service bookings" />;
export const EmployeeBookingRoute = () => <BookingDetail role="employee" backTo="/app/employee/service-leads" />;
export const ManagerServiceRoute = () => <BookingsBoard role="manager" detailBase="/app/manager/service" title="Service bookings" />;
export const ManagerBookingRoute = () => <BookingDetail role="manager" backTo="/app/manager/service" />;
export const CustomerServiceRoute = () => <CustomerServiceLive />;

function CustomerServiceLive() {
  const data = useAsync(async () => {
    const [b, e] = await Promise.all([
      supabase.from('service_bookings').select('*').order('created_at', { ascending: false }),
      supabase.from('spare_part_enquiries').select('*').order('created_at', { ascending: false }),
    ]);
    if (b.error) throw b.error;
    return { bookings: b.data as Booking[], enquiries: (e.data ?? []) as PartEnquiry[] };
  }, []);
  const [open, setOpen] = useState<string | null>(null);
  const detail = useAsync(async () => (open ? trackBooking(open) : null), [open]);

  return (
    <>
      <PageHeader title="My service bookings" sub="Track your vehicle, approve quotations and see invoices"
        actions={<Link to="/service/book" className="btn btn-md btn-gold"><CalendarCheck size={15} />Book a service</Link>} />
      {data.loading && <LoadingBlock />}
      {data.error && <ErrorBlock message={data.error} onRetry={data.reload} />}
      {data.data && (
        <div className="grid gap-5 xl:grid-cols-[360px_1fr]">
          <div className="space-y-3">
            {data.data.bookings.length === 0 ? (
              <EmptyBlock icon={<Wrench />} title="No service bookings yet" text="Bookings you make after logging in appear here. To follow another booking, use its booking ID on the tracking page." action={<Link to="/service/book" className="btn btn-sm btn-navy">Book a service</Link>} />
            ) : data.data.bookings.map((b) => (
              <div key={b.id}>
              <button type="button" onClick={() => setOpen(b.ref)} className={cn('w-full rounded-2xl border bg-white p-4 text-left shadow-card transition hover:border-gold-400', open === b.ref ? 'border-gold-500 ring-2 ring-gold-200' : 'border-line')}>
                <div className="flex items-center justify-between gap-2"><span className="font-medium" data-no-translate>{b.ref}</span><StatusPill status={b.status} /></div>
                <p className="mt-1 text-sm">{b.brand_name} {b.model_name}</p>
                <p className="flex items-center justify-between text-xs text-ink-faint">{b.service_summary}<ChevronRight size={14} /></p>
                <p className="text-xs text-ink-faint">Preferred {fmtDate(b.preferred_date)}</p>
              </button>
              <RequestActions kind="service" id={b.id} onChanged={() => { void data.reload(); void detail.reload(); }} canEdit={['new', 'under-review'].includes(b.status)} canCancel={['new', 'under-review', 'confirmed'].includes(b.status)}
                values={{ preferred_date: b.preferred_date, preferred_time: b.preferred_time, registration_no: b.registration_no, problem: b.problem }} />
              </div>
            ))}
            {data.data.enquiries.length > 0 && (
              <Card title={<span className="flex items-center gap-2"><PackageSearch size={16} className="text-gold-600" />My part requests</span>}>
                <ul className="divide-y divide-line/60 text-sm">{data.data.enquiries.map((e) => (
                  <li key={e.id} className="py-2.5">
                    <div className="flex justify-between gap-2"><span>{e.part_name} × {e.quantity}</span><Badge tone={e.status === 'new' ? 'blue' : e.status === 'unavailable' ? 'red' : e.status === 'closed' ? 'gray' : 'green'}>{e.status === 'new' ? 'Checking' : e.status}</Badge></div>
                    <p className="text-xs text-ink-faint" data-no-translate>{e.ref} · {relTime(e.created_at)}</p>
                    {(e.availability || e.quoted_price !== null || e.response) && <p className="mt-1 rounded-lg bg-surface-muted p-2 text-sm">{[e.availability, e.quoted_price !== null ? `Price ${rupees(Number(e.quoted_price))}` : null, e.response].filter(Boolean).join(' · ')}</p>}
                    <RequestActions kind="part" id={e.id} onChanged={() => void data.reload()} values={{ quantity: e.quantity, message: e.message }} canEdit={e.status === 'new'} canCancel={e.status !== 'closed'} />
                  </li>
                ))}</ul>
              </Card>
            )}
          </div>
          <div>
            {!open ? (data.data.bookings.length > 0 && <EmptyBlock figure="rail" title="Choose a booking" text="Select a booking to see its progress, inspection report, quotation and invoice." />)
              : detail.loading ? <LoadingBlock /> : detail.error ? <ErrorBlock message={detail.error} onRetry={detail.reload} />
                : detail.data && <TrackedBookingView data={detail.data} onChanged={() => { void detail.reload(); void data.reload(); }} />}
          </div>
        </div>
      )}
    </>
  );
}
