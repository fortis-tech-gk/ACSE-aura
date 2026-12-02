'use client';

import { useMemo, useRef, useState } from 'react';
import { MAX_UPLOAD_DATA_URL_CHARS, shrinkImageToDataUrl } from '@/lib/compress-image';
import { BLOOD_GROUPS } from '@/lib/delegates';
import { TEAM_STAFF_ROLES, type CollegeOption } from '@/lib/team-staff';
import { submitTeamStaffAction } from '@/app/actions/team-staff';
import './team-staff.css';

export default function TeamStaffForm({ colleges }: { colleges: CollegeOption[] }) {
  const formRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [collegeQuery, setCollegeQuery] = useState('');
  const [collegeId, setCollegeId] = useState('');
  const [role, setRole] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ name: string; updated: boolean } | null>(null);

  const label = (c: CollegeOption) => `${c.name} (${c.code})`;
  const byLabel = useMemo(() => new Map(colleges.map((c) => [label(c).toUpperCase(), c.id])), [colleges]);

  function onCollegeInput(v: string) {
    setCollegeQuery(v);
    setCollegeId(byLabel.get(v.trim().toUpperCase()) || '');
  }

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setError(null);
    if (!file) return;
    if (!/^image\/(jpe?g|png|webp)$/i.test(file.type)) {
      setError('The photo must be a JPG, PNG or WebP image.');
      e.target.value = '';
      return;
    }
    setPhotoBusy(true);
    try {
      const data = await shrinkImageToDataUrl(file, 1000);
      if (data.length > MAX_UPLOAD_DATA_URL_CHARS) throw new Error('The photo is too large. Please choose a smaller one.');
      setPhoto(data);
    } catch (err: any) {
      setError(err?.message || 'This photo could not be opened. Please choose another.');
      setPhoto(null);
      e.target.value = '';
    } finally {
      setPhotoBusy(false);
    }
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!collegeId) return setError('Choose your college from the list.');
    if (!photo) return setError('Please add a passport-size photo.');
    const fd = new FormData(e.currentTarget);
    fd.set('collegeId', collegeId);
    fd.set('photoData', photo);
    setSending(true);
    const res = await submitTeamStaffAction(fd);
    setSending(false);
    if (!res.success) {
      setError(res.error || 'Your details could not be saved. Please try again.');
      return;
    }
    setDone({ name: String(fd.get('fullName') || '').trim(), updated: Boolean(res.updated) });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function another() {
    formRef.current?.reset();
    if (fileRef.current) fileRef.current.value = '';
    setPhoto(null);
    setRole('');
    setDone(null);
    setError(null);
    // Keep the college: the next person is usually from the same team
  }

  if (done) {
    return (
      <section className="info-card ts-done" role="status">
        <div className="ts-done-icon" aria-hidden>✓</div>
        <h2>{done.updated ? 'Details updated' : 'Details received'}</h2>
        <p>
          Thank you{done.name ? `, ${done.name}` : ''}. {done.updated ? 'Your earlier entry was replaced with these details.' : 'The meet office has your details.'}
        </p>
        <button type="button" className="ts-btn" onClick={another}>
          Add another person from {colleges.find((c) => c.id === collegeId)?.code || 'this college'}
        </button>
      </section>
    );
  }

  return (
    // method="post": a tap before the page's script has loaded must never put the details in the URL
    <form ref={formRef} method="post" className="info-card ts-form" onSubmit={onSubmit} noValidate>
      {error && (
        <div className="ts-error" role="alert">
          {error}
        </div>
      )}

      <label className="ts-field">
        <span>College</span>
        <input
          list="ts-colleges"
          value={collegeQuery}
          onChange={(e) => onCollegeInput(e.target.value)}
          placeholder="Type to search your college"
          autoComplete="off"
          required
          aria-invalid={collegeQuery !== '' && !collegeId}
        />
        <datalist id="ts-colleges">
          {colleges.map((c) => (
            <option key={c.id} value={label(c)} />
          ))}
        </datalist>
        {collegeQuery !== '' && !collegeId && <small className="ts-hint-bad">Pick your college from the list.</small>}
      </label>

      <label className="ts-field">
        <span>Full name</span>
        <input name="fullName" maxLength={80} autoComplete="name" required placeholder="As it should appear on the ID" />
      </label>

      <label className="ts-field">
        <span>Role</span>
        <select name="designation" value={role} onChange={(e) => setRole(e.target.value)} required>
          <option value="" disabled>
            Choose
          </option>
          {TEAM_STAFF_ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </label>

      {role === 'Other' && (
        <label className="ts-field">
          <span>Your role</span>
          <input name="designationOther" maxLength={60} required placeholder="e.g. Team Doctor, Warden" />
        </label>
      )}

      <div className="ts-row">
        <label className="ts-field">
          <span>Blood group</span>
          <select name="bloodGroup" defaultValue="" required>
            <option value="" disabled>
              Choose
            </option>
            {BLOOD_GROUPS.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </label>
        <label className="ts-field">
          <span>Contact number</span>
          <input name="phone" type="tel" inputMode="numeric" maxLength={14} autoComplete="tel" required placeholder="10-digit mobile" />
        </label>
      </div>

      <label className="ts-field">
        <span>Email</span>
        <input name="email" type="email" maxLength={120} autoComplete="email" required placeholder="name@example.com" />
      </label>

      <div className="ts-field">
        <span>Passport-size photo</span>
        <div className="ts-photo">
          <div className="ts-photo-box">{photo ? <img src={photo} alt="Your photo" /> : <span aria-hidden>👤</span>}</div>
          <div>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={onPhoto} aria-label="Passport-size photo" />
            <small>Face clearly visible, plain background. JPG, PNG or WebP.</small>
            {photoBusy && <small>Preparing photo…</small>}
          </div>
        </div>
      </div>

      {/* Bots fill this; people never see it */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="ts-hp" aria-hidden />

      <button type="submit" className="ts-btn" disabled={sending || photoBusy}>
        {sending ? 'Sending…' : 'Submit details'}
      </button>
      <p className="ts-note">Made a mistake? Submit again with the same name and college; the new details replace the old ones.</p>
    </form>
  );
}
