'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';

interface Option {
  code: string;
  name: string;
  count: number;
}

const MAX_SHOWN = 40;

/** "R.V. College of Engg., Bengaluru" → "r v college of engg bengaluru" */
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Type any part of the college name, town or code; tap a college to open its certificates */
export default function CollegeSearch({ colleges, selected }: { colleges: Option[]; selected: string }) {
  const [query, setQuery] = useState('');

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

  if (selected) return null;

  return (
    <div className="ac-search">
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Type college name, town or code"
        autoComplete="off"
        spellCheck={false}
        aria-label="Search college"
        autoFocus
      />
      {query.trim() !== '' && (
        <ul className="ac-results">
          {matches.length === 0 ? (
            <li className="ac-none">No college found. Try one word of the name, the town or the code.</li>
          ) : (
            matches.slice(0, MAX_SHOWN).map(({ c }) => (
              <li key={c.code}>
                <Link href={`/attendance-certificates?c=${encodeURIComponent(c.code)}`}>
                  <span className="ac-r-name">{c.name}</span>
                  <span className="ac-r-code">{c.code}</span>
                </Link>
              </li>
            ))
          )}
          {matches.length > MAX_SHOWN && <li className="ac-none">{matches.length - MAX_SHOWN} more — type a little more.</li>}
        </ul>
      )}
    </div>
  );
}
