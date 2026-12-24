// Finance partners, finance enquiries and the partner portal (all backed by Supabase).
import { CustomerFinanceEnquiries, EnquiryBoard, EnquiryDetail } from '@/components/finance/EnquiryAdmin';
import FinancePartnersAdmin, { PartnerEditor } from '@/pages/owner/FinancePartnersAdmin';
import { PortalAudit, PortalOverview, PortalRc, PortalReports, PortalTeam } from '@/pages/bank/PartnerPortal';

export const OwnerBanksRoute = () => <FinancePartnersAdmin />;
export const OwnerPartnerRoute = () => <PartnerEditor />;
export const OwnerFinanceRoute = () => <EnquiryBoard role="owner" detailBase="/app/owner/finance/enquiries" />;
export const OwnerFinanceDetailRoute = () => <EnquiryDetail role="owner" backTo="/app/owner/finance" />;
export const OwnerEnquiryRoute = () => <EnquiryDetail role="owner" backTo="/app/owner/finance" />;
export const EmployeeFinanceRoute = () => <EnquiryBoard role="employee" detailBase="/app/employee/finance-leads" />;
export const EmployeeFinanceDetailRoute = () => <EnquiryDetail role="employee" backTo="/app/employee/finance-leads" />;
export const ManagerFinanceRoute = () => <EnquiryBoard role="manager" detailBase="/app/manager/finance" />;
export const ManagerFinanceDetailRoute = () => <EnquiryDetail role="manager" backTo="/app/manager/finance" />;
export const BankOverviewRoute = () => <PortalOverview />;
export const BankEnquiriesRoute = () => <EnquiryBoard role="bank" detailBase="/app/bank/enquiries" title="Assigned enquiries" />;
export const BankEnquiryRoute = () => <EnquiryDetail role="bank" backTo="/app/bank/enquiries" />;
export const BankRcRoute = () => <PortalRc />;
export const BankTeamRoute = () => <PortalTeam />;
export const BankReportsRoute = () => <PortalReports />;
export const BankAuditRoute = () => <PortalAudit />;
export const CustomerFinanceRoute = () => <CustomerFinanceEnquiries />;
