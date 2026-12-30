/** Home, vehicles, WhatsApp, finance and service at the bottom of the website on phones. */
import { useLocation } from 'react-router-dom';
import { Banknote, Car, Home, Wrench } from 'lucide-react';
import { TabBar } from '@/components/ui/TabBar';
import { useStore } from '@/store/AppStore';
import { useI18n } from '@/i18n/I18nProvider';
import { stripHindi } from '@/lib/seo';
import { waLink, WaIcon } from './WhatsAppButton';

/** These pages have their own Call / WhatsApp / Enquire bar on phones (MobileCtaBar). */
export const hasOwnBar = (path: string) => /^\/(vehicles?|finance)\//.test(stripHindi(path));

export function PhoneBar() {
  const { state } = useStore();
  const { t } = useI18n();
  const { pathname } = useLocation();
  const path = stripHindi(pathname);
  if (hasOwnBar(pathname)) return null;
  const at = (...starts: string[]) => starts.some((s) => path === s || path.startsWith(`${s}/`));
  return (
    <TabBar label="Quick menu" className="sm:hidden" tabs={[
      { label: t('nav.home'), icon: <Home size={20} />, to: '/', active: path === '/' },
      { label: t('nav.inventory'), icon: <Car size={20} />, to: '/inventory', active: at('/inventory') },
      { label: 'WhatsApp', icon: <WaIcon size={19} />, href: waLink(state.settings.whatsapp), strong: true },
      { label: t('nav.finance'), icon: <Banknote size={20} />, to: '/finance', active: at('/finance', '/finance-partners', '/gold-loan') },
      { label: 'Service', icon: <Wrench size={19} />, to: '/service', active: at('/service', '/parts') },
    ]} />
  );
}
