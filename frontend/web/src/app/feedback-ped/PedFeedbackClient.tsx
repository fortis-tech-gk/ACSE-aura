'use client';
import React, { useMemo, useState } from 'react';
import { usePedSession } from '@/lib/athlete-app/ped-session';
import { AppFeedbackForm } from '../athlete/_components/AppFeedbackForm';
import { AppHeader, Card, Muted, Screen } from '../athlete/_components/ui';
import { FortisContact } from '@/components/FortisContact';

interface College {
  id: string;
  name: string;
  code: string;
}

const MAX_SHOWN = 30;

/** "R.V. College of Engg., Bengaluru" → "r v college of engg bengaluru" */
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** No login: pick the college (type any part of the name, town or code), then the form */
export default function PedFeedbackClient({ colleges }: { colleges: College[] }) {
  const ped = usePedSession();
  // null = not chosen yet; '' = cleared with "Change college"
  const [picked, setCollegeId] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  // A PED already logged in on /athlete gets the college picked for them
  const sessionCollege = ped.status === 'signedIn' ? ped.info?.college.id : undefined;
  const collegeId = picked ?? sessionCollege ?? '';

  const indexed = useMemo(() => colleges.map((c) => ({ c, code: norm(c.code), text: `${norm(c.name)} ${norm(c.code)}` })), [colleges]);
  const matches = useMemo(() => {
    const q = norm(query);
    if (!q) return [];
    const words = q.split(' ');
    const compact = q.replace(/ /g, '');
    const rank = (r: (typeof indexed)[number]) => (r.code === compact ? 0 : r.code.startsWith(compact) ? 1 : r.text.startsWith(q) ? 2 : 3);
    return indexed
      .filter((r) => words.every((w) => r.text.includes(w)) || r.text.replace(/ /g, '').includes(compact))
      .sort((a, b) => rank(a) - rank(b) || a.c.name.localeCompare(b.c.name));
  }, [indexed, query]);

  const college = colleges.find((c) => c.id === collegeId);
  const header = (
    <AppHeader
      eyebrow="ACS AURA × Fortis"
      title="PED App Feedback"
      subtitle={college ? `${college.name} (${college.code})` : 'For college Physical Education Directors'}
    />
  );

  if (college) {
    return (
      <Screen header={header}>
        <Card gap={6}>
          <Muted>
            Giving feedback for <strong>{college.name}</strong>.{' '}
            <button
              type="button"
              onClick={() => {
                setCollegeId('');
                setQuery('');
              }}
              style={{ background: 'none', border: 0, padding: 0, color: '#1d4ed8', fontWeight: 800, cursor: 'pointer' }}
            >
              Change college
            </button>
          </Muted>
        </Card>
        <AppFeedbackForm key={college.id} role="ped" publicCollegeId={college.id} />
      </Screen>
    );
  }

  return (
    <Screen header={header}>
      <Card className="aa-form">
        <h2 className="aa-form-title">Pick your college</h2>
        <Muted style={{ marginTop: -6 }}>Type the college name, town or code, then tap your college. No login needed.</Muted>
        <input
          className="aa-field"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="e.g. BIET or Davangere"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          aria-label="Search your college"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && matches[0]) {
              e.preventDefault();
              setCollegeId(matches[0].c.id);
            }
          }}
          style={{ fontSize: 17, fontWeight: 700, color: '#0f1e3d' }}
        />
        {query.trim() !== '' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {matches.length === 0 ? (
              <Muted>No college found. Try one word of the name, the town or the code.</Muted>
            ) : (
              matches.slice(0, MAX_SHOWN).map(({ c }) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCollegeId(c.id)}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 10,
                    textAlign: 'left',
                    padding: '11px 12px',
                    border: '1px solid #e2dccd',
                    borderRadius: 12,
                    background: '#fff',
                    cursor: 'pointer',
                    font: 'inherit',
                  }}
                >
                  <span style={{ fontWeight: 800, color: '#0f1e3d' }}>{c.name}</span>
                  <span style={{ color: '#6b7280', fontSize: 13, whiteSpace: 'nowrap' }}>{c.code}</span>
                </button>
              ))
            )}
            {matches.length > MAX_SHOWN && <Muted>{matches.length - MAX_SHOWN} more — type a little more.</Muted>}
          </div>
        )}
      </Card>
      <FortisContact />
    </Screen>
  );
}
