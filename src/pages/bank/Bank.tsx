import { useScope } from '@/components/dashboard/useScope';
import { PageHeader } from '@/components/dashboard/DashboardLayout';
import { FinanceDetailPage, FinanceTable } from '@/components/dashboard/modules/Finance';
import { NotificationsView } from '@/components/dashboard/modules/Ops';
import { ProfilePage } from '@/pages/shared/Profile';


export const BankApplications = () => (<><PageHeader title="Finance applications" sub="Leads assigned to your bank by Lovewanshi" /><FinanceTable showBank={false} linkBase="/app/bank/applications" /></>);
export const BankApplicationDetail = () => <FinanceDetailPage backTo="/app/bank/applications" canUpdate />;
export const BankNotifications = () => (<><PageHeader title="Notifications" /><NotificationsView /></>);
export function BankProfile() { const { bank } = useScope(); return <ProfilePage details={[['Institution', bank?.name], ['Branch', bank?.branch], ['Relationship manager', bank?.contactPerson], ['Phone', bank?.phone], ['Rate card', bank?.rate]]} />; }
