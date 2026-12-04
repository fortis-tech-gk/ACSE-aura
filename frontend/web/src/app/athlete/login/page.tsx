'use client';
import React, { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAthleteSession } from '@/lib/athlete-app/session';
import { ApiError } from '@/lib/athlete-app/api';
import { VENUE_DIRECTIONS_URL } from '@/lib/athlete-app/misc';
import { toIsoDate } from '@/lib/athlete-app/format';
import { BrandHero } from '../_components/BrandHero';
import { Button, Card, ErrorBox, Muted } from '../_components/ui';

export default function LoginScreen() {
  const { login } = useAthleteSession();
  const router = useRouter();
  const [bib, setBib] = useState('');
  const [dd, setDd] = useState('');
  const [mm, setMm] = useState('');
  const [yyyy, setYyyy] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mmRef = useRef<HTMLInputElement>(null);
  const yyyyRef = useRef<HTMLInputElement>(null);
  const ddRef = useRef<HTMLInputElement>(null);

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);
    if (!/^\d{1,5}$/.test(bib.trim())) return setError('Enter your bib number (digits only).');
    const dob = toIsoDate(dd, mm, yyyy);
    if (!dob) return setError('Enter your date of birth as DD / MM / YYYY.');
    setLoading(true);
    try {
      await login({ bib: bib.trim(), dob });
      router.replace('/athlete/pass');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  const digits = (v: string) => v.replace(/\D/g, '');

  return (
    <div>
      <BrandHero app="ATHLETES" />
      <div className="aa-login-body">
        <Card className="aa-form">
          <form onSubmit={submit} style={{ display: 'contents' }}>
            <h2 className="aa-form-title">Sign in</h2>
            <Muted style={{ marginTop: -6 }}>Your bib number is printed on your ID card.</Muted>

            <div>
              <label className="aa-field-label" htmlFor="aa-bib">
                Bib number
              </label>
              <input
                id="aa-bib"
                className="aa-field"
                value={bib}
                onChange={(e) => setBib(digits(e.target.value).slice(0, 5))}
                inputMode="numeric"
                autoComplete="off"
                enterKeyHint="next"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    ddRef.current?.focus();
                  }
                }}
                placeholder="e.g. 105"
                maxLength={5}
                style={{ fontSize: 26, fontWeight: 900, letterSpacing: 3, color: '#0f1e3d' }}
              />
            </div>

            <div>
              <label className="aa-field-label" htmlFor="aa-dd">
                Date of birth (as per SSLC)
              </label>
              <div className="aa-dob-row">
                <input
                  id="aa-dd"
                  ref={ddRef}
                  aria-label="Day of birth"
                  className="aa-field aa-dob-box"
                  value={dd}
                  onChange={(e) => {
                    // Extra digits (fast typing, a pasted "11082004") spill into month and year
                    const all = digits(e.target.value);
                    setDd(all.slice(0, 2));
                    if (all.length > 2) {
                      setMm(all.slice(2, 4));
                      if (all.length > 4) setYyyy(all.slice(4, 8));
                      (all.length > 4 ? yyyyRef : mmRef).current?.focus();
                    } else if (all.length === 2) mmRef.current?.focus();
                  }}
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="DD"
                  maxLength={8}
                />
                <span style={{ fontSize: 20, color: '#6b7280' }}>/</span>
                <input
                  ref={mmRef}
                  aria-label="Month of birth"
                  className="aa-field aa-dob-box"
                  value={mm}
                  onChange={(e) => {
                    const all = digits(e.target.value);
                    setMm(all.slice(0, 2));
                    if (all.length > 2) setYyyy(all.slice(2, 6));
                    if (all.length >= 2) yyyyRef.current?.focus();
                  }}
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="MM"
                  maxLength={6}
                />
                <span style={{ fontSize: 20, color: '#6b7280' }}>/</span>
                <input
                  ref={yyyyRef}
                  aria-label="Year of birth"
                  className="aa-field aa-dob-box"
                  value={yyyy}
                  onChange={(e) => setYyyy(digits(e.target.value).slice(0, 4))}
                  inputMode="numeric"
                  autoComplete="off"
                  enterKeyHint="go"
                  placeholder="YYYY"
                  maxLength={4}
                  style={{ flex: 1.6 }}
                />
              </div>
            </div>

            {error && <ErrorBox>{error}</ErrorBox>}

            <button type="submit" hidden />
            <Button title="Log in" variant="gold" onPress={() => submit()} loading={loading} />

            <div className="aa-or">or</div>

            <Button title="Scan the QR on my ID card" icon="qr" variant="secondary" href="/athlete/scan" />
          </form>
        </Card>

        <Card style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 900, color: '#0f1e3d' }}>College PED?</div>
            <Muted style={{ fontSize: 13 }}>Call room attendance, reserves, relay runners and results for your college.</Muted>
          </div>
          <Button title="Log in as PED" icon="person" variant="secondary" href="/athlete/ped/login" />
        </Card>

        <Button title="Directions to the venue" icon="location" variant="ghost" href={VENUE_DIRECTIONS_URL} external />
        <Button title="Trouble logging in? Technical help" icon="support" variant="ghost" href="/athlete/help" />

        <Muted style={{ textAlign: 'center', fontSize: 12.5 }}>If your date of birth is not accepted, ask your college PED to check it on the registration portal.</Muted>
      </div>
    </div>
  );
}
