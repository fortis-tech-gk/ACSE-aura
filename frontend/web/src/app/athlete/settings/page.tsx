'use client';
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAthleteSession } from '@/lib/athlete-app/session';
import { REMINDER_OFFSETS_MIN } from '@/lib/athlete-app/config';
import { confirmDialog, isRemindable } from '@/lib/athlete-app/misc';
import { getNotificationPermission, isPushOn, pushSupport, unregisterPushToken, type PermissionState } from '@/lib/athlete-app/push';
import { AppHeader, Button, Card, Muted, Pill, Screen, SectionLabel, colors, useNow, useRequireAthlete } from '../_components/ui';
import { NotifyCard } from '../_components/NotifyCard';

export default function SettingsScreen() {
  const { status, me, token, logout, refresh, refreshing, lastSyncedAt } = useAthleteSession();
  const router = useRouter();
  useRequireAthlete(status);
  const [on, setOn] = useState<boolean | null>(null);
  const [perm, setPerm] = useState<PermissionState | null>(null);
  const [key, setKey] = useState(0);
  const [supported, setSupported] = useState(false);
  const now = useNow();

  useEffect(() => {
    const load = () => {
      setSupported(pushSupport() === 'supported');
      isPushOn().then(setOn);
      setPerm(getNotificationPermission());
    };
    load();
    // Permission can be changed in the browser / iPhone settings: re-check when the athlete comes back
    const onVisible = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [key]);

  async function turnOff() {
    if (!token) return;
    if (!confirmDialog('Turn off notifications?', 'You will stop getting call room reminders and alerts on this device.')) return;
    await unregisterPushToken(token);
    setKey((k) => k + 1);
  }

  async function confirmLogout() {
    if (!confirmDialog('Log out?', 'Your reminders on this device will stop.')) return;
    await logout();
    router.replace('/athlete/login');
  }

  const synced = lastSyncedAt ? new Date(lastSyncedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'never';
  const upcoming = (me?.schedule || []).filter(isRemindable).reduce((n, e) => n + REMINDER_OFFSETS_MIN.filter((o) => new Date(e.callRoomAt!).getTime() - o * 60000 > now).length, 0);

  return (
    <Screen header={<AppHeader back="More" eyebrow="AURA Athletes" title="Settings" />}>
      <SectionLabel>Reminders</SectionLabel>

      <NotifyCard key={key} token={token} compact onChange={() => setKey((k) => k + 1)} />

      {supported && (
        <Card gap={12}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 16, fontWeight: 900, color: colors.navy }}>Call room reminders</div>
              <Muted>{REMINDER_OFFSETS_MIN.join(', ')} minutes before each call room time</Muted>
            </div>
            <Pill label={on ? 'On' : 'Off'} tone={on ? 'green' : 'amber'} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ flex: 1, fontSize: 16, fontWeight: 900, color: colors.navy }}>Notifications</div>
            <Pill label={perm === 'granted' ? 'Allowed' : perm === 'denied' ? 'Blocked' : 'Not allowed yet'} tone={perm === 'granted' ? 'green' : 'red'} />
          </div>
          <Muted>
            {on
              ? `${upcoming} reminder${upcoming === 1 ? '' : 's'} to come for your events, sent to this device by the AURA server (it needs internet).`
              : 'Turn on notifications above to get reminders on this device.'}
          </Muted>
          {on ? <Button title="Turn off notifications" variant="secondary" onPress={turnOff} /> : null}
        </Card>
      )}

      <SectionLabel>Data</SectionLabel>
      <Card gap={10}>
        <Muted>Last updated at {synced}. Your pass and schedule are saved on this device and open without internet.</Muted>
        <Button title="Refresh now" icon="refresh" variant="secondary" loading={refreshing} onPress={refresh} />
      </Card>

      <SectionLabel>Account</SectionLabel>
      <Card gap={10}>
        <Muted>
          Logged in as {me?.athlete.name} (bib {me?.athlete.bibNumber ?? '—'})
        </Muted>
        <Button title="Log out" icon="logout" variant="danger" onPress={confirmLogout} />
      </Card>

      <Muted style={{ textAlign: 'center', fontSize: 12 }}>AURA Athletes (web) · Dr. ACS College of Engineering, Bengaluru</Muted>

      <SectionLabel>App</SectionLabel>
      <Card gap={10}>
        <div style={{ fontSize: 16, fontWeight: 900, color: colors.navy }}>App updates</div>
        <Muted>The web app updates itself. If something looks out of date, reload it.</Muted>
        <Button title="Reload the app" icon="refresh" variant="secondary" onPress={() => window.location.reload()} />
      </Card>
    </Screen>
  );
}
