import { useMemo, useState } from 'react';
import { BadgeCheck, MessageSquareReply } from 'lucide-react';
import { PageHero } from '@/components/site/SiteLayout';
import { ReviewForm } from '@/components/shared/Forms';
import { Avatar, Card, Progress, Stars, Tabs } from '@/components/ui';
import { useStore } from '@/store/AppStore';
import { fmtDate } from '@/lib/date';
import { useFixedPageSeo } from '@/lib/seo';

export default function Reviews() {
  const { state, publicReady } = useStore();
  const [filter, setFilter] = useState<'all' | '5' | '4' | '3' | 'low'>('all');
  const approved = state.reviews.filter((r) => r.status === 'approved');
  const avg = approved.reduce((a, r) => a + r.rating, 0) / (approved.length || 1);
  const dist = [5, 4, 3, 2, 1].map((n) => approved.filter((r) => r.rating === n).length);
  const list = useMemo(() => approved.filter((r) => filter === 'all' || (filter === 'low' ? r.rating <= 2 : r.rating === Number(filter))), [approved, filter]);
  // kept out of Google until there are published reviews (an empty review page is not useful in search)
  useFixedPageSeo('/reviews', publicReady && approved.length === 0);
  return (
    <>
      <PageHero eyebrow="Customer feedback" title="Reviews from our customers" sub="Customers who bought a vehicle, arranged finance or had a vehicle serviced with us can share their experience here. Every review is checked before it is published; we do not edit what customers write." />
      <section className="bg-surface-muted py-12">
        <div className="container-x grid gap-8 lg:grid-cols-[1fr_1.4fr]">
          <div className="space-y-6 lg:sticky lg:top-28 lg:self-start">
            {/* for screen readers: keeps the heading levels in order (h1 → h2 → h3) */}
            <h2 className="sr-only">Ratings and your review</h2>
            <Card>
              <div className="flex items-center gap-5">
                <div className="text-center"><p className="figure text-5xl">{approved.length ? avg.toFixed(1) : '—'}</p><Stars value={Math.round(avg)} /><p className="mt-1 text-xs text-ink-faint">{approved.length} reviews</p></div>
                <div className="flex-1 space-y-1.5">
                  {dist.map((c, i) => <div key={i} className="flex items-center gap-2 text-xs"><span className="w-3 text-ink-faint">{5 - i}</span><Progress value={(c / (approved.length || 1)) * 100} className="flex-1" /><span className="w-5 text-right text-ink-faint">{c}</span></div>)}
                </div>
              </div>
            </Card>
            <Card title="Write a review" subtitle="Your feedback helps us improve"><ReviewForm /></Card>
          </div>
          <div>
            <Tabs className="mb-5 w-fit" value={filter} onChange={setFilter} tabs={[{ id: 'all', label: 'All' }, { id: '5', label: '5 ★' }, { id: '4', label: '4 ★' }, { id: '3', label: '3 ★' }, { id: 'low', label: '1–2 ★' }]} />
            <div className="space-y-4">
              {list.map((r) => (
                <article key={r.id} data-m="up" className="card p-5">
                  <div className="flex items-start gap-3">
                    <Avatar name={r.name} size={40} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2"><p className="flex items-center gap-1.5 font-semibold">{r.name}<BadgeCheck size={15} className="text-emerald-600" /></p><span className="text-xs text-ink-faint">{fmtDate(r.date)}</span></div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-ink-faint"><Stars value={r.rating} size={13} />{r.location && <>· {r.location} </>}· <span className="capitalize">{r.topic}</span></div>
                      <p className="mt-3 text-sm leading-relaxed text-ink-soft">{r.text}</p>
                      {r.response && <div className="mt-3 rounded-xl bg-brand-ivory p-3 text-sm"><p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-navy-700"><MessageSquareReply size={13} />Response from Lovewanshi</p><p className="text-ink-soft">{r.response}</p></div>}
                    </div>
                  </div>
                </article>
              ))}
              {list.length === 0 && <p className="card p-8 text-center text-sm text-ink-faint">{approved.length === 0 ? 'No reviews have been published yet. If you have bought a vehicle, arranged finance or had a vehicle serviced with us, you can write the first one.' : 'No reviews for this rating yet.'}</p>}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
