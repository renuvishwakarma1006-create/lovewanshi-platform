import { useEffect, useState } from 'react';
import { MessageCircle, Phone } from 'lucide-react';
import { useStore } from '@/store/AppStore';
import { waLink, WaIcon } from './WhatsAppButton';

/**
 * Call / WhatsApp / Enquire bar fixed to the bottom of the screen on phones (hidden from tablets up, where the page's
 * own buttons are visible). Used on vehicle and vehicle-category pages. `message` pre-fills WhatsApp; `onEnquire`
 * opens or scrolls to the page's enquiry form. Pages that use it hide the round floating WhatsApp button on phones.
 */
export function MobileCtaBar({ message, onEnquire, enquireLabel = 'Enquire' }: { message: string; onEnquire: () => void; enquireLabel?: string }) {
  const { state } = useStore();
  const phone = state.settings.phone?.replace(/\s+/g, '') || '+917697272905';
  const wa = state.settings.whatsapp || '917697272905';
  // hidden while the visitor types in a form field: with the phone keyboard open, the bar would cover the field
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const isField = (t: EventTarget | null) => t instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
    const on = (e: FocusEvent) => { if (isField(e.target)) setTyping(true); };
    const off = (e: FocusEvent) => { if (isField(e.target)) setTyping(false); };
    document.addEventListener('focusin', on); document.addEventListener('focusout', off);
    return () => { document.removeEventListener('focusin', on); document.removeEventListener('focusout', off); };
  }, []);
  return (
    <>
      {/* keeps the page's last content clear of the bar */}
      <div className="h-[76px] sm:hidden" aria-hidden />
      <div className={`fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 px-3 pb-[max(10px,env(safe-area-inset-bottom))] pt-2.5 shadow-[0_-8px_24px_-12px_rgba(0,0,0,.25)] backdrop-blur transition-transform sm:hidden${typing ? ' translate-y-full' : ''}`} role="region" aria-label="Contact us" aria-hidden={typing || undefined}>
        <div className="grid grid-cols-3 gap-2">
          <a href={`tel:${phone}`} className="btn h-12 flex-col gap-0.5 rounded-xl border border-navy-200 bg-white px-1 text-[12px] font-semibold text-navy-900"><Phone size={17} />Call</a>
          <a href={waLink(wa, message)} target="_blank" rel="noreferrer" className="btn h-12 flex-col gap-0.5 rounded-xl bg-[#25d366] px-1 text-[12px] font-semibold text-[#063b2b]"><WaIcon size={17} />WhatsApp</a>
          <button type="button" onClick={onEnquire} className="btn h-12 flex-col gap-0.5 rounded-xl bg-navy-900 px-1 text-[12px] font-semibold text-white"><MessageCircle size={17} />{enquireLabel}</button>
        </div>
      </div>
    </>
  );
}
