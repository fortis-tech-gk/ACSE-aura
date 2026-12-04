'use client';
import React, { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { usePedSession } from '@/lib/athlete-app/ped-session';
import { ApiError } from '@/lib/athlete-app/api';
import { BrandHero } from '../../_components/BrandHero';
import { Button, Card, ErrorBox, Muted } from '../../_components/ui';

export default function PedLoginScreen() {
  const { login } = usePedSession();
  const router = useRouter();
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passRef = useRef<HTMLInputElement>(null);

  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);
    if (!code.trim()) return setError('Enter your college code.');
    if (!password.trim()) return setError("Enter the Men's or the Women's password.");
    setLoading(true);
    try {
      await login(code.trim(), password.trim());
      router.replace('/athlete/ped');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <BrandHero app="ATHLETES" />
      <div className="aa-login-body">
        <Card className="aa-form">
          <form onSubmit={submit} style={{ display: 'contents' }}>
            <h2 className="aa-form-title">PED log in</h2>
            <Muted style={{ marginTop: -6 }}>
              Use the college code and password from the registration website. The Men&apos;s or the Women&apos;s password works — one login covers both squads.
            </Muted>

            <div>
              <label className="aa-field-label" htmlFor="aa-code">
                College code
              </label>
              <input
                id="aa-code"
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
              <label className="aa-field-label" htmlFor="aa-pass">
                Password (Men or Women)
              </label>
              <input
                id="aa-pass"
                ref={passRef}
                type="password"
                className="aa-field"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="current-password"
                enterKeyHint="go"
                placeholder="e.g. swift-falcon-84"
                style={{ fontSize: 18, fontWeight: 800, color: '#0f1e3d' }}
              />
            </div>

            {error && <ErrorBox>{error}</ErrorBox>}
            <button type="submit" hidden />
            <Button title="Log in" variant="gold" onPress={() => submit()} loading={loading} />
          </form>
        </Card>

        <Button title="I am an athlete" icon="back" variant="ghost" onPress={() => (window.history.length > 1 ? router.back() : router.replace('/athlete/login'))} />
      </div>
    </div>
  );
}
