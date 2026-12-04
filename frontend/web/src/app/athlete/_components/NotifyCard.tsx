'use client';
import React, { useEffect, useState } from 'react';
import { enablePush, isIos, isPushOn, pushSupport, type PushSupport } from '@/lib/athlete-app/push';
import { Button, Card, Icon, Muted, colors } from './ui';

/**
 * "Turn on notifications" — the website's stand-in for the app asking for notification
 * permission after login. On an iPhone, Safari can only send notifications once the page is on
 * the Home Screen, so it shows those steps first. Hidden once notifications are on.
 * `compact`: always show the current state (Settings) instead of hiding when on.
 */
export function NotifyCard({ token, path, compact = false, onChange }: { token: string | null; path?: string; compact?: boolean; onChange?: (on: boolean) => void }) {
  const [support, setSupport] = useState<PushSupport | null>(null);
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Browser capabilities are only known after mount
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupport(pushSupport());
    isPushOn(path).then(setOn);
  }, [path]);

  async function turnOn() {
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      const p = await enablePush(token, path);
      if (p === 'granted') {
        setOn(true);
        onChange?.(true);
      } else if (p === 'denied') {
        setError(isIos() ? 'Notifications are blocked. Open iPhone Settings → Notifications → AURA Athletes and allow them.' : 'Notifications are blocked for this site. Allow them in your browser settings (the lock icon next to the address).');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not turn on notifications.');
    } finally {
      setBusy(false);
    }
  }

  if (support === null || on === null) return null;
  if (on && !compact) return null;

  if (support === 'needs-home-screen') {
    return (
      <Card gap={10} style={{ borderColor: colors.gold }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <div className="aa-list-icon">
            <Icon name="bell" size={20} color={colors.goldDeep} />
          </div>
          <div style={{ flex: 1, fontSize: 16, fontWeight: 900, color: colors.navy }}>Get call room reminders on your iPhone</div>
        </div>
        <Muted>iPhone sends notifications only to apps on the Home Screen. Add AURA Athletes there once:</Muted>
        {[
          <>Tap the <b>Share</b> button in Safari (the square with an arrow).</>,
          <>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</>,
          <>Open <b>AURA Athletes</b> from your Home Screen, log in, and tap <b>Turn on notifications</b>.</>,
        ].map((t, i) => (
          <div key={i} className="aa-bullet">
            <span className="aa-num" style={{ width: 22, height: 22, lineHeight: '22px', fontSize: 12 }}>
              {i + 1}
            </span>
            <span className="aa-bullet-text">{t}</span>
          </div>
        ))}
        <Muted style={{ fontSize: 12.5 }}>Needs iOS 16.4 or newer. Your pass and QR work here in Safari too.</Muted>
      </Card>
    );
  }

  if (support === 'unsupported') {
    return compact ? (
      <Card>
        <Muted>This browser cannot show notifications. Open this page in Chrome or Safari (on iPhone: add it to the Home Screen) to get call room reminders.</Muted>
      </Card>
    ) : null;
  }

  return (
    <Card gap={10} style={compact ? undefined : { borderColor: colors.gold }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <div className="aa-list-icon">
          <Icon name="bell" size={20} color={on ? colors.green : colors.goldDeep} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 16, fontWeight: 900, color: colors.navy }}>{on ? 'Notifications are on' : 'Turn on notifications'}</div>
          <Muted style={{ fontSize: 13 }}>Call room reminders 30, 10 and 5 min before, call room open, delays and schedule changes.</Muted>
        </div>
      </div>
      {!on ? <Button title="Turn on notifications" icon="bell" variant="gold" onPress={turnOn} loading={busy} /> : null}
      {error ? <Muted style={{ color: colors.red }}>{error}</Muted> : null}
    </Card>
  );
}
