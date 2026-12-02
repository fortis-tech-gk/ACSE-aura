'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { deleteTeamStaffAction } from '@/app/actions/team-staff';
import type { TeamStaffEntry } from '@/lib/team-staff';

function csvCell(v: unknown): string {
  const s = String(v ?? '');
  // Leading = + - @ would run as a formula in Excel
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export default function TeamStaffClient({ entries }: { entries: TeamStaffEntry[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [q, setQ] = useState('');
  const [role, setRole] = useState('ALL');
  const [notice, setNotice] = useState<string | null>(null);

  const roles = useMemo(() => Array.from(new Set(entries.map((e) => e.designation))).sort(), [entries]);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return entries.filter((e) => {
      if (role !== 'ALL' && e.designation !== role) return false;
      if (!needle) return true;
      return [e.full_name, e.phone, e.email, e.colleges?.name, e.colleges?.code, e.designation].some((v) => String(v || '').toLowerCase().includes(needle));
    });
  }, [entries, q, role]);
  const collegeCount = new Set(entries.map((e) => e.college_id)).size;

  function downloadCsv() {
    const head = ['College code', 'College', 'Name', 'Role', 'Blood group', 'Contact number', 'Email', 'Submitted (IST)'];
    const lines = shown.map((e) =>
      [e.colleges?.code, e.colleges?.name, e.full_name, e.designation, e.blood_group, e.phone, e.email, fmtTime(e.updated_at)]
        .map(csvCell)
        .join(',')
    );
    const blob = new Blob(['﻿' + [head.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `team-staff-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function onDelete(e: TeamStaffEntry) {
    if (!confirm(`Delete ${e.full_name} (${e.colleges?.code || ''})? This cannot be undone.`)) return;
    startTransition(async () => {
      const res = await deleteTeamStaffAction(e.id);
      setNotice(res.success ? `${e.full_name} deleted.` : res.error || 'Could not delete.');
      if (res.success) router.refresh();
    });
  }

  return (
    <div>
      <div className="admin-page-header no-print">
        <div className="admin-title-group">
          <h2>Team Staff</h2>
          <p>
            PEDs, managers and coaches who filled the public form at <a href="/team-staff" target="_blank">/team-staff</a>.{' '}
            {entries.length} people from {collegeCount} colleges. These entries do not issue food or hostel passes.
          </p>
        </div>
        <div className="admin-actions-group">
          <button type="button" className="btn-admin btn-admin-primary" onClick={downloadCsv} disabled={shown.length === 0}>
            ⬇ Download CSV ({shown.length})
          </button>
        </div>
      </div>

      <div className="filter-bar no-print">
        <div className="filter-inputs">
          <input className="filter-control" type="text" placeholder="Search name, college, phone, email…" value={q} onChange={(e) => setQ(e.target.value)} />
          <select className="filter-control" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="ALL">All roles</option>
            {roles.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
      </div>

      {notice && <div style={{ margin: '0.75rem 0', padding: '0.6rem 0.9rem', borderRadius: 8, background: '#f1f5f9', fontWeight: 600 }}>{notice}</div>}

      <div style={{ overflowX: 'auto' }}>
        <table className="admin-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
          <thead>
            <tr style={{ background: '#f8fafc', color: '#475569', textAlign: 'left' }}>
              <th>Photo</th>
              <th>Name</th>
              <th>College</th>
              <th>Role</th>
              <th>Blood</th>
              <th>Contact</th>
              <th>Submitted</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ padding: '2rem', textAlign: 'center', color: '#64748b' }}>
                  {entries.length === 0 ? 'Nobody has filled the form yet.' : 'No one matches the filter.'}
                </td>
              </tr>
            ) : (
              shown.map((e) => (
                <tr key={e.id} style={{ borderTop: '1px solid #e2e8f0' }}>
                  <td>
                    {e.photo_url ? (
                      <a href={e.photo_url} target="_blank" rel="noreferrer">
                        <img src={e.photo_url} alt={e.full_name} style={{ width: 44, height: 54, objectFit: 'cover', borderRadius: 6, display: 'block' }} />
                      </a>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td style={{ fontWeight: 700 }}>{e.full_name}</td>
                  <td>
                    <div style={{ fontWeight: 700 }}>{e.colleges?.code}</div>
                    <div style={{ color: '#64748b', fontSize: '0.78rem' }}>{e.colleges?.name}</div>
                  </td>
                  <td>{e.designation}</td>
                  <td>{e.blood_group}</td>
                  <td>
                    <div>{e.phone}</div>
                    {e.email && (
                      <a href={`mailto:${e.email}`} style={{ fontSize: '0.78rem', wordBreak: 'break-all' }}>
                        {e.email}
                      </a>
                    )}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>{fmtTime(e.updated_at)}</td>
                  <td>
                    <button type="button" className="btn-admin" onClick={() => onDelete(e)} disabled={pending}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
