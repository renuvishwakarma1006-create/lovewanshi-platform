import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useI18n } from '@/i18n/I18nProvider';
import { analyticsChoice, setAnalyticsChoice } from '@/lib/track';

const TEXT = {
  en: { label: 'Website statistics', q: 'May we count your visit?', p: 'With your permission, Google Analytics uses a cookie to show us which pages are useful. Your name, number and anything you type in a form are not sent.', more: 'Privacy policy', no: 'No thanks', yes: 'Allow' },
  hi: { label: 'वेबसाइट के आँकड़े', q: 'क्या हम आपकी विज़िट गिन सकते हैं?', p: 'आपकी अनुमति से गूगल एनालिटिक्स एक कुकी से हमें बताता है कि कौन-से पेज काम के हैं। आपका नाम, नंबर या फ़ॉर्म में लिखी कोई बात नहीं भेजी जाती।', more: 'गोपनीयता नीति', no: 'नहीं', yes: 'अनुमति दें' },
};

/**
 * Asks once before Google Analytics is used. Loaded only when a Measurement ID is configured (SiteLayout), shown a
 * moment after the page has loaded, and never over the Call / WhatsApp buttons. Both answers are equally easy; no
 * answer means no statistics. The answer can be changed on the privacy page.
 */
export default function AnalyticsConsent() {
  const t = TEXT[useI18n().lang === 'hi' ? 'hi' : 'en'];
  const { pathname } = useLocation();
  const [show, setShow] = useState(false);
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (analyticsChoice()) return;
    const id = window.setTimeout(() => setShow(!analyticsChoice()), 2500);
    return () => window.clearTimeout(id);
  }, []);
  useEffect(() => { if (analyticsChoice()) setShow(false); }, [pathname]); // answered on the privacy page
  // out of the way while a form field has focus (the phone keyboard leaves little room)
  useEffect(() => {
    const field = (e: FocusEvent) => e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    const on = (e: FocusEvent) => { if (field(e)) setTyping(true); };
    const off = (e: FocusEvent) => { if (field(e)) setTyping(false); };
    document.addEventListener('focusin', on); document.addEventListener('focusout', off);
    return () => { document.removeEventListener('focusin', on); document.removeEventListener('focusout', off); };
  }, []);
  if (!show || typing) return null;
  const answer = (c: 'yes' | 'no') => { setAnalyticsChoice(c); setShow(false); };
  return (
    <section aria-label={t.label} data-no-translate data-analytics-consent
      className="fixed inset-x-3 bottom-[88px] z-40 rounded-2xl border border-line bg-white p-4 shadow-lift sm:inset-x-auto sm:bottom-5 sm:left-5 sm:w-[380px]">
      <p className="font-display text-[15px] font-semibold text-ink">{t.q}</p>
      <p className="mt-1 text-[13px] leading-relaxed text-ink-soft">{t.p} <Link to="/privacy" className="text-navy-700 underline">{t.more}</Link></p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" onClick={() => answer('no')} className="btn btn-md btn-outline">{t.no}</button>
        <button type="button" onClick={() => answer('yes')} className="btn btn-md btn-outline">{t.yes}</button>
      </div>
    </section>
  );
}

/** Privacy page: shows the current answer and lets the visitor change it. */
export function AnalyticsChoice() {
  const hi = useI18n().lang === 'hi';
  const [choice, setChoice] = useState(analyticsChoice());
  const set = (c: 'yes' | 'no') => { setAnalyticsChoice(c); setChoice(analyticsChoice()); };
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2" data-no-translate>
      <span className="text-[13.5px]" role="status">{hi ? 'आपका जवाब: ' : 'Your answer: '}<b>{choice === 'yes' ? (hi ? 'अनुमति है' : 'allowed') : choice === 'no' ? (hi ? 'अनुमति नहीं' : 'not allowed') : (hi ? 'अभी नहीं दिया (बंद है)' : 'not given (off)')}</b></span>
      <button type="button" onClick={() => set('yes')} aria-pressed={choice === 'yes'} className="btn btn-sm btn-outline">{TEXT[hi ? 'hi' : 'en'].yes}</button>
      <button type="button" onClick={() => set('no')} aria-pressed={choice === 'no'} className="btn btn-sm btn-outline">{hi ? 'बंद करें' : 'Do not allow'}</button>
    </div>
  );
}
