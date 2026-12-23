// Live mode uses the Supabase service-centre module; the demo keeps its original local screens.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, ChevronRight, PackageSearch, Wrench } from 'lucide-react';
import { isLive } from '@/lib/mode';
import { supabase } from '@/lib/supabase';
import { Badge, Card, DemoNote } from '@/components/ui';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { BookingDetail, BookingsBoard } from '@/components/service/BookingAdmin';
import { EmptyBlock, ErrorBlock, LoadingBlock, StatusPill, TrackedBookingView } from '@/components/service/ServiceUi';
import ServiceCentreAdmin from '@/pages/owner/ServiceCentre';
import { OwnerService } from '@/pages/owner/Pages';
import { EmployeeServiceLeads } from '@/pages/employee/Employee';
import { CustomerService } from '@/pages/customer/Customer';
import { fmtDate, relTime } from '@/lib/date';
import { cn } from '@/lib/format';
import { rupees, trackBooking, useAsync, type Booking, type PartEnquiry } from '@/services/serviceCentre';

export const OwnerServiceRoute = () => (isLive ? <ServiceCentreAdmin /> : <OwnerService />);
export const OwnerBookingRoute = () => <BookingDetail role="owner" backTo="/app/owner/service?tab=bookings" />;
export const EmployeeServiceRoute = () => (isLive ? <BookingsBoard role="employee" detailBase="/app/employee/service-leads" title="Service bookings" /> : <EmployeeServiceLeads />);
export const EmployeeBookingRoute = () => <BookingDetail role="employee" backTo="/app/employee/service-leads" />;
export const ManagerServiceRoute = () => (isLive
  ? <BookingsBoard role="manager" detailBase="/app/manager/service" title="Service bookings" />
  : <><PageHeader title="Service bookings" sub="Your team’s service bookings" /><DemoNote>Service bookings for managers are available on the live site.</DemoNote></>);
export const ManagerBookingRoute = () => <BookingDetail role="manager" backTo="/app/manager/service" />;
export const CustomerServiceRoute = () => (isLive ? <CustomerServiceLive /> : <CustomerService />);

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
              <EmptyBlock icon={<Wrench />} title="No service bookings yet" text="Bookings made with your mobile number appear here." action={<Link to="/service/book" className="btn btn-sm btn-navy">Book a service</Link>} />
            ) : data.data.bookings.map((b) => (
              <button key={b.id} type="button" onClick={() => setOpen(b.ref)} className={cn('w-full rounded-2xl border bg-white p-4 text-left shadow-card transition hover:border-gold-400', open === b.ref ? 'border-gold-500 ring-2 ring-gold-200' : 'border-line')}>
                <div className="flex items-center justify-between gap-2"><span className="font-medium" data-no-translate>{b.ref}</span><StatusPill status={b.status} /></div>
                <p className="mt-1 text-sm">{b.brand_name} {b.model_name}</p>
                <p className="flex items-center justify-between text-[12px] text-ink-faint">{b.service_summary}<ChevronRight size={14} /></p>
                <p className="text-[11.5px] text-ink-faint">Preferred {fmtDate(b.preferred_date)}</p>
              </button>
            ))}
            {data.data.enquiries.length > 0 && (
              <Card title={<span className="flex items-center gap-2"><PackageSearch size={16} className="text-gold-600" />My part requests</span>}>
                <ul className="divide-y divide-[#f0f2f5] text-sm">{data.data.enquiries.map((e) => (
                  <li key={e.id} className="py-2.5">
                    <div className="flex justify-between gap-2"><span>{e.part_name} × {e.quantity}</span><Badge tone={e.status === 'new' ? 'blue' : e.status === 'unavailable' ? 'red' : e.status === 'closed' ? 'gray' : 'green'}>{e.status === 'new' ? 'Checking' : e.status}</Badge></div>
                    <p className="text-[11.5px] text-ink-faint" data-no-translate>{e.ref} · {relTime(e.created_at)}</p>
                    {(e.availability || e.quoted_price !== null || e.response) && <p className="mt-1 rounded-lg bg-surface-muted p-2 text-[13px]">{[e.availability, e.quoted_price !== null ? `Price ${rupees(Number(e.quoted_price))}` : null, e.response].filter(Boolean).join(' · ')}</p>}
                  </li>
                ))}</ul>
              </Card>
            )}
          </div>
          <div>
            {!open ? (data.data.bookings.length > 0 && <EmptyBlock title="Choose a booking" text="Select a booking to see its progress, inspection report, quotation and invoice." />)
              : detail.loading ? <LoadingBlock /> : detail.error ? <ErrorBlock message={detail.error} onRetry={detail.reload} />
                : detail.data && <TrackedBookingView data={detail.data} onChanged={() => { void detail.reload(); void data.reload(); }} />}
          </div>
        </div>
      )}
    </>
  );
}
