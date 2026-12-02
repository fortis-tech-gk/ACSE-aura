'use server';

/**
 * Team staff details from the PUBLIC form /team-staff (no login), and the meet office's list.
 *
 * Anyone can submit, so the action trusts nothing: every field is checked again here, the photo's
 * bytes must really be an image, a hidden "website" field catches form-filling bots, one IP may
 * send only so many entries an hour, and one college only MAX_TEAM_STAFF_PER_COLLEGE entries.
 * Sending the same name for the same college again replaces the earlier entry (and its photo).
 */

import { revalidatePath } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabase';
import { requireAdmin } from '@/lib/auth-guard';
import { getClientIp } from '@/lib/login-throttle';
import { contentMatches } from '@/lib/upload-check';
import { ATHLETE_PHOTO_BUCKET, photoStoragePath, signAthletePhotos } from '@/lib/photo-links';
import { fetchAllRows } from '@/lib/db-fetch-all';
import {
  BLOOD_GROUPS,
  cleanEmail,
  cleanName,
  isValidDelegatePhone,
  normalizeDelegatePhone,
} from '@/lib/delegates';
import {
  MAX_TEAM_STAFF_PER_COLLEGE,
  TEAM_STAFF_ROLES,
  type CollegeOption,
  type TeamStaffEntry,
} from '@/lib/team-staff';

/** Entries one client IP may send in an hour (a whole college often shares one IP). */
const IP_LIMIT_PER_HOUR = 40;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export interface TeamStaffResult {
  success: boolean;
  error?: string;
  /** true when an earlier entry with the same name was replaced */
  updated?: boolean;
}

/** Colleges for the form's dropdown. */
export async function listCollegesForStaffFormAction(): Promise<CollegeOption[]> {
  const { data, error } = await supabaseAdmin.from('colleges').select('id, name, code').order('name', { ascending: true });
  if (error) {
    console.error('team-staff: colleges', error.message);
    return [];
  }
  return (data || []) as CollegeOption[];
}

/** Decodes the browser's "data:image/...;base64,..." photo and checks it is a real image. */
function decodePhoto(raw: FormDataEntryValue | null): { buffer: Buffer; mime: string } | string {
  const text = typeof raw === 'string' ? raw : '';
  const m = text.match(/^data:([^;]+);base64,(.+)$/);
  if (!m) return 'Please add a passport-size photo.';
  const mime = m[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : m[1].toLowerCase();
  if (!PHOTO_EXT[mime]) return 'The photo must be a JPG, PNG or WebP image.';
  const buffer = Buffer.from(m[2], 'base64');
  if (buffer.length === 0) return 'Please add a passport-size photo.';
  if (buffer.length > MAX_PHOTO_BYTES) return 'The photo is larger than 5 MB.';
  if (!contentMatches(buffer, [mime])) return 'The photo is not a real JPG, PNG or WebP image. Please choose it again.';
  return { buffer, mime };
}

async function removePhoto(url: string | null | undefined) {
  const path = photoStoragePath(url);
  if (!path) return;
  await supabaseAdmin.storage.from(ATHLETE_PHOTO_BUCKET).remove([path]).then(
    () => {},
    () => {}
  );
}

export async function submitTeamStaffAction(formData: FormData): Promise<TeamStaffResult> {
  try {
    // Bots fill every field; people never see this one
    if (String(formData.get('website') || '').trim()) return { success: true };

    const collegeId = String(formData.get('collegeId') || '').trim();
    const fullName = cleanName(formData.get('fullName')).slice(0, 80);
    const role = String(formData.get('designation') || '');
    const otherRole = cleanName(formData.get('designationOther')).slice(0, 60);
    const bloodGroup = String(formData.get('bloodGroup') || '');
    const phone = normalizeDelegatePhone(formData.get('phone'));
    const email = cleanEmail(formData.get('email')).slice(0, 120);

    if (!/^[0-9a-f-]{36}$/i.test(collegeId)) return { success: false, error: 'Choose your college.' };
    if (fullName.length < 2 || !/[A-Za-z]/.test(fullName)) return { success: false, error: 'Enter your full name.' };
    if (!(TEAM_STAFF_ROLES as readonly string[]).includes(role)) return { success: false, error: 'Choose your role.' };
    const designation = role === 'Other' ? otherRole : role;
    if (designation.length < 2) return { success: false, error: 'Type your role.' };
    if (!(BLOOD_GROUPS as readonly string[]).includes(bloodGroup)) return { success: false, error: 'Choose your blood group.' };
    if (!isValidDelegatePhone(phone)) return { success: false, error: 'Enter a valid 10-digit contact number.' };
    if (!email) return { success: false, error: 'Enter a valid email address.' };

    const photo = decodePhoto(formData.get('photoData'));
    if (typeof photo === 'string') return { success: false, error: photo };

    const { data: college } = await supabaseAdmin.from('colleges').select('id').eq('id', collegeId).maybeSingle();
    if (!college) return { success: false, error: 'Choose your college from the list.' };

    const ip = await getClientIp();
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count: recent } = await supabaseAdmin
      .from('team_staff_entries')
      .select('id', { count: 'exact', head: true })
      .eq('submitted_ip', ip)
      .gte('updated_at', hourAgo);
    if ((recent || 0) >= IP_LIMIT_PER_HOUR) {
      return { success: false, error: 'Too many entries from this network in the last hour. Please try again later.' };
    }

    // Same person again (same college, same name, any case) → replace that entry
    const { data: sameCollege } = await supabaseAdmin
      .from('team_staff_entries')
      .select('id, full_name, photo_url')
      .eq('college_id', collegeId);
    const key = fullName.toUpperCase();
    const existing = (sameCollege || []).find((r: any) => String(r.full_name).trim().toUpperCase() === key) as
      | { id: string; photo_url: string | null }
      | undefined;
    if (!existing && (sameCollege?.length || 0) >= MAX_TEAM_STAFF_PER_COLLEGE) {
      return {
        success: false,
        error: `Your college already has ${MAX_TEAM_STAFF_PER_COLLEGE} staff entries. Please contact the meet office to add more.`,
      };
    }

    await supabaseAdmin.storage.createBucket(ATHLETE_PHOTO_BUCKET, { public: false }).catch(() => {});
    const path = `team-staff/${collegeId}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${PHOTO_EXT[photo.mime]}`;
    const { error: upErr } = await supabaseAdmin.storage
      .from(ATHLETE_PHOTO_BUCKET)
      .upload(path, photo.buffer, { contentType: photo.mime, upsert: false });
    if (upErr) {
      console.error('team-staff: photo upload', upErr.message);
      return { success: false, error: 'The photo could not be saved. Please try again.' };
    }
    const photoUrl = supabaseAdmin.storage.from(ATHLETE_PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;

    const row = {
      college_id: collegeId,
      full_name: fullName,
      designation,
      blood_group: bloodGroup,
      phone,
      email,
      photo_url: photoUrl,
      submitted_ip: ip,
      updated_at: new Date().toISOString(),
    };
    const { error } = existing
      ? await supabaseAdmin.from('team_staff_entries').update(row).eq('id', existing.id)
      : await supabaseAdmin.from('team_staff_entries').insert(row);
    if (error) {
      await removePhoto(photoUrl);
      console.error('team-staff: save', error.message);
      return {
        success: false,
        error: error.code === '23505' ? 'This name was just entered for your college. Please send it again to update it.' : 'Your details could not be saved. Please try again.',
      };
    }
    if (existing) await removePhoto(existing.photo_url);

    revalidatePath('/admin/team-staff');
    return { success: true, updated: Boolean(existing) };
  } catch (err: any) {
    console.error('team-staff: submit', err?.message);
    return { success: false, error: 'Your details could not be saved. Please try again.' };
  }
}

// -----------------------------------------------------------------------------
// Meet office
// -----------------------------------------------------------------------------

export async function listTeamStaffAction(): Promise<TeamStaffEntry[]> {
  await requireAdmin();
  const rows = await fetchAllRows<TeamStaffEntry>(
    () =>
      supabaseAdmin
        .from('team_staff_entries')
        .select('id, college_id, full_name, designation, blood_group, phone, email, photo_url, created_at, updated_at, colleges ( name, code )')
        .order('created_at', { ascending: false }) as any
  );
  return signAthletePhotos(rows);
}

export async function deleteTeamStaffAction(id: string): Promise<TeamStaffResult> {
  try {
    await requireAdmin();
    const { data: row } = await supabaseAdmin.from('team_staff_entries').select('id, photo_url').eq('id', id).maybeSingle();
    if (!row) return { success: false, error: 'That entry no longer exists.' };
    const { error } = await supabaseAdmin.from('team_staff_entries').delete().eq('id', id);
    if (error) return { success: false, error: 'Could not delete. Please try again.' };
    await removePhoto(row.photo_url);
    revalidatePath('/admin/team-staff');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Could not delete. Please try again.' };
  }
}
