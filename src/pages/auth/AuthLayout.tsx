import type { ReactNode } from 'react';
import { Pic } from '@/components/site/Pic';
import { Link } from 'react-router-dom';
import { ArrowLeft, BadgeCheck } from 'lucide-react';
import { Logo } from '@/components/site/Logo';
import { LanguageSwitch } from '@/components/site/LanguageSwitch';

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-[1fr_1.05fr]">
      <aside className="relative hidden overflow-hidden bg-navy-900 lg:block">
        <Pic src="/images/showroom.webp" alt="" aria-hidden className="absolute inset-0 h-full w-full scale-105 object-cover blur-[3px]" />
        <div className="absolute inset-0 bg-gradient-to-b from-navy-950/80 via-navy-900/75 to-navy-950/95" />
        <div className="relative flex h-full flex-col justify-between p-10 text-white">
          <Logo dark />
          <div>
            <h2 className="max-w-md font-hero text-[44px] leading-[1.05]">Your vehicles, enquiries and loans, <span className="font-soft-serif text-gold-200">in one place.</span></h2>
            <ul className="mt-6 space-y-3 text-sm text-white/75">
              {['Track finance applications step by step', 'Save vehicles and get price-drop alerts', 'Book service and view history', 'Talk to your dedicated sales executive'].map((x) => <li key={x} className="flex items-center gap-2.5"><BadgeCheck size={17} className="text-gold-400" />{x}</li>)}
            </ul>
          </div>
          <span />
        </div>
      </aside>
      <main className="flex flex-col">
        <div className="flex items-center justify-between p-5 sm:px-10">
          <Link to="/" className="flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-ink"><ArrowLeft size={16} />Back to website</Link>
          <LanguageSwitch />
        </div>
        <div className="flex flex-1 items-center justify-center px-5 pb-12 sm:px-10">
          <div className="w-full max-w-[420px] animate-fadeUp">
            <div className="mb-8 flex justify-center lg:hidden"><Logo stacked /></div>
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
