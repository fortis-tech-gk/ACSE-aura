import { unstable_cache } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabase';
import { fetchCollegeParticipation } from '@/lib/college-participation';

/**
 * Attendance certificates for the staff of every college that came to the meet
 * (public page /attendance-certificates, same wording as docs/Attandance.docx).
 *
 * A college is on the list once it attended: checked in at the accreditation desk, or at least one
 * of its athletes reported at a roll call / call room. Its people are the PEDs of its two squads
 * plus the team staff entered on /team-staff, one certificate per person (same name = one).
 */

export interface AttendanceCertificate {
  /** Name as entered, with any "Mr." / "Dr." the college typed */
  name: string;
  designation: string;
}

export interface AttendanceCollege {
  id: string;
  code: string;
  name: string;
  /** "BIET, Davangere": the name, plus the district when the name does not already say it */
  line: string;
  people: AttendanceCertificate[];
  /** Athletes of the college who reported at a roll call / call room at least once */
  men: number;
  women: number;
}

const clean = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim();
const key = (s: string) =>
  s
    .toLowerCase()
    .replace(/^(mr|mrs|ms|miss|dr|prof|sri|smt|shri)\.?\s+/g, '')
    .replace(/[^a-z]/g, '');

export function collegeLine(name: string, district: string | null | undefined) {
  const d = clean(district);
  return d && !name.toLowerCase().includes(d.toLowerCase()) ? `${name}, ${d}` : name;
}

async function load(): Promise<AttendanceCollege[]> {
  const [{ data: colleges, error }, { data: staff }, participation] = await Promise.all([
    supabaseAdmin
      .from('colleges')
      .select('id, code, name, district, attendance_marked_at, squads(gender, ped_name)')
      .order('name', { ascending: true }),
    supabaseAdmin.from('team_staff_entries').select('college_id, full_name, designation, created_at').order('created_at'),
    fetchCollegeParticipation(),
  ]);
  if (error) throw new Error(error.message);

  const staffBy = new Map<string, { full_name: string; designation: string }[]>();
  for (const s of (staff || []) as any[]) {
    const list = staffBy.get(s.college_id) || [];
    list.push(s);
    staffBy.set(s.college_id, list);
  }

  const out: AttendanceCollege[] = [];
  for (const c of (colleges || []) as any[]) {
    const part = participation.byCollege.get(c.id);
    const attended = Boolean(c.attendance_marked_at) || (part ? part.competed_men + part.competed_women > 0 : false);
    if (!attended) continue;

    const people: AttendanceCertificate[] = [];
    const seen = new Set<string>();
    const add = (name: string, designation: string) => {
      const n = clean(name);
      const k = key(n);
      if (!n || !k || seen.has(k)) return;
      seen.add(k);
      people.push({ name: n, designation: clean(designation) || 'Physical Education Director' });
    };
    // Men's squad PED first, then women's, then the team staff in the order they were entered
    const squads = [...(c.squads || [])].sort((a: any, b: any) => String(a.gender).localeCompare(String(b.gender)));
    for (const s of squads) add(s.ped_name, 'Physical Education Director');
    for (const s of staffBy.get(c.id) || []) add(s.full_name, s.designation === 'Other' ? '' : s.designation);

    out.push({ id: c.id, code: c.code, name: clean(c.name), line: collegeLine(clean(c.name), c.district), people, men: part?.competed_men ?? 0, women: part?.competed_women ?? 0 });
  }
  return out;
}

export const loadAttendanceColleges = unstable_cache(load, ['attendance-certificates-v2'], { revalidate: 60 });
