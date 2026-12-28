import { LegalPage } from '@/components/site/LegalPage';
import { TERMS, TERMS_DOC, TERMS_UPDATED } from './legal/terms';

export default function Terms() {
  return <LegalPage doc={TERMS_DOC} sections={TERMS} updated={TERMS_UPDATED} />;
}
