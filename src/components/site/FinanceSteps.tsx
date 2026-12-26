import { useI18n } from '@/i18n/I18nProvider';
import { FINANCE_STEPS } from '@/lib/finance-pages.js';
import { GENERAL_DOCUMENTS } from '@/services/financePartners';

/**
 * "How a finance enquiry works" (4 steps) and "documents lenders usually ask for". Shared by the finance hub and the
 * finance help pages so the process is described the same way everywhere. Nothing here promises approval, a rate
 * or a time: the lender decides those.
 */
export function FinanceSteps({ steps }: { steps?: [string, string][] }) {
  const { lang } = useI18n();
  const list = steps ?? FINANCE_STEPS[lang === 'hi' ? 'hi' : 'en'];
  return (
    <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {list.map(([h, p], i) => (
        <li key={h} className="card relative p-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-navy-900 font-display text-[15px] font-semibold text-gold-200">{i + 1}</span>
          <h3 className="mt-3 font-display text-[17px] font-semibold text-ink">{h}</h3>
          <p className="mt-1.5 text-[14px] leading-relaxed text-ink-soft">{p}</p>
        </li>
      ))}
    </ol>
  );
}

export function FinanceDocuments() {
  const { lang } = useI18n();
  return (
    <div className="card p-5">
      <h3 className="font-display text-[18px] font-semibold">{lang === 'hi' ? 'लेंडर आमतौर पर ये दस्तावेज़ मांगते हैं' : 'Documents lenders usually ask for'}</h3>
      <ul className="mt-3 grid gap-2 text-[14px] text-ink-soft sm:grid-cols-2">
        {GENERAL_DOCUMENTS.map((d) => <li key={d} className="flex items-start gap-2"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-500" aria-hidden />{d}</li>)}
      </ul>
      <p className="mt-3 text-[12.5px] text-ink-faint">{lang === 'hi' ? 'अंतिम सूची लेंडर और आपके आवेदन पर निर्भर करती है। पूछताछ के साथ दस्तावेज़ न भेजें — हम उन्हें बाद में सुरक्षित तरीके से मांगेंगे।' : 'The final list depends on the lender and your application. Please don’t send documents with the enquiry; we request them securely later.'}</p>
    </div>
  );
}
