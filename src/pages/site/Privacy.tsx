import { Link } from 'react-router-dom';
import { PageHero } from '@/components/site/SiteLayout';
import { useSeo, usePageLd, EXTRA_SEO } from '@/lib/seo';
import { useStore } from '@/store/AppStore';
import { analyticsEnabled } from '@/lib/track';

/** Plain-language privacy notice describing what this website actually collects. Owner to review with their adviser. */
export default function Privacy() {
  const { state } = useStore();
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
          <section><h2 className="text-[24px] text-ink">Website statistics</h2><p className="mt-2">We use Google Analytics to count visits to our public pages and how many people tap the call or WhatsApp buttons or send a form, so we can improve the website. It does not receive your name, mobile number, email, messages or documents, it is not used on account or staff pages, and IP addresses are anonymised. You can block it with your browser’s privacy settings or an ad blocker; the website works the same.</p></section>
        )}
        <section><h2 className="text-[24px] text-ink">Who can see it</h2><p className="mt-2">Only our authorised staff, and only the finance partner an enquiry is assigned to, can see your details. Partners cannot see other customers’ enquiries. Uploaded documents are kept in private storage and are visible only to authorised people.</p></section>
        <section><h2 className="text-[24px] text-ink">Your choices</h2><p className="mt-2">You can ask us to update or delete your information, or to stop contacting you, at any time{s.phone ? <> by calling <a className="text-navy-700 underline" href={`tel:${s.phone}`}>{s.phone}</a></> : ''}{s.email ? <> or emailing <a className="text-navy-700 underline" href={`mailto:${s.email}`}>{s.email}</a></> : ''}, or through our <Link to="/contact" className="text-navy-700 underline">contact page</Link>.</p></section>
        <p className="text-[12.5px] text-ink-faint">This notice describes how this website works. The business should review it with its legal adviser before relying on it.</p>
      </article>
    </>
  );
}
