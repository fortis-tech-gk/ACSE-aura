'use client';
import React, { useState } from 'react';
import { useAthleteSession } from '@/lib/athlete-app/session';
import { usePedSession } from '@/lib/athlete-app/ped-session';
import { MARCH_PAST, marchPastFor } from '@/lib/athlete-app/march-past';
import { AppHeader, Card, Icon, Muted, Screen, colors } from '../_components/ui';

/**
 * March Past order of the colleges (docs/March Past Order.docx), with the signed-in college
 * (athlete or PED) shown on top and highlighted. Website copy of frontend/mobile/src/app/march-past.tsx.
 * Opened from More and the PED page; needs no login.
 */
export default function MarchPastPage() {
  const { me } = useAthleteSession();
  const { info } = usePedSession();
  const mine = marchPastFor(info?.college.code || me?.athlete.college?.code);
  const [q, setQ] = useState('');
  const needle = q.trim().toLowerCase();
  const list = needle
    ? MARCH_PAST.filter((m) => m.name.toLowerCase().includes(needle) || m.code.toLowerCase().includes(needle) || String(m.no) === needle)
    : MARCH_PAST;

  return (
    <Screen header={<AppHeader back eyebrow="Dr. ACS AURA 2026" title="March Past Order" subtitle={`${MARCH_PAST.length} colleges · opening ceremony`} />}>
      {mine ? (
        <Card gap={4} style={{ background: colors.navy, border: 'none' }}>
          <div style={{ fontSize: 12, fontWeight: 900, color: colors.goldBright, letterSpacing: 1, textTransform: 'uppercase' }}>Your college marches</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <span style={{ fontSize: 40, fontWeight: 900, color: '#fff', lineHeight: 1 }}>#{mine.no}</span>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 15, fontWeight: 800, color: '#fff' }}>{mine.name}</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#c9d2e6' }}>
                {mine.no === 1 ? 'First in the march past' : `After ${MARCH_PAST[mine.no - 2].name}`}
              </div>
            </div>
          </div>
        </Card>
      ) : null}

      <input
        className="aa-field"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search college name, code or number"
        aria-label="Search colleges"
        autoCorrect="off"
        enterKeyHint="search"
      />

      {list.length === 0 ? <Muted style={{ fontSize: 13 }}>No college matches “{q.trim()}”.</Muted> : null}

      <Card className="flush">
        {list.map((m, i) => {
          const isMine = mine?.no === m.no;
          return (
            <div
              key={m.no}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '10px 14px',
                borderTop: i ? `1px solid ${colors.border}` : 'none',
                background: isMine ? colors.goldSoft : undefined,
              }}
            >
              <span style={{ width: 36, flexShrink: 0, textAlign: 'right', fontSize: 15, fontWeight: 900, color: colors.navy }}>{m.no}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14.5, fontWeight: isMine ? 900 : 700, color: colors.text }}>{m.name}</div>
                <div style={{ fontSize: 12, fontWeight: 700, color: colors.muted }}>{m.code}</div>
              </div>
              {isMine ? <Icon name="check" size={18} color={colors.goldDeep} /> : null}
            </div>
          );
        })}
      </Card>
    </Screen>
  );
}
