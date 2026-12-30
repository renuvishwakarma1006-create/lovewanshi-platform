import { waMessage } from '@/lib/whatsapp';
import { useStore } from '@/store/AppStore';

/** Round button in the corner from tablets up; on phones WhatsApp is in the bar at the bottom (PhoneBar, MobileCtaBar). */
export function WhatsAppButton() {
  const { state } = useStore();
  return (
    <a href={waLink(state.settings.whatsapp)} target="_blank" rel="noreferrer" aria-label="Chat on WhatsApp"
      className="group fixed bottom-6 right-6 z-40 hidden items-center gap-2 rounded-full bg-[#25d366] p-3.5 text-white transition sm:flex">
      <WaIcon size={26} />
      <span className="hidden max-w-0 overflow-hidden whitespace-nowrap text-sm font-semibold transition-[max-width] duration-300 group-hover:max-w-[140px] sm:inline">Chat with us</span>
    </a>
  );
}

export function WaIcon({ size = 18, className }: { size?: number; className?: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden><path d="M17.5 14.4c-.3-.1-1.7-.8-2-.9-.3-.1-.5-.1-.7.1-.2.3-.8.9-.9 1.1-.2.2-.3.2-.6.1-.3-.1-1.2-.5-2.3-1.4-.9-.8-1.4-1.7-1.6-2-.2-.3 0-.5.1-.6l.4-.5c.1-.2.2-.3.3-.5.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.1.2 2.1 3.2 5.1 4.5.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.7-.7 2-1.4.2-.7.2-1.2.2-1.4-.1-.1-.3-.2-.6-.3zM12 21.8c-1.8 0-3.5-.5-5-1.4l-.4-.2-3.7 1 1-3.6-.2-.4C2.7 15.7 2.2 13.9 2.2 12 2.2 6.6 6.6 2.2 12 2.2S21.8 6.6 21.8 12 17.4 21.8 12 21.8zM12 0C5.4 0 0 5.4 0 12c0 2.1.6 4.2 1.6 6L0 24l6.2-1.6c1.8 1 3.8 1.5 5.8 1.5 6.6 0 12-5.4 12-12S18.6 0 12 0z" /></svg>;
}

/** WhatsApp needs the country code: a 10-digit Indian mobile number (as stored in settings) gets 91 in front. */
export const waNumber = (num: string) => { const d = (num || '').replace(/\D/g, ''); return d.length === 10 ? `91${d}` : d; };
export const waLink = (num: string, text = waMessage.general) => `https://wa.me/${waNumber(num)}?text=${encodeURIComponent(text)}`;
