import { useSeo, usePageLd, EXTRA_SEO } from '@/lib/seo';
import { analyticsEnabled } from '@/lib/track';
import { botCheckEnabled } from '@/lib/formPass';
import { PRIVACY_VERSION } from '@/lib/privacy';
import { AnalyticsChoice } from '@/components/site/AnalyticsConsent';
import { LegalPage } from '@/components/site/LegalPage';
import { PRIVACY, PRIVACY_DOC } from './legal/privacy';

/** Statistics and the bot check are described only when this website uses them. */
const SECTIONS = PRIVACY.filter((s) => (s.id !== 'statistics' || analyticsEnabled) && (s.id !== 'bot-check' || botCheckEnabled))
  .map((s) => (s.id === 'statistics' ? { ...s, after: <AnalyticsChoice /> } : s));

export default function Privacy() {
  const m = EXTRA_SEO['/privacy'];
  const ld = usePageLd({ path: '/privacy', title: m.title, description: m.description, crumbs: [['Privacy policy']], hiCrumbs: [['गोपनीयता नीति']], hiTitle: m.hi?.title, hiDescription: m.hi?.description });
  useSeo({ title: m.title, description: m.description, path: '/privacy', hi: m.hi, jsonLd: ld });
  return <LegalPage doc={PRIVACY_DOC} sections={SECTIONS} updated={PRIVACY_VERSION} />;
}
