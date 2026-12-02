'use client';

/**
 * College search for the public team-staff form.
 *
 * Not a <datalist>: many phone browsers (in-app browsers such as WhatsApp's, Firefox, some Android
 * builds) show no suggestions for it, and typing the name without tapping the exact suggestion
 * left the college unpicked. This list is drawn by the page itself, so it works the same
 * everywhere: type any part of the name, the town or the code, then tap the college.
 */

import { useMemo, useRef, useState } from 'react';
import type { CollegeOption } from '@/lib/team-staff';

const MAX_SHOWN = 40;

/** "R.V. College of Engg., Bengaluru" → "r v college of engg bengaluru" */
function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

interface Props {
  colleges: CollegeOption[];
  selectedId: string;
  onSelect: (id: string) => void;
}

export default function CollegePicker({ colleges, selectedId, onSelect }: Props) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const indexed = useMemo(
    () =>
      colleges.map((c) => {
        const name = norm(c.name);
        const code = norm(c.code);
        return { c, code, text: `${name} ${code}`, compact: `${name} ${code}`.replace(/ /g, '') };
      }),
    [colleges]
  );

  const matches = useMemo(() => {
    const q = norm(query);
    if (!q) return [];
    const words = q.split(' ');
    const qCompact = q.replace(/ /g, '');
    const hits = indexed.filter((r) => words.every((w) => r.text.includes(w)) || r.compact.includes(qCompact));
    // Exact code first, then codes / names starting with what was typed, then the rest A-Z
    const rank = (r: (typeof indexed)[number]) =>
      r.code === qCompact ? 0 : r.code.startsWith(qCompact) ? 1 : r.text.startsWith(q) ? 2 : 3;
    return hits.sort((a, b) => rank(a) - rank(b) || a.c.name.localeCompare(b.c.name));
  }, [indexed, query]);

  const selected = selectedId ? colleges.find((c) => c.id === selectedId) : undefined;

  if (selected) {
    return (
      <div className="ts-college-chosen">
        <div>
          <div className="ts-college-name">{selected.name}</div>
          <div className="ts-college-code">{selected.code}</div>
        </div>
        <button
          type="button"
          className="ts-link-btn"
          onClick={() => {
            onSelect('');
            setQuery('');
            setTimeout(() => inputRef.current?.focus(), 0);
          }}
        >
          Change
        </button>
      </div>
    );
  }

  return (
    <div className="ts-college-picker">
      <input
        ref={inputRef}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          // Enter picks the top match instead of submitting the form
          if (e.key === 'Enter') {
            e.preventDefault();
            if (matches[0]) onSelect(matches[0].c.id);
          }
        }}
        placeholder="Type college name, town or code"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
        aria-label="Search your college"
        aria-controls="ts-college-results"
      />
      {query.trim() !== '' && (
        <ul id="ts-college-results" className="ts-college-results" role="listbox" aria-label="Colleges">
          {matches.length === 0 ? (
            <li className="ts-college-none">No college found. Try one word of the name, the town, or the short code.</li>
          ) : (
            matches.slice(0, MAX_SHOWN).map(({ c }) => (
              <li key={c.id} role="option" aria-selected={false}>
                <button type="button" onClick={() => onSelect(c.id)}>
                  <span className="ts-college-name">{c.name}</span>
                  <span className="ts-college-code">{c.code}</span>
                </button>
              </li>
            ))
          )}
          {matches.length > MAX_SHOWN && (
            <li className="ts-college-none">{matches.length - MAX_SHOWN} more — type a little more to narrow the list.</li>
          )}
        </ul>
      )}
      {query.trim() === '' && <small>Then tap your college in the list.</small>}
    </div>
  );
}
