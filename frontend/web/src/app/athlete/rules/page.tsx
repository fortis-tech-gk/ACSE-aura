'use client';
import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAthleteSession } from '@/lib/athlete-app/session';
import { RULES } from '@/lib/athlete-app/meet-info';
import { acceptRules } from '@/lib/athlete-app/misc';
import { AppHeader, Button, Card, Icon, Muted, Screen, colors } from '../_components/ui';

/**
 * Rules, regulations & code of conduct (from the official meet instructions).
 * `?first=1`: shown once after login — no Back, ends with "I have read and agree".
 * Otherwise opened from More, read-only.
 */
function Rules() {
  const gate = useSearchParams().get('first') === '1';
  const { status } = useAthleteSession();
  const router = useRouter();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (gate && status === 'signedOut') router.replace('/athlete/login');
  }, [gate, status, router]);

  function agree() {
    setSaving(true);
    acceptRules();
    // Full load so the tabs read the new acceptance
    window.location.replace('/athlete/pass');
  }

  return (
    <Screen
      header={
        <AppHeader back={gate ? undefined : 'More'} eyebrow="Dr. ACS AURA 2026" title="Rules & Code of Conduct" subtitle={gate ? 'Please read before you continue' : 'Official meet instructions'} />
      }
    >
      {gate ? (
        <Card style={{ display: 'flex', gap: 12, alignItems: 'flex-start', background: colors.goldSoft, borderColor: colors.goldSoft }}>
          <Icon name="rules" size={22} color={colors.goldDeep} />
          <span style={{ flex: 1, fontSize: 14, lineHeight: '20px', fontWeight: 600 }}>
            Welcome! These are the rules every athlete agrees to follow during the meet. You can read them again any time from More → Rules.
          </span>
        </Card>
      ) : null}

      {RULES.map((sec, i) => (
        <Card key={sec.title} gap={10}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="aa-num">{i + 1}</span>
            <span style={{ flex: 1, fontSize: 17, fontWeight: 900, color: colors.navy }}>{sec.title}</span>
          </div>
          {sec.items.map((t) => (
            <div key={t} className="aa-bullet">
              <div className="aa-dot" />
              <span className="aa-bullet-text">{t}</span>
            </div>
          ))}
        </Card>
      ))}

      <Card className="aa-note">
        <Icon name="support" size={20} color={colors.blue} />
        <span style={{ flex: 1 }}>
          Problem with this app? Report it to the technical team:{' '}
          <Link href="/athlete/help" className="aa-link">
            Technical Help
          </Link>
          .
        </span>
      </Card>

      {gate ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <Button title="I have read and agree" icon="check" variant="gold" onPress={agree} loading={saving} />
          <Muted style={{ textAlign: 'center', fontSize: 12.5 }}>Breaking these rules may lead to action by the Organising Committee.</Muted>
        </div>
      ) : null}
    </Screen>
  );
}

export default function RulesScreen() {
  return (
    <Suspense>
      <Rules />
    </Suspense>
  );
}
