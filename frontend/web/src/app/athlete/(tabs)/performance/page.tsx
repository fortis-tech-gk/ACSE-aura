'use client';
import React from 'react';
import { useAthleteSession } from '@/lib/athlete-app/session';
import { CACHE_KEYS, useCachedFetch } from '@/lib/athlete-app/hooks';
import { fmtDay, fmtMark, medal, ordinal, stageLabel } from '@/lib/athlete-app/format';
import type { AthletePerformance, PerformanceResult } from '@/lib/athlete-app/types';
import { AppHeader, Card, Muted, OfflineBanner, Pill, Screen, SectionLabel, Stat, colors } from '../../_components/ui';

const STATUS_LABEL: Record<string, string> = { DNF: 'Did not finish', DQ: 'Disqualified', DNS: 'Did not start', NM: 'No mark', NC: 'Not classified' };

function resultLine(r: PerformanceResult): { main: string; tone: 'green' | 'red' | 'grey' | 'blue' } {
  if (r.status) return { main: STATUS_LABEL[r.status] || r.status, tone: 'red' };
  if (r.value != null) return { main: fmtMark(r.value, r.unit), tone: 'green' };
  if (r.heatStatus === 'COMPLETED' || r.heatStatus === 'OFFICIAL') return { main: 'Result awaited', tone: 'grey' };
  return { main: 'Not yet competed', tone: 'blue' };
}

function Attempts({ r }: { r: PerformanceResult }) {
  if (!r.attempts.length) return null;
  if (r.category === 'field_vertical_jump') {
    // Group by bar height: "1.70  XO"
    const byHeight = new Map<number, string>();
    for (const a of r.attempts) byHeight.set(a.height!, (byHeight.get(a.height!) || '') + (a.result === '-' ? '–' : a.result));
    return (
      <div className="aa-attempts">
        {[...byHeight.entries()].map(([h, seq]) => (
          <div key={h} className="aa-attempt">
            <div className="aa-attempt-top">{h.toFixed(2)}</div>
            <div className="aa-attempt-val" style={{ color: seq.includes('O') ? colors.green : colors.red }}>
              {seq}
            </div>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="aa-attempts">
      {r.attempts.map((a, i) => (
        <div key={a.round ?? i} className="aa-attempt">
          <div className="aa-attempt-top">R{a.round}</div>
          <div className="aa-attempt-val" style={{ color: a.type === 'VALID' ? colors.text : colors.red }}>
            {a.type === 'VALID' ? a.mark?.toFixed(2) : a.type === 'FOUL' ? 'X' : '–'}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Decathlon / heptathlon: mark and points for each discipline, grouped by day */
function Disciplines({ r }: { r: PerformanceResult }) {
  if (!r.combined?.length) return null;
  const days = [...new Set(r.combined.map((d) => d.day))];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {days.map((day) => (
        <div key={day} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <div className="aa-attempt-top">DAY {day}</div>
          {r.combined!
            .filter((d) => d.day === day)
            .map((d) => (
              <div key={d.code} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ flex: 1, fontSize: 14 }}>{d.name}</span>
                <span style={{ width: 90, textAlign: 'right', fontSize: 14, fontWeight: 700 }}>
                  {d.status == null ? '—' : d.status === 'FINISHED' && d.mark != null ? (d.kind === 'track' ? fmtMark(d.mark, 'seconds') : `${d.mark.toFixed(2)} m`) : d.status}
                </span>
                <span style={{ width: 70, textAlign: 'right', fontSize: 14, fontWeight: 800, color: colors.blue }}>{d.points != null ? `${d.points} pts` : ''}</span>
              </div>
            ))}
        </div>
      ))}
    </div>
  );
}

function MedalCount({ label, color, n }: { label: string; color: string; n: number }) {
  return (
    <div style={{ flex: 1, textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div className="aa-medal-disc" style={{ background: color }}>
        {n}
      </div>
      <div style={{ color: colors.onNavyMuted, fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase' }}>{label}</div>
    </div>
  );
}

export default function PerformanceScreen() {
  const { token } = useAthleteSession();
  const { data, loading, offline, savedAt, error, reload } = useCachedFetch<AthletePerformance>(CACHE_KEYS.performance, '/athlete/performance', {
    token,
    enabled: !!token,
    pollMs: 60_000,
  });

  const sum = data?.summary;
  const cs = data?.collegeStanding;

  return (
    <Screen header={<AppHeader eyebrow="AURA Athletes" title="My Results" subtitle="Your rounds, marks, medals and points" onRefresh={reload} refreshing={loading} />}>
      <OfflineBanner offline={offline} lastSyncedAt={savedAt} />

      {!data && (
        <Card>
          <Muted>{error || (loading ? 'Loading your results…' : 'Tap refresh to load your results.')}</Muted>
        </Card>
      )}

      {data && sum && (
        <Card gap={16} style={{ background: colors.navy, borderColor: 'rgba(233,199,104,0.4)' }}>
          <div style={{ display: 'flex' }}>
            <MedalCount label="Gold" color="#d9b24c" n={sum.golds} />
            <MedalCount label="Silver" color="#c3c8d2" n={sum.silvers} />
            <MedalCount label="Bronze" color="#c4844f" n={sum.bronzes} />
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <Stat tone="navy" label="WA score" value={sum.waPoints != null ? String(sum.waPoints) : '—'} />
            <Stat tone="navy" label="College" value={cs?.overallRank ? `#${cs.overallRank}` : '—'} />
            <Stat tone="navy" label="Division" value={cs?.divisionRank ? `#${cs.divisionRank}` : '—'} />
          </div>
          <Muted style={{ color: colors.onNavyMuted, fontSize: 12 }}>
            {sum.bestAthleteRank ? `Best Athlete ranking: #${sum.bestAthleteRank}${sum.bestAthleteEvent ? ` (${sum.bestAthleteEvent})` : ''}. ` : ''}
            WA score = World Athletics points of your best final. Your college scores 5 / 3 / 1 for an individual 1st–3rd (combined events too), 10 / 6 / 2 for relays.
          </Muted>
        </Card>
      )}

      {data && data.official.length > 0 && (
        <Card gap={10}>
          <SectionLabel>Official placings</SectionLabel>
          {data.official.map((o) => (
            <div key={`${o.eventId}-${o.place}`} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ fontSize: 24, width: 40, textAlign: 'center', fontWeight: 800, color: colors.navy }}>{medal(o.place) || ordinal(o.place)}</span>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 800 }}>{o.eventName}</div>
                <Muted style={{ fontSize: 12 }}>
                  {ordinal(o.place)} place{o.isRelay ? ' · relay (college points)' : ''}
                </Muted>
              </div>
              <span style={{ fontSize: 15, fontWeight: 900, color: colors.goldDeep }}>{o.isMixed ? '—' : `${o.points} pts`}</span>
            </div>
          ))}
        </Card>
      )}

      {data && (
        <>
          <SectionLabel>Rounds</SectionLabel>
          {data.results.length === 0 && (
            <Card>
              <Muted>No heats yet. Your results will appear here as soon as the officials record them.</Muted>
            </Card>
          )}
          {data.results.map((r) => {
            const line = resultLine(r);
            const detail = [stageLabel(r.stage), r.heatNumber ? `Heat ${r.heatNumber}` : '', r.lane ? `Lane ${r.lane}` : '', r.relayLeg ? `Leg ${r.relayLeg}` : '']
              .filter(Boolean)
              .join(' · ');
            return (
              <Card key={r.key} gap={8}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                  <div style={{ flex: 1 }}>
                    <div className="aa-event">{r.eventName}</div>
                    <Muted style={{ fontSize: 13 }}>
                      {detail}
                      {r.startAt ? ` · ${fmtDay(r.startAt)}` : ''}
                    </Muted>
                  </div>
                  {r.placeInHeat != null && (
                    <div style={{ textAlign: 'center', background: colors.navy, borderRadius: 14, padding: '6px 10px', minWidth: 60 }}>
                      <div style={{ fontSize: 18, fontWeight: 900, color: colors.goldBright }}>{medal(r.placeInHeat) || ordinal(r.placeInHeat)}</div>
                      <div style={{ fontSize: 10, fontWeight: 800, color: colors.onNavyMuted }}>in heat</div>
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <span
                    style={{
                      fontSize: line.tone === 'green' ? 30 : 17,
                      fontWeight: line.tone === 'green' ? 900 : 800,
                      color: line.tone === 'green' ? colors.navy : line.tone === 'red' ? colors.red : colors.muted,
                    }}
                  >
                    {line.main}
                  </span>
                  {r.status === 'DQ' && !!r.dqRule && <Pill label={r.dqRule} tone="red" />}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {r.reactionMs != null && <Pill label={`Reaction ${(r.reactionMs / 1000).toFixed(3)} s`} tone="grey" />}
                  {r.placeInHeat != null && <Pill label={`${r.finishers} with a result`} tone="grey" />}
                </div>
                <Attempts r={r} />
                <Disciplines r={r} />
              </Card>
            );
          })}
        </>
      )}
    </Screen>
  );
}
