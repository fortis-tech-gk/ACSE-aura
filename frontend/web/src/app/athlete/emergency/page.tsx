'use client';
import React from 'react';
import { useAthleteSession } from '@/lib/athlete-app/session';
import { MEDICAL_CONTACT, SECURITY_CONTACT } from '@/lib/athlete-app/meet-info';
import { VENUE, telHref } from '@/lib/athlete-app/misc';
import { ContactRow } from '../_components/ContactRow';
import { AppHeader, Card, Icon, Muted, Screen, SectionLabel, colors } from '../_components/ui';

const CALL_108_SIGNS = 'Unconscious or fainted · trouble breathing · chest pain · head or neck injury · heavy bleeding · fits / seizure · suspected fracture · collapse from heat';

/** Report an injury or health issue: one big "Call 108" button, then the meet's medical contacts. */
export default function EmergencyScreen() {
  const { me } = useAthleteSession();
  const a = me?.athlete;

  return (
    <Screen header={<AppHeader back eyebrow="Health & Safety" title="Injury or Health Issue" subtitle="Get help fast — for yourself or someone near you." />}>
      <a href={telHref('108')} aria-label="Call 108 ambulance" className="aa-sos" style={{ padding: 20, gap: 16, borderRadius: 20, borderBottomWidth: 4 }}>
        <div className="aa-sos-icon" style={{ width: 60, height: 60, borderRadius: 30 }}>
          <Icon name="phone" size={30} color={colors.red} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 30, fontWeight: 900, letterSpacing: 0.5 }}>Call 108</div>
          <div style={{ color: '#ffe3e0', fontSize: 14, fontWeight: 700, marginTop: 2 }}>Free ambulance · medical emergency</div>
        </div>
      </a>

      <Card gap={8}>
        <div style={{ fontSize: 15, fontWeight: 900, color: colors.navy }}>Call 108 right away if someone is:</div>
        <Muted>{CALL_108_SIGNS}</Muted>
        <div style={{ fontSize: 15, fontWeight: 900, color: colors.navy, marginTop: 6 }}>Tell them</div>
        <div style={{ fontSize: 14, lineHeight: '20px', fontWeight: 600 }}>
          Location: {VENUE.name}, {VENUE.address}
        </div>
        {a ? (
          <div style={{ fontSize: 14, lineHeight: '20px', fontWeight: 600, whiteSpace: 'pre-line' }}>
            Athlete: {a.name}
            {a.bibNumber ? ` · Bib ${a.bibNumber}` : ''}
            {a.bloodGroup ? ` · Blood group ${a.bloodGroup}` : ''}
            {a.college ? `\n${a.college.name}` : ''}
          </div>
        ) : null}
        <Muted style={{ fontSize: 13 }}>Then inform the medical team below and your college PED / team manager.</Muted>
      </Card>

      <SectionLabel>Injury or feeling unwell at the venue</SectionLabel>
      <Card gap={10}>
        {[
          'Stop competing or training. Do not continue on an injury.',
          'Go to the first-aid / medical post at the ground, or ask any technical official or volunteer to call the medical team.',
          'Call the Medical / First Aid Committee (below) and tell them where you are.',
          'Inform your college PED / team manager, and the call room if you will miss your event.',
        ].map((t, i) => (
          <div key={t} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <span className="aa-num" style={{ width: 24, height: 24, lineHeight: '24px', background: colors.goldSoft, color: colors.goldDeep }}>
              {i + 1}
            </span>
            <span className="aa-bullet-text">{t}</span>
          </div>
        ))}
      </Card>

      <Card className="flush">
        <ContactRow contact={MEDICAL_CONTACT} />
        <div className="aa-divider" style={{ marginLeft: 16 }} />
        <ContactRow contact={SECURITY_CONTACT} />
        <div className="aa-divider" style={{ marginLeft: 16 }} />
        <ContactRow contact={{ role: 'Police · all emergencies', name: 'Emergency 112', phone: '112' }} />
      </Card>
    </Screen>
  );
}
