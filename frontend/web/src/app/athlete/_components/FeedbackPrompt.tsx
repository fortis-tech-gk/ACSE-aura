'use client';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAthleteSession } from '@/lib/athlete-app/session';
import { usePedSession } from '@/lib/athlete-app/ped-session';
import { api } from '@/lib/athlete-app/api';
import { SNOOZE_MS, readPromptState, updatePromptState, type FeedbackRole } from '@/lib/athlete-app/app-feedback';
import { Icon, colors } from './ui';

/**
 * "Give your feedback" pop-up (migration 0090), website copy of the app's FeedbackPrompt.
 * Asks each time the app is opened or comes back to the front, unless this person already sent
 * feedback, chose "Don't ask again", or chose "Ask me later" less than 5 hours ago.
 */
export function FeedbackPrompt({ role, href }: { role: FeedbackRole; href: string }) {
  const athlete = useAthleteSession();
  const ped = usePedSession();
  const router = useRouter();
  const id = role === 'ped' ? ped.info?.college.id : athlete.me?.athlete.id;
  const signedIn = role === 'ped' ? ped.status === 'signedIn' : athlete.status === 'signedIn';
  const pedCall = ped.call;
  const token = athlete.token;
  const [open, setOpen] = useState(false);
  const checking = useRef(false);

  const check = useCallback(async () => {
    if (!signedIn || !id || checking.current) return;
    const st = readPromptState(role, id);
    if (st.submitted || st.never || (st.snoozeUntil && st.snoozeUntil > Date.now())) return;
    checking.current = true;
    try {
      const path = role === 'ped' ? '/ped/feedback' : '/athlete/feedback';
      const r = role === 'ped' ? await pedCall<{ submitted: boolean }>(path) : await api<{ submitted: boolean }>(path, { token });
      if (r.submitted) updatePromptState(role, id, { submitted: true });
      else setOpen(true);
    } catch {
      // offline: ask next time
    } finally {
      checking.current = false;
    }
  }, [signedIn, id, role, pedCall, token]);

  useEffect(() => {
    const t = setTimeout(check, 1500);
    const onVisible = () => {
      if (document.visibilityState === 'visible') setTimeout(check, 1500);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(t);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [check]);

  if (!open || !id) return null;

  function choose(choice: 'give' | 'later' | 'never') {
    setOpen(false);
    if (!id) return;
    if (choice === 'never') updatePromptState(role, id, { never: true });
    else updatePromptState(role, id, { snoozeUntil: Date.now() + SNOOZE_MS });
    if (choice === 'give') router.push(href);
  }

  return (
    <div className="aa-backdrop aa-fb-backdrop" role="presentation" onClick={() => choose('later')}>
      <div className="aa-fb-modal" role="dialog" aria-modal="true" aria-labelledby="aa-fb-title" onClick={(e) => e.stopPropagation()}>
        <div className="aa-fb-icon">
          <Icon name="star" size={30} color={colors.goldBright} />
        </div>
        <div id="aa-fb-title" className="aa-fb-title">
          Give your feedback
        </div>
        <p className="aa-fb-body">
          {role === 'ped'
            ? 'How did the AURA Athletes app work for you as PED? It takes one minute and helps us improve it for the next meet.'
            : 'How did the AURA Athletes app work for you at the meet? It takes one minute and helps us improve it.'}
        </p>
        <button type="button" className="aa-btn gold" style={{ width: '100%' }} onClick={() => choose('give')}>
          <span>Give feedback</span>
        </button>
        <button type="button" className="aa-btn secondary" style={{ width: '100%' }} onClick={() => choose('later')}>
          <span>Ask me later</span>
        </button>
        <button type="button" className="aa-btn ghost" style={{ width: '100%', color: colors.muted }} onClick={() => choose('never')}>
          <span>Don&apos;t ask again</span>
        </button>
      </div>
    </div>
  );
}
