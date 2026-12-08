'use client';

import { useState, useTransition } from 'react';
import { submitMeetFeedbackAction } from '@/app/actions/feedback';
import { MEET_AREAS, MEET_DAYS, MEET_QUESTIONS, MEET_ROLES, SCALE, type MeetFeedbackInput, type MeetRole } from '@/lib/meet-feedback';

const EMPTY: MeetFeedbackInput = { name: '', college: '', usn: '', events: '', contact: '', role: '', days: [], ratings: {}, website: '' };

export default function MeetFeedbackForm({ colleges }: { colleges: string[] }) {
  const [f, setF] = useState<MeetFeedbackInput>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const set = <K extends keyof MeetFeedbackInput>(k: K, v: MeetFeedbackInput[K]) => setF((p) => ({ ...p, [k]: v }));

  function rate(key: string, n: number) {
    setF((p) => {
      const ratings = { ...p.ratings };
      // tapping the same box again clears the row ("did not apply to me")
      if (ratings[key] === n) delete ratings[key];
      else ratings[key] = n;
      return { ...p, ratings };
    });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await submitMeetFeedbackAction(f);
      if (r.ok) {
        setDone(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else setError(r.error || 'Could not send your feedback.');
    });
  }

  if (done) {
    return (
      <section className="info-card fb-done">
        <div className="fb-done-tick" aria-hidden>✓</div>
        <h2>Thank you for your feedback!</h2>
        <p>Your answers have reached the organising committee of Dr. ACS AURA 2026.</p>
        <button
          type="button"
          className="fb-secondary"
          onClick={() => {
            setF(EMPTY);
            setDone(false);
          }}
        >
          Fill another form
        </button>
      </section>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <section className="info-card">
        <h2>About you</h2>
        <div className="fb-grid">
          <label className="fb-field">
            <span>Name *</span>
            <input value={f.name} onChange={(e) => set('name', e.target.value)} maxLength={120} autoComplete="name" required />
          </label>
          <label className="fb-field">
            <span>College *</span>
            <input value={f.college} onChange={(e) => set('college', e.target.value)} maxLength={200} list="fb-colleges" required />
            <datalist id="fb-colleges">
              {colleges.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>
          <label className="fb-field">
            <span>VTU USN</span>
            <input value={f.usn} onChange={(e) => set('usn', e.target.value.toUpperCase())} maxLength={40} autoCapitalize="characters" />
          </label>
          <label className="fb-field">
            <span>Event(s) you took part in</span>
            <input value={f.events} onChange={(e) => set('events', e.target.value)} maxLength={300} placeholder="e.g. 100m, Long Jump" />
          </label>
          <label className="fb-field fb-wide">
            <span>Mobile / Email (optional)</span>
            <input value={f.contact} onChange={(e) => set('contact', e.target.value)} maxLength={120} />
          </label>
        </div>
        {/* honeypot */}
        <input className="fb-hp" tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set('website', e.target.value)} aria-hidden />

        <div className="fb-q">You are attending as (tick one) *</div>
        <div className="fb-choices">
          {MEET_ROLES.map((r) => (
            <label key={r.key} className={`fb-choice${f.role === r.key ? ' on' : ''}`}>
              <input type="radio" name="role" checked={f.role === r.key} onChange={() => set('role', r.key as MeetRole)} />
              {r.label}
            </label>
          ))}
        </div>

        <div className="fb-q">Days you attended (tick all that apply)</div>
        <div className="fb-choices fb-days">
          {MEET_DAYS.map((d) => {
            const on = f.days.includes(d.day);
            return (
              <label key={d.day} className={`fb-choice${on ? ' on' : ''}`}>
                <input type="checkbox" checked={on} onChange={() => set('days', on ? f.days.filter((x) => x !== d.day) : [...f.days, d.day])} />
                {d.label}
              </label>
            );
          })}
        </div>
      </section>

      <section className="info-card">
        <h2>Rate the meet</h2>
        <p className="fb-help">
          Tap one box per row: <b>5 = Excellent</b>, 4 = Very good, 3 = Good, 2 = Fair, <b>1 = Poor</b>. Leave a row blank if it did not apply to you
          (tap again to clear).
        </p>
        <div className="fb-rates">
          {MEET_AREAS.map((a) => (
            <div key={a.key} className={`fb-rate${a.key === 'overall' ? ' fb-overall' : ''}`}>
              <div className="fb-rate-label">{a.label}</div>
              <div className="fb-rate-boxes" role="radiogroup" aria-label={a.label}>
                {SCALE.map((s) => {
                  const on = f.ratings[a.key] === s.n;
                  return (
                    <button
                      key={s.n}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      aria-label={`${s.n} – ${s.label}`}
                      title={s.label}
                      className={`fb-box fb-box-${s.n}${on ? ' on' : ''}`}
                      onClick={() => rate(a.key, s.n)}
                    >
                      {s.n}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="info-card">
        <h2>Tell us more</h2>
        {MEET_QUESTIONS.map((q) => (
          <label key={q.key} className="fb-field fb-wide">
            <span>{q.label}</span>
            <textarea rows={3} maxLength={2000} value={(f as any)[q.key] || ''} onChange={(e) => set(q.key as any, e.target.value)} />
          </label>
        ))}
      </section>

      {error && <div className="fb-error" role="alert">{error}</div>}
      <button type="submit" className="fb-submit" disabled={pending}>
        {pending ? 'Sending…' : 'Send feedback'}
      </button>
      <p className="info-foot">Organised by Dr. ACS College of Engineering under Visvesvaraya Technological University, Belagavi.</p>
    </form>
  );
}
