import { useState } from 'react';
import { Modal } from '@/components/ui';
import { useStore } from '@/store/AppStore';
import { ReviewForm } from './Forms';

/** Shown only after meaningful completed activities (enquiry, finance application, completed service). */
export function ReviewInvite() {
  const { reviewInvite, closeReviewInvite } = useStore();
  const [writing, setWriting] = useState(false);
  if (!reviewInvite) return null;
  const close = () => { setWriting(false); closeReviewInvite(); };
  return (
    <Modal open onClose={close} title={writing ? 'Share your experience' : undefined} size="sm">
      {writing ? (
        <ReviewForm topic={reviewInvite.topic} onDone={() => setTimeout(close, 1800)} />
      ) : (
        <div className="flex flex-col items-center py-4 text-center">
          <div className="flex gap-1 text-3xl text-gold-400" aria-hidden>★★★★★</div>
          <h2 className="mt-3 font-display text-xl font-semibold">How did we do?</h2>
          <p className="mt-2 text-sm text-ink-soft">{reviewInvite.reason}</p>
          <div className="mt-6 flex w-full flex-col gap-2 sm:flex-row">
            <button className="btn btn-md btn-outline flex-1" onClick={close}>Maybe later</button>
            <button className="btn btn-md btn-gold flex-1" onClick={() => setWriting(true)}>Write a review</button>
          </div>
          <p className="mt-3 text-[11px] text-ink-faint">We only ask once per visit.</p>
        </div>
      )}
    </Modal>
  );
}
