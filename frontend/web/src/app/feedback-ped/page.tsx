'use client';
import React, { useRef, useState } from 'react';
import { usePedSession } from '@/lib/athlete-app/ped-session';
import { ApiError } from '@/lib/athlete-app/api';
import { AppFeedbackForm } from '../athlete/_components/AppFeedbackForm';
import { AppHeader, Button, Card, ErrorBox, Loading, Muted, Screen } from '../athlete/_components/ui';

/**
 * /feedback-ped — PEDs who do not have the app give the ACS AURA x Fortis app feedback here
 * (migration 0090). College code + the Men's or Women's password, the same login as the app;
 * one answer per college, sending again updates it.
 */
export default function FeedbackPedPage() {
  const { status, info, login } = usePedSession();
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passRef = useRef<HTMLInputElement>(null);

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);
    if (!code.trim()) return setError('Enter your college code.');
    if (!password.trim()) return setError("Enter the Men's or the Women's password.");
    setBusy(true);
    try {
      await login(code.trim(), password.trim());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const header = (
    <AppHeader
      eyebrow="ACS AURA × Fortis"
      title="PED App Feedback"
      subtitle={status === 'signedIn' && info ? `${info.college.name} (${info.college.code})` : 'For college Physical Education Directors'}
    />
  );

  if (status === 'loading') return <Loading />;
  if (status === 'signedIn') {
    return (
      <Screen header={header}>
        <AppFeedbackForm role="ped" />
      </Screen>
    );
  }

  return (
    <Screen header={header}>
      <Card className="aa-form">
        <form onSubmit={submit} style={{ display: 'contents' }}>
          <h2 className="aa-form-title">Log in to give feedback</h2>
          <Muted style={{ marginTop: -6 }}>
            Use the college code and password from the registration website (the Men&apos;s or the Women&apos;s password). It is the same login as
            the PED screens of the AURA Athletes app.
          </Muted>
          <div>
            <label className="aa-field-label" htmlFor="fb-code">
              College code
            </label>
            <input
              id="fb-code"
              className="aa-field"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))}
              autoCapitalize="characters"
              autoCorrect="off"
              autoComplete="username"
              enterKeyHint="next"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  passRef.current?.focus();
                }
              }}
              placeholder="e.g. ACSCE"
              style={{ fontSize: 18, fontWeight: 800, color: '#0f1e3d' }}
            />
          </div>
          <div>
            <label className="aa-field-label" htmlFor="fb-pass">
              Password (Men or Women)
            </label>
            <input
              id="fb-pass"
              ref={passRef}
              type="password"
              className="aa-field"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="current-password"
              enterKeyHint="go"
              style={{ fontSize: 18, fontWeight: 800, color: '#0f1e3d' }}
            />
          </div>
          {error && <ErrorBox>{error}</ErrorBox>}
          <button type="submit" hidden />
          <Button title="Log in" variant="gold" onPress={() => submit()} loading={busy} />
        </form>
      </Card>
    </Screen>
  );
}
