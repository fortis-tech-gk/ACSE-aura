'use client';
import React from 'react';
import Link from 'next/link';
import { useAthleteSession } from '@/lib/athlete-app/session';
import { MEET_CONTACTS, PRIMARY_TECH_CONTACT, TECH_TEAM } from '@/lib/athlete-app/meet-info';
import { whatsAppHref } from '@/lib/athlete-app/misc';
import { ContactRow } from '../_components/ContactRow';
import { AppHeader, Button, Card, Icon, Muted, Screen, SectionLabel, colors } from '../_components/ui';

const PROBLEMS = [
  'Cannot log in, or the app logs you out',
  'Wrong name, photo, college or events on your pass',
  'QR not scanning at the food counter, hostel or call room',
  'Schedule, call room time or results look wrong',
  'Reminders or notifications not arriving',
];

/** Technical assistance: who to tell about app problems. Open to everyone, logged in or not. */
export default function HelpScreen() {
  const { me } = useAthleteSession();
  const a = me?.athlete;
  const primary = PRIMARY_TECH_CONTACT;
  // Pre-filled WhatsApp message, so the tech team can look the athlete up straight away
  const message = a
    ? `AURA Athletes app issue (website)\nName: ${a.name}\nBib: ${a.bibNumber ?? '-'}\nCollege: ${a.college?.name ?? '-'}\nProblem: `
    : 'AURA Athletes app issue (website)\nName:\nBib:\nCollege:\nProblem: ';

  return (
    <Screen header={<AppHeader back eyebrow="AURA Athletes" title="Technical Help" subtitle="Something wrong with the app? Tell us." />}>
      <Card gap={10}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="aa-list-icon" style={{ background: colors.navy }}>
            <Icon name="support" size={22} color={colors.goldBright} />
          </div>
          <span style={{ flex: 1, fontSize: 16, fontWeight: 900, color: colors.navy }}>Report any app problem to the technical team</span>
        </div>
        {PROBLEMS.map((p) => (
          <div key={p} className="aa-bullet">
            <div className="aa-dot" />
            <span className="aa-bullet-text">{p}</span>
          </div>
        ))}
        <Muted style={{ fontSize: 13 }}>Send your name, bib number, college and a screenshot of the problem on WhatsApp, or call.</Muted>
        {primary ? <Button title={`WhatsApp ${primary.name.split(' ')[0] || 'the tech team'}`} icon="chat" variant="gold" href={whatsAppHref(primary.phone, message)} external /> : null}
      </Card>

      <SectionLabel>Technical team</SectionLabel>
      <Card className="flush">
        {TECH_TEAM.map((c, i) => (
          <div key={c.role}>
            {i > 0 ? <div className="aa-divider" style={{ marginLeft: 16 }} /> : null}
            <ContactRow contact={c} whatsapp whatsappText={message} />
          </div>
        ))}
      </Card>

      <Card className="aa-note">
        <Icon name="info" size={20} color={colors.blue} />
        <span style={{ flex: 1 }}>
          To change your events, a reserve or relay runners, contact your college PED. For an injury or health problem use{' '}
          <Link href="/athlete/emergency" className="aa-link">
            Emergency
          </Link>
          .
        </span>
      </Card>

      <SectionLabel>Meet helpdesk & committees</SectionLabel>
      <Card className="flush">
        {MEET_CONTACTS.map((c, i) => (
          <div key={`${c.role}-${c.name}`}>
            {i > 0 ? <div className="aa-divider" style={{ marginLeft: 16 }} /> : null}
            <ContactRow contact={c} />
          </div>
        ))}
      </Card>
    </Screen>
  );
}
