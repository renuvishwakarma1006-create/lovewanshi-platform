// Live mode uses the Supabase finance-partners module; the demo keeps its original local screens.
import { isLive } from '@/lib/mode';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { DemoNote } from '@/components/ui';
import { CustomerFinanceEnquiries, EnquiryBoard, EnquiryDetail } from '@/components/finance/EnquiryAdmin';
import FinancePartnersAdmin, { PartnerEditor } from '@/pages/owner/FinancePartnersAdmin';
import { PortalAudit, PortalOverview, PortalRc, PortalReports, PortalTeam } from '@/pages/bank/PartnerPortal';
import { OwnerBanks, OwnerFinance, OwnerFinanceDetail } from '@/pages/owner/Pages';
import { EmployeeFinanceDetail, EmployeeFinanceLeads } from '@/pages/employee/Employee';
import { BankOverview } from '@/pages/bank/Bank';
import { CustomerFinance } from '@/pages/customer/Customer';

const liveOnly = (title: string) => <><PageHeader title={title} /><DemoNote>This section is available on the live site.</DemoNote></>;

export const OwnerBanksRoute = () => (isLive ? <FinancePartnersAdmin /> : <OwnerBanks />);
export const OwnerPartnerRoute = () => (isLive ? <PartnerEditor /> : liveOnly('Finance partner'));
export const OwnerFinanceRoute = () => (isLive ? <EnquiryBoard role="owner" detailBase="/app/owner/finance/enquiries" /> : <OwnerFinance />);
export const OwnerFinanceDetailRoute = () => (isLive ? <EnquiryDetail role="owner" backTo="/app/owner/finance" /> : <OwnerFinanceDetail />);
export const OwnerEnquiryRoute = () => (isLive ? <EnquiryDetail role="owner" backTo="/app/owner/finance" /> : liveOnly('Finance enquiry'));
export const EmployeeFinanceRoute = () => (isLive ? <EnquiryBoard role="employee" detailBase="/app/employee/finance-leads" /> : <EmployeeFinanceLeads />);
export const EmployeeFinanceDetailRoute = () => (isLive ? <EnquiryDetail role="employee" backTo="/app/employee/finance-leads" /> : <EmployeeFinanceDetail />);
export const ManagerFinanceRoute = () => (isLive ? <EnquiryBoard role="manager" detailBase="/app/manager/finance" /> : liveOnly('Finance enquiries'));
export const ManagerFinanceDetailRoute = () => (isLive ? <EnquiryDetail role="manager" backTo="/app/manager/finance" /> : liveOnly('Finance enquiry'));
export const BankOverviewRoute = () => (isLive ? <PortalOverview /> : <BankOverview />);
export const BankEnquiriesRoute = () => (isLive ? <EnquiryBoard role="bank" detailBase="/app/bank/enquiries" title="Assigned enquiries" /> : liveOnly('Assigned enquiries'));
export const BankEnquiryRoute = () => (isLive ? <EnquiryDetail role="bank" backTo="/app/bank/enquiries" /> : liveOnly('Enquiry'));
export const BankRcRoute = () => (isLive ? <PortalRc /> : liveOnly('RC limits'));
export const BankTeamRoute = () => (isLive ? <PortalTeam /> : liveOnly('Team'));
export const BankReportsRoute = () => (isLive ? <PortalReports /> : liveOnly('Reports'));
export const BankAuditRoute = () => (isLive ? <PortalAudit /> : liveOnly('Audit history'));
export const CustomerFinanceRoute = () => (isLive ? <CustomerFinanceEnquiries /> : <CustomerFinance />);
