import { supabase } from '../config/supabase';

/**
 * Mixed 4x400m relay is open (7-12-2026, migration 0084): any 4 athletes of a college may run,
 * nominated or not, at most 2 men and 2 women. The runners of a round are whoever scans in at the
 * call room for it (table mixed_relay_runners).
 */

const mixedCache = new Map<string, boolean>();

export async function isMixedRelay(eventId: string): Promise<boolean> {
  if (mixedCache.has(eventId)) return mixedCache.get(eventId)!;
  const { data } = await supabase.from('events').select('category, gender').eq('id', eventId).maybeSingle();
  const mixed = !!data && data.category === 'relay' && data.gender === 'mixed';
  mixedCache.set(eventId, mixed);
  return mixed;
}

export type MixedScan =
  | { ok: true; teamId: string; already: boolean; college: string; role: string }
  | { ok: false; error: string };

export async function mixedRelayScan(eventId: string, stage: string, profileId: string, officialId: string | null): Promise<MixedScan> {
  const { data, error } = await supabase.rpc('mixed_relay_scan', {
    p_event_id: eventId,
    p_stage: stage,
    p_profile_id: profileId,
    p_official_id: officialId,
  });
  if (error) return { ok: false, error: error.message };
  const d: any = data;
  const role = `Mixed relay runner ${d.runners} of 4 for ${d.college} (${d.men} men, ${d.women} women)`;
  return { ok: true, teamId: d.relay_team_id, already: !!d.already, college: d.college, role };
}

/** For the call room lists: a mixed team's lineup = the runners scanned in for this round. */
export async function withMixedRunners(teams: any[], stage: string): Promise<void> {
  const list = teams.filter((t) => t && t.id);
  if (!list.length) return;
  const { data } = await supabase
    .from('mixed_relay_runners')
    .select('relay_team_id, scanned_at, profiles(id, sslc_name, bid_number, photo_url, accreditation_status, squads(gender))')
    .in('relay_team_id', list.map((t) => t.id))
    .eq('stage', stage)
    .order('scanned_at');
  const byTeam = new Map<string, any[]>();
  for (const r of (data || []) as any[]) {
    if (!byTeam.has(r.relay_team_id)) byTeam.set(r.relay_team_id, []);
    byTeam.get(r.relay_team_id)!.push(r);
  }
  for (const t of list) {
    t.relay_members = (byTeam.get(t.id) || []).map((r, i) => ({
      id: `${t.id}:${r.profiles?.id}`,
      leg_order: i + 1,
      is_reserve: false,
      profiles: r.profiles,
    }));
  }
}
