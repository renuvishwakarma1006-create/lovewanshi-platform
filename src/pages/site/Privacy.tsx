import { Link } from 'react-router-dom';
import { PageHero } from '@/components/site/SiteLayout';
import { useSeo, usePageLd, EXTRA_SEO } from '@/lib/seo';
import { useStore } from '@/store/AppStore';
import { useI18n } from '@/i18n/I18nProvider';
import { analyticsEnabled } from '@/lib/track';
import { botCheckEnabled } from '@/lib/formPass';
import { PRIVACY_VERSION } from '@/lib/privacy';
import { fmtDate } from '@/lib/date';
import { AnalyticsChoice } from '@/components/site/AnalyticsConsent';

/** Plain-language privacy notice describing what this website actually collects. Owner to review with their adviser. */
export default function Privacy() {
  const { state } = useStore();
  const { lang } = useI18n();
  const m = EXTRA_SEO['/privacy'];
  const ld = usePageLd({ path: '/privacy', title: m.title, description: m.description, crumbs: [['Privacy policy']], hiCrumbs: [['गोपनीयता नीति']], hiTitle: m.hi?.title, hiDescription: m.hi?.description });
  useSeo({ title: m.title, description: m.description, path: '/privacy', hi: m.hi, jsonLd: ld });
  const s = state.settings;
  return (
    <>
      <PageHero eyebrow="Privacy" title="Privacy policy" sub="How we collect, use and protect the information you share with us." />
      <article className="container-x max-w-3xl space-y-6 py-12 text-[15px] leading-relaxed text-ink-soft">
        <section><h2 className="text-[24px] text-ink">Who we are</h2><p className="mt-2">LOVEWANSHI ENTERPRISES AND AUTO DEALER (“we”) sells and services vehicles and helps customers make finance enquiries with banking and financial partners. We are not a bank or a non-banking financial company and we do not lend money.</p></section>
        <section><h2 className="text-[24px] text-ink">What we collect</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Details you enter in our forms: name, mobile number, optional email, city and state, the vehicle you are interested in and the finance amount you need.</li>
            <li>Service bookings, spare-part requests and any vehicle photos you choose to upload.</li>
            <li>Documents only if you upload them later through your account, when a lender asks for them. We do not ask for Aadhaar or other identity documents in our enquiry forms.</li>
            <li>Account information if you sign up (name, email or mobile, and optional profile details).</li>
          </ul>
        </section>
        <section><h2 className="text-[24px] text-ink">How we use it</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>To contact you about your enquiry, booking or request by call, SMS or WhatsApp, with your consent.</li>
            <li>To share your finance enquiry with the finance partners you selected, or that we recommend for your enquiry. Each lender makes its own decision and handles your information under its own privacy policy.</li>
            <li>To keep a record of your enquiries, bookings and their status so you and our team can track them.</li>
          </ul>
        </section>
        {analyticsEnabled && (
          <section><h2 className="text-[24px] text-ink">Website statistics</h2>
            <p className="mt-2" data-no-translate>{lang === 'hi'
              ? 'सिर्फ़ आपकी अनुमति के बाद हम गूगल एनालिटिक्स का उपयोग करते हैं। यह कुकी (_ga) की मदद से गिनता है कि हमारे सार्वजनिक पेज कितनी बार देखे गए, लोग कहाँ से आए, कौन-सा वाहन देखा, कितनों ने कॉल या व्हाट्सऐप बटन दबाया या फ़ॉर्म भेजा, और उनका अनुमानित शहर व फ़ोन या कंप्यूटर का प्रकार, ताकि हम वेबसाइट सुधार सकें। आपका नाम, मोबाइल नंबर, ईमेल, संदेश, राशि या दस्तावेज़ इसे नहीं भेजे जाते। खाते और स्टाफ़ के पेजों पर यह उपयोग नहीं होता। यह जानकारी गूगल के पास रहती है। अनुमति न देने पर भी वेबसाइट वैसी ही चलती है, और आप अपना जवाब यहाँ कभी भी बदल सकते हैं।'
              : 'We use Google Analytics only after you allow it. With the help of a cookie (_ga), it counts visits to our public pages, where visitors came from, which vehicles they looked at, how many people tap the call or WhatsApp buttons or send a form, and their approximate city and type of device, so we can improve the website. Your name, mobile number, email, messages, amounts and documents are not sent to it, and it is not used on account or staff pages. Google holds these statistics for us. The website works the same if you say no, and you can change your answer here at any time.'}</p>
            <AnalyticsChoice />
          </section>
        )}
        <section><h2 className="text-[24px] text-ink">Who can see it</h2><p className="mt-2">Only our authorised staff, and only the finance partner an enquiry is assigned to, can see your details. Partners cannot see other customers’ enquiries. Uploaded documents are kept in private storage and are visible only to authorised people.</p></section>
        <section><h2 className="text-[24px] text-ink">Your choices</h2><p className="mt-2">You can ask us to update or delete your information, or to stop contacting you, at any time{s.phone ? <> by calling <a className="text-navy-700 underline" href={`tel:${s.phone}`}>{s.phone}</a></> : ''}{s.email ? <> or emailing <a className="text-navy-700 underline" href={`mailto:${s.email}`}>{s.email}</a></> : ''}, or through our <Link to="/contact" className="text-navy-700 underline">contact page</Link>.</p></section>
        {botCheckEnabled && (
          <section><h2 className="text-[24px] text-ink">Protection against automated forms</h2><p className="mt-2">When you send a form, Cloudflare Turnstile checks that it comes from a person. It processes technical details of your browser and connection for this check. What you write in the form is not sent to Cloudflare.</p></section>
        )}
        <p className="text-[12.5px] text-ink-faint"><span>Last updated:</span> {fmtDate(PRIVACY_VERSION, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}</p>
        <p className="text-[12.5px] text-ink-faint">This notice describes how this website works. The business should review it with its legal adviser before relying on it.</p>
      </article>
    </>
  );
}
