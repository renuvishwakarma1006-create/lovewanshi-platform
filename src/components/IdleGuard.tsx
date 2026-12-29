/** Signs staff and bank users out when the page was not used for a while (see src/lib/idle.ts), with a question one minute before. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Modal } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { idleMinutes, markUsed, unusedMinutes } from '@/lib/idle';
import { useStore } from '@/store/AppStore';

export function IdleGuard() {
  const { state, actions, toast } = useStore();
  const watched = !!state.session && state.session.role !== 'customer';
  const token = useRef('');
  const [asking, setAsking] = useState(false);
  const used = useCallback(() => { if (token.current) markUsed(token.current); setAsking(false); }, []);

  useEffect(() => {
    if (!watched) { token.current = ''; setAsking(false); return; }
    let on = true, last = 0;
    const act = () => { if (Date.now() - last > 10_000) { last = Date.now(); if (token.current && unusedMinutes(token.current) < idleMinutes()) used(); } };
    const check = async () => {
      token.current = (await supabase.auth.getSession()).data.session?.access_token ?? '';
      if (!on || !token.current) return;
      const left = idleMinutes() - unusedMinutes(token.current);
      if (left > 0) return setAsking(left <= 1);
      setAsking(false);
      actions.logout();
      toast('You were logged out because the page was not used for a while', 'info');
    };
    void check().then(() => { if (on) act(); });
    const timer = setInterval(() => void check(), 10_000);
    const wake = () => { if (document.visibilityState === 'visible') void check(); };
    const events = ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const;
    events.forEach((e) => window.addEventListener(e, act, { passive: true }));
    document.addEventListener('visibilitychange', wake);
    return () => { on = false; clearInterval(timer); events.forEach((e) => window.removeEventListener(e, act)); document.removeEventListener('visibilitychange', wake); };
  }, [watched, actions, toast, used]);

  return (
    <Modal open={asking} onClose={used} size="sm" title="Are you still there?" footer={<Button variant="gold" onClick={used}>Stay logged in</Button>}>
      <p className="text-sm text-ink-soft">This page was not used for a while. To protect customer data you will be logged out in less than a minute.</p>
    </Modal>
  );
}
