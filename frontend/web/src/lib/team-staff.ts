/**
 * Team staff (PEDs, managers, coaches, ...) entered on the public form /team-staff.
 * Shared by the form, the server action and the admin list (no server-only imports).
 */
export const TEAM_STAFF_ROLES = [
  'Physical Education Director',
  'Team Manager',
  'Coach',
  'Assistant Coach',
  'Physiotherapist',
  'Doctor',
  'Other',
] as const;

/** Most entries one college may make on the open form (stops spam; the meet office can add more). */
export const MAX_TEAM_STAFF_PER_COLLEGE = 25;

export interface TeamStaffEntry {
  id: string;
  college_id: string;
  full_name: string;
  designation: string;
  blood_group: string;
  phone: string;
  email: string;
  photo_url: string | null;
  created_at: string;
  updated_at: string;
  colleges?: { name: string; code: string } | null;
}

export interface CollegeOption {
  id: string;
  name: string;
  code: string;
}
