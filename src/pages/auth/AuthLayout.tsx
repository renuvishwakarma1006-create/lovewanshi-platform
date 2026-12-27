import type { ReactNode } from 'react';
import { Pic } from '@/components/site/Pic';
import { Link } from 'react-router-dom';
import { ArrowLeft, BadgeCheck } from 'lucide-react';
import { Logo } from '@/components/site/Logo';
import { LanguageSwitch } from '@/components/site/LanguageSwitch';

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-[1fr_1.05fr]">
      <aside className="hidden flex-col bg-navy-900 text-white lg:flex">
        <div className="px-10 pb-6 pt-8"><Logo dark /></div>
        <Pic src="/images/showroom.webp" alt="" aria-hidden className="h-[38vh] w-full object-cover" />
        <div className="flex flex-1 flex-col justify-center p-10">
          <h2 className="max-w-md text-4xl text-white">Your vehicles, enquiries and loans, <span>in one place.</span></h2>
          <ul className="mt-6 space-y-3 text-base text-white/85">
            {['Track finance applications step by step', 'Save the vehicles you like', 'Book service and view history', 'Talk to your dedicated sales executive'].map((x) => <li key={x} className="flex items-center gap-2.5"><BadgeCheck size={18} className="shrink-0 text-gold-300" />{x}</li>)}
          </ul>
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
