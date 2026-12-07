'use client';
import React, { useState } from 'react';
import { useCachedFetch } from '@/lib/athlete-app/hooks';
import {
  MQS,
  OOE_CALL_ROOM_NOTE,
  OOE_FIELD_RULES,
  OOE_NOTES,
  ORDER_OF_EVENTS,
  RECORD_EVENTS,
  recordEventName,
  recordHolder,
  type RecordsResponse,
} from '@/lib/athlete-app/order-of-events';
import { AppHeader, Card, Icon, Muted, OfflineBanner, Screen, SectionLabel, Segmented, colors } from '../_components/ui';

/**
 * Order of Events (as printed) + the AIU MQS, VTU record and national record of every event.
 * Website copy of frontend/mobile/src/app/order-of-events.tsx. Opened from More and the PED page; needs no login.
 */
type Tab = 'd1' | 'd2' | 'd3' | 'd4' | 'records';
const TABS: { key: Tab; label: string }[] = [
  { key: 'd1', label: 'Day 1' },
  { key: 'd2', label: 'Day 2' },
  { key: 'd3', label: 'Day 3' },
  { key: 'd4', label: 'Day 4' },
  { key: 'records', label: 'Records' },
];

/** Today's day of the meet (7–10 Dec, India time), else Day 1 */
function todayTab(): Tab {
  const ist = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const i = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10'].indexOf(ist);
  return (i >= 0 ? `d${i + 1}` : 'd1') as Tab;
}

const st: Record<string, React.CSSProperties> = {
  recRow: { display: 'flex', gap: 10, alignItems: 'flex-start' },
  recLabel: { width: 86, flexShrink: 0, fontSize: 12, fontWeight: 900, color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.5, paddingTop: 2 },
  recMark: { fontSize: 15, fontWeight: 900, color: colors.text },
  recHolder: { fontSize: 13, fontWeight: 600, color: colors.muted },
  recEvent: { fontSize: 15, fontWeight: 900, color: colors.navy },
  row: { background: "#ffffff", borderRadius: 14, border: `1px solid ${colors.border}`, padding: 12, display: 'flex', flexDirection: 'column', gap: 10, textAlign: 'left', width: '100%', font: 'inherit', color: 'inherit', cursor: 'pointer' },
  medalTitle: { fontSize: 15, fontWeight: 900, color: colors.navy },
};

function RecordBlock({ code, records }: { code: string; records: RecordsResponse['records'] | null }) {
  const r = records?.[code];
  const line = (label: string, mark: string | undefined, holder: string | null) => (
    <div style={st.recRow}>
      <div style={st.recLabel}>{label}</div>
      <div style={{ flex: 1 }}>
        <div style={st.recMark}>{mark || '—'}</div>
        {holder ? <div style={st.recHolder}>{holder}</div> : null}
      </div>
    </div>
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {line('AIU MQS', MQS[code], null)}
      {line('VTU record', r?.vtu?.mark, r?.vtu ? recordHolder(r.vtu) : records ? null : 'Loading…')}
      {line('National', r?.national?.mark, r?.national ? recordHolder(r.national) : null)}
    </div>
  );
}

export default function OrderOfEventsPage() {
  const [tab, setTab] = useState<Tab>(todayTab);
  const [open, setOpen] = useState<string | null>(null);
  const { data, offline, savedAt } = useCachedFetch<RecordsResponse>('@aura/records', '/records');
  const records = data?.records || null;
  const day = tab === 'records' ? null : ORDER_OF_EVENTS[Number(tab.slice(1)) - 1];

  return (
    <Screen header={<AppHeader back eyebrow="Dr. ACS AURA 2026" title="Order of Events" subtitle="Schedule · MQS · VTU & National records" />}>
      <Segmented
        value={tab}
        options={TABS}
        onChange={(v) => {
          setTab(v);
          setOpen(null);
        }}
      />

      {day ? (
        <>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <span style={{ fontSize: 20, fontWeight: 900, color: colors.navy, letterSpacing: 1 }}>DAY {day.day}</span>
            <span style={{ fontSize: 14, fontWeight: 700, color: colors.muted }}>{day.date}</span>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', background: colors.amberSoft, borderRadius: 12, padding: 10 }}>
            <Icon name="clock" size={18} color={colors.amber} />
            <span style={{ flex: 1, color: colors.amber, fontWeight: 700, fontSize: 13, lineHeight: '18px' }}>{OOE_CALL_ROOM_NOTE}</span>
          </div>
          <Muted style={{ fontSize: 13 }}>Tap an event to see its MQS and records.</Muted>
          {day.rows.map((row, i) => {
            if (row.kind === 'break') {
              return (
                <div key={`b${i}`} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '2px 0' }}>
                  <div style={{ flex: 1, height: 1, background: colors.gold }} />
                  <span style={{ color: colors.goldDeep, fontWeight: 900, fontSize: 13, textAlign: 'center' }}>{row.label}</span>
                  <div style={{ flex: 1, height: 1, background: colors.gold }} />
                </div>
              );
            }
            const key = `${day.day}-${i}`;
            const isOpen = open === key;
            return (
              <button key={key} type="button" style={st.row} onClick={() => setOpen(isOpen ? null : key)} aria-expanded={isOpen}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%' }}>
                  <span style={{ width: 70, flexShrink: 0, fontSize: 14, fontWeight: 900, color: colors.navy }}>{row.time}</span>
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <span style={{ fontSize: 15, fontWeight: 800, color: colors.text }}>
                      {row.event}
                      {row.spec ? <span style={{ fontSize: 13, fontWeight: 600, color: colors.muted }}> · {row.spec}</span> : null}
                    </span>
                    <span style={{ fontSize: 13, fontWeight: 700, color: colors.blue }}>
                      {row.round} · {row.section}
                      <span style={{ fontSize: 12, fontWeight: 600, color: colors.muted }}> &nbsp; Code {row.no}</span>
                    </span>
                  </div>
                  {row.code ? <Icon name={isOpen ? 'chevronDown' : 'chevron'} size={18} color={colors.muted} /> : null}
                </div>
                {isOpen && row.code ? (
                  <div style={{ borderTop: `1px solid ${colors.border}`, paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 8, width: '100%' }}>
                    <div style={st.recEvent}>{recordEventName(row.code)}</div>
                    <RecordBlock code={row.code} records={records} />
                  </div>
                ) : null}
              </button>
            );
          })}
          {day.medal.length ? (
            <Card gap={4} style={{ alignItems: 'center', textAlign: 'center' }}>
              <div style={st.medalTitle}>Medal Ceremony</div>
              {day.medal.map((m) => (
                <Muted key={m} style={{ fontSize: 13 }}>
                  {m}
                </Muted>
              ))}
            </Card>
          ) : null}
          <Card gap={10}>
            <div style={st.medalTitle}>Field events: bar heights &amp; take-off boards</div>
            {OOE_FIELD_RULES.map((r) => (
              <div key={r.title} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <div style={{ fontSize: 14, fontWeight: 900, color: colors.blue }}>{r.title}</div>
                {r.lines.map((l) => (
                  <div key={l} style={{ fontSize: 13.5, lineHeight: '19px' }}>• {l}</div>
                ))}
              </div>
            ))}
          </Card>
          {day.day === 4 ? (
            <Card gap={8}>
              <div style={st.medalTitle}>Note</div>
              {OOE_NOTES.map((n, i) => (
                <div key={i} style={{ display: 'flex', gap: 8 }}>
                  <span style={{ width: 20, flexShrink: 0, fontWeight: 900, color: colors.navy }}>{i + 1}.</span>
                  <span style={{ flex: 1, fontSize: 13.5, lineHeight: '19px' }}>{n}</span>
                </div>
              ))}
            </Card>
          ) : null}
        </>
      ) : (
        <>
          <OfflineBanner offline={offline} lastSyncedAt={savedAt} />
          <Muted style={{ fontSize: 13 }}>
            AIU MQS = Minimum Qualifying Standard 2026-27 for the All India Inter-University meet. VTU and national records as kept by the meet.
          </Muted>
          {(['Men', 'Women', 'Mixed'] as const).map((g) => (
            <div key={g} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <SectionLabel>{g.toUpperCase()}</SectionLabel>
              {RECORD_EVENTS.filter((e) => e.group === g).map((e) => (
                <Card key={e.code} gap={8}>
                  <div style={st.recEvent}>{e.name}</div>
                  <RecordBlock code={e.code} records={records} />
                </Card>
              ))}
            </div>
          ))}
        </>
      )}
    </Screen>
  );
}
