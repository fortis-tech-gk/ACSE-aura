'use client';
import React, { useEffect, useState } from 'react';
import { useAthleteSession } from '@/lib/athlete-app/session';
import { usePedSession } from '@/lib/athlete-app/ped-session';
import { api } from '@/lib/athlete-app/api';
import { submitPublicPedFeedbackAction } from '@/app/actions/ped-feedback-public';
import { FEEDBACK_QUESTIONS, PED_SUPPORT_QUESTIONS, WOULD_USE, updatePromptState, type AppFeedback, type FeedbackRole } from '@/lib/athlete-app/app-feedback';
import { Button, Card, ErrorBox, Icon, Muted, SectionLabel, colors } from './ui';
import { FortisContact } from '@/components/FortisContact';

function Stars({ value, onChange, label }: { value?: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="aa-stars" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => onChange(n)}>
          <Icon name="star" size={30} color={value && n <= value ? colors.gold : '#d9d2c1'} />
        </button>
      ))}
    </div>
  );
}

/**
 * ACS AURA x Fortis app feedback form (migration 0090), shared by /athlete/feedback and
 * /feedback-ped. `role` decides which login answers and which questions are asked.
 * `publicCollegeId` (/feedback-ped, no login): a PED answer for that college, saved by the website.
 */
export function AppFeedbackForm({ role, publicCollegeId }: { role: FeedbackRole; publicCollegeId?: string }) {
  const athlete = useAthleteSession();
  const ped = usePedSession();
  const id = publicCollegeId || (role === 'ped' ? ped.info?.college.id : athlete.me?.athlete.id);
  const path = role === 'ped' ? '/ped/feedback' : '/athlete/feedback';
  const pedCall = ped.call;
  const token = athlete.token;

  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [wouldUse, setWouldUse] = useState<AppFeedback['would_use']>(null);
  const [liked, setLiked] = useState('');
  const [improve, setImprove] = useState('');
  const [loading, setLoading] = useState(!publicCollegeId);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [edit, setEdit] = useState(false);

  useEffect(() => {
    // No login: an earlier answer of the college is not shown to whoever opens the page
    if (publicCollegeId) return;
    let live = true;
    const get = role === 'ped' ? pedCall<{ feedback: AppFeedback | null }>(path) : api<{ feedback: AppFeedback | null }>(path, { token });
    get
      .then((r) => {
        if (!live || !r.feedback) return;
        setRatings(r.feedback.ratings || {});
        setWouldUse(r.feedback.would_use);
        setLiked(r.feedback.liked || '');
        setImprove(r.feedback.improve || '');
        setEdit(true);
      })
      .catch(() => {})
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [role, path, pedCall, token, publicCollegeId]);

  async function send() {
    setError(null);
    if (!ratings.overall) {
      setError('Please give the app an overall rating (tap the stars at the top).');
      return;
    }
    setSending(true);
    try {
      const body = { ratings, wouldUse, liked, improve, platform: 'web' };
      if (publicCollegeId) {
        const r = await submitPublicPedFeedbackAction(publicCollegeId, body);
        if (!r.success) throw new Error(r.error || 'Could not send. Please try again.');
      } else if (role === 'ped') await pedCall(path, { method: 'POST', body });
      else await api(path, { method: 'POST', body, token });
      if (id) updatePromptState(role, id, { submitted: true });
      setDone(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e: any) {
      setError(e?.message || 'Could not send. Please try again.');
    } finally {
      setSending(false);
    }
  }

  const rateRow = (q: { key: string; label: string }) => (
          <div key={q.key} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ fontSize: 14.5, fontWeight: 700, color: colors.text }}>{q.label}</div>
            <Stars
              label={q.label}
              value={ratings[q.key]}
              onChange={(n) =>
                setRatings((r) => {
                  const next = { ...r };
                  if (next[q.key] === n) delete next[q.key];
                  else next[q.key] = n;
                  return next;
                })
              }
            />
          </div>
  );

  if (done) {
    return (
      <>
        <Card style={{ alignItems: 'center', textAlign: 'center', padding: '28px 16px' }} gap={10}>
          <div className="aa-fb-tick">
            <Icon name="check" size={30} color={colors.green} />
          </div>
          <div style={{ fontSize: 19, fontWeight: 900, color: colors.navy }}>Thank you for your feedback!</div>
          <Muted>It helps the Fortis team make the app better for the next meet.</Muted>
        </Card>
        <Card gap={10}>
          <div className="aa-fb-q">Tell us how the meet went</div>
          <Muted>Our meet feedback form covers the track, call room, food, stay and more.</Muted>
          <Button title="Open the meet feedback form" icon="rules" variant="gold" href="/feedback" />
        </Card>
        <FortisContact />
      </>
    );
  }

  return (
    <>
      {loading ? <div className="aa-spinner" style={{ margin: '12px auto' }} /> : null}
      {edit ? (
        <div className="aa-fb-note">
          <Icon name="info" size={18} color={colors.blue} />
          <span>You already sent feedback. Change anything and send again to update it.</span>
        </div>
      ) : null}

      <Card gap={6} style={{ alignItems: 'center', textAlign: 'center' }}>
        <div className="aa-fb-q">How would you rate the AURA Athletes app overall?</div>
        <Stars label="Overall" value={ratings.overall} onChange={(n) => setRatings((r) => ({ ...r, overall: n }))} />
        <Muted style={{ fontSize: 12 }}>1 = Poor · 5 = Excellent</Muted>
      </Card>

      <SectionLabel>Rate each part (skip what you did not use)</SectionLabel>
      <Card gap={14}>
        {FEEDBACK_QUESTIONS[role].map((q) => rateRow(q))}
      </Card>

      {publicCollegeId ? (
        <>
          <SectionLabel>Registration, event information and tech support</SectionLabel>
          <Card gap={14}>{PED_SUPPORT_QUESTIONS.map((q) => rateRow(q))}</Card>
        </>
      ) : null}

      <Card gap={10}>
        <div className="aa-fb-q">Would you like to use this app at the next meet?</div>
        <div style={{ display: 'flex', gap: 8 }}>
          {WOULD_USE.map((w) => {
            const on = wouldUse === w.key;
            return (
              <button key={w.key} type="button" role="radio" aria-checked={on} className={`aa-fb-chip${on ? ' on' : ''}`} onClick={() => setWouldUse(on ? null : w.key)}>
                {w.label}
              </button>
            );
          })}
        </div>
      </Card>
      <Card gap={8}>
        <label className="aa-fb-q" htmlFor="aa-fb-liked">
          What did you like most?
        </label>
        <textarea id="aa-fb-liked" className="aa-field aa-fb-text" value={liked} onChange={(e) => setLiked(e.target.value)} maxLength={2000} placeholder="Optional" />
        <label className="aa-fb-q" htmlFor="aa-fb-improve" style={{ marginTop: 6 }}>
          What should we improve or add?
        </label>
        <textarea id="aa-fb-improve" className="aa-field aa-fb-text" value={improve} onChange={(e) => setImprove(e.target.value)} maxLength={2000} placeholder="Optional" />
      </Card>

      {error && <ErrorBox>{error}</ErrorBox>}
      <Button title={edit ? 'Update feedback' : 'Send feedback'} icon="check" variant="gold" loading={sending} onPress={send} />
      <FortisContact />
    </>
  );
}
