'use client';
import React, { useEffect, useRef, useState } from 'react';
import type { CollegeDetail, CollegeMedal, StandingRow } from '@/lib/athlete-app/types';
import { api } from '@/lib/athlete-app/api';
import { fmtMark, medal } from '@/lib/athlete-app/format';
import { Icon, Muted, colors } from './ui';

// Website version of frontend/mobile/src/components/CollegeDrawer.tsx — keep the two in sync.

const pts = (v: number | string) => {
  const n = Number(v) || 0;
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
};

/** The medal list from the API; older API versions only send pointsBreakdown (no marks). */
export function medalsOf(d: CollegeDetail | null): CollegeMedal[] {
  if (!d) return [];
  if (d.items) return d.items;
  return (d.pointsBreakdown || [])
    .map((p) => ({
      eventName: p.events?.name || 'Event',
      eventCode: p.events?.code || '',
      category: p.events?.category || '',
      gender: p.events?.gender || p.squads?.gender || null,
      place: p.place,
      points: Number(p.points) || 0,
      athleteName: p.profiles?.sslc_name || null,
      bibNumber: p.profiles?.bid_number ?? null,
      relay: !p.profiles && p.events?.category === 'relay',
      runners: [],
      mark: null,
      unit: 'seconds' as const,
    }))
    .sort((a, b) => a.place - b.place || a.eventName.localeCompare(b.eventName));
}

/**
 * Bottom drawer with one college's medals, opened by tapping a row on the Standings table.
 * Closes on swipe down (from the handle / header), tapping outside, the close button or Escape.
 */
export function CollegeDrawer({ row, onClose }: { row: StandingRow | null; onClose: () => void }) {
  const [detail, setDetail] = useState<CollegeDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [dragY, setDragY] = useState(0);
  const startY = useRef<number | null>(null);
  const collegeId = row?.college_id ?? null;
  const loading = !!collegeId && loadedFor !== collegeId;

  useEffect(() => {
    if (!collegeId) return;
    let live = true;
    api<CollegeDetail>(`/leaderboard/college/${collegeId}`)
      .then((d) => {
        if (!live) return;
        setDetail(d);
        setError(null);
      })
      .catch((e) => {
        if (!live) return;
        setDetail(null);
        setError(e instanceof Error ? e.message : 'Could not load.');
      })
      .finally(() => live && setLoadedFor(collegeId));
    return () => {
      live = false;
    };
  }, [collegeId]);

  useEffect(() => {
    if (!row) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [row, onClose]);

  if (!row) return null;
  const shown = loadedFor === collegeId ? detail : null;
  const medals = medalsOf(shown);

  // Swipe down to close (from the handle / header)
  const onTouchStart = (e: React.TouchEvent) => {
    startY.current = e.touches[0].clientY;
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (startY.current == null) return;
    setDragY(Math.max(0, e.touches[0].clientY - startY.current));
  };
  const onTouchEnd = () => {
    const d = dragY;
    startY.current = null;
    setDragY(0);
    if (d > 90) onClose();
  };

  return (
    <div className="aa-backdrop" onClick={onClose} role="presentation">
      <div
        className="aa-sheet aa-cd"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`${row.college_code} medals`}
        style={{ transform: dragY ? `translateY(${dragY}px)` : undefined, transition: dragY ? 'none' : undefined }}
      >
        <div className="aa-cd-grab" onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={onTouchEnd}>
          <div className="aa-cd-handle" />
          <div className="aa-cd-head">
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="aa-cd-code">
                {row.college_code} <span className="aa-cd-rank">· #{row.rank}</span>
              </div>
              <div className="aa-cd-name">{row.college_name}</div>
              {shown?.college.district ? <Muted style={{ fontSize: 12 }}>{shown.college.district}</Muted> : null}
            </div>
            <button type="button" className="aa-cd-close" onClick={onClose} aria-label="Close">
              <Icon name="close" size={20} color={colors.navy} />
            </button>
          </div>
          <div className="aa-cd-tally">
            <Tally label="Gold" value={`🥇 ${row.golds}`} />
            <Tally label="Silver" value={`🥈 ${row.silvers}`} />
            <Tally label="Bronze" value={`🥉 ${row.bronzes}`} />
            <Tally label="Points" value={pts(row.total_points)} strong />
          </div>
        </div>

        <div className="aa-cd-list">
          {loading && <Muted style={{ textAlign: 'center', margin: '16px 0' }}>Loading…</Muted>}
          {!loading && error && <Muted style={{ textAlign: 'center', margin: '12px 0' }}>{error}</Muted>}
          {!loading && !error && medals.length === 0 && <Muted style={{ textAlign: 'center', margin: '12px 0' }}>No medals yet.</Muted>}
          {!loading && medals.map((m, i) => <MedalRow key={`${m.eventCode}-${m.place}-${i}`} m={m} />)}
        </div>
        {!loading && medals.some((m) => ['4X400M-MIX', 'HM-M', 'HM-W'].includes(m.eventCode.toUpperCase())) && (
          <Muted style={{ fontSize: 11, textAlign: 'center' }}>Mixed Relay and Half Marathon medals do not count for the college championships.</Muted>
        )}
      </div>
    </div>
  );
}

function Tally({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`aa-cd-tbox${strong ? ' strong' : ''}`}>
      <div className="aa-cd-tval">{value}</div>
      <div className="aa-cd-tlabel">{label}</div>
    </div>
  );
}

function MedalRow({ m }: { m: CollegeMedal }) {
  const who = m.relay ? (m.runners.length ? m.runners.join(', ') : 'Relay team') : m.athleteName || '—';
  return (
    <div className="aa-cd-row">
      <span className="aa-cd-medal">{medal(m.place) || m.place}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="aa-ellipsis aa-cd-event">{m.eventName}</div>
        <div className={m.relay ? 'aa-cd-who' : 'aa-cd-who aa-ellipsis'}>
          {m.relay ? 'Relay · ' : ''}
          {who}
          {!m.relay && m.bibNumber ? ` · Bib ${m.bibNumber}` : ''}
        </div>
      </div>
      <div style={{ textAlign: 'right', flexShrink: 0 }}>
        {m.mark != null && <div className="aa-cd-mark">{fmtMark(m.mark, m.unit)}</div>}
        <div className="aa-cd-pts">+{pts(m.points)} pts</div>
      </div>
    </div>
  );
}
