/**
 * Call room reminders for athletes who use AURA Athletes on the website (/athlete — iPhones
 * without the app). The apps schedule these on the phone itself (30 / 10 / 5 min before the call
 * room, works offline); a web page cannot, so the server sends them as Web Push instead.
 *
 * Runs inside the PED alert tick (every minute) on the same "units" (heats and first-round roll
 * calls). Same rules as the app: only athletes still to report (not reserves, not finished), and
 * every reminder is claimed in ped_alerts_sent first (key 'ath:<profile>:<unit key>', kind
 * 'A30' / 'A10' / 'A5'), so two instances or a late tick never send it twice.
 */
import { supabase } from '../config/supabase';
import { sendPushToProfiles } from './push';
import { ALERT_STATES, claimAlert, unitIsOpen, type PedUnit } from './ped-alerts';

/** Same offsets as the app's REMINDER_OFFSETS_MIN */
export const ATHLETE_REMINDER_OFFSETS_MIN = [30, 10, 5] as const;

/** "9:30 AM" in India time */
function fmtTimeIst(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true })
    .format(new Date(iso))
    .toUpperCase();
}

function stageText(stage: string): string {
  return stage === 'FINAL' ? 'Final' : stage === 'SEMI_FINAL' ? 'Semi-final' : stage === 'QUALIFYING' ? 'Qualifying' : stage === 'HEATS' ? 'Heats' : '';
}

export async function sendAthleteWebReminders(units: PedUnit[], nowMs = Date.now()): Promise<number> {
  const due = units.filter((u) => {
    if (!u.callRoomAt || !unitIsOpen(u)) return false;
    const left = (new Date(u.callRoomAt).getTime() - nowMs) / 60000;
    return left > 0 && left <= ATHLETE_REMINDER_OFFSETS_MIN[0];
  });
  if (!due.length) return 0;

  // Athletes with the website's notifications turned on (web subscriptions are stored as JSON)
  const { data: subs, error } = await supabase
    .from('device_push_tokens')
    .select('profile_id')
    .eq('app', 'athletes')
    .like('expo_push_token', '{%')
    .not('profile_id', 'is', null);
  if (error || !subs?.length) return 0;
  const webProfiles = new Set(subs.map((r: any) => r.profile_id as string));

  // Relay entries are teams: remind the nominated runners (not the reserves)
  const teamIds = Array.from(new Set(due.flatMap((u) => u.entries.filter((e) => e.relayTeamId && ALERT_STATES.has(e.state)).map((e) => e.relayTeamId!))));
  const runners = new Map<string, { profileId: string; leg: number | null }[]>();
  if (teamIds.length) {
    const { data: members } = await supabase.from('relay_members').select('relay_team_id, profile_id, leg_order, is_reserve').in('relay_team_id', teamIds);
    for (const m of (members || []) as any[]) {
      if (m.is_reserve || !m.profile_id) continue;
      const list = runners.get(m.relay_team_id) || [];
      list.push({ profileId: m.profile_id, leg: m.leg_order ?? null });
      runners.set(m.relay_team_id, list);
    }
  }

  let sent = 0;
  for (const u of due) {
    const minutesLeft = (new Date(u.callRoomAt!).getTime() - nowMs) / 60000;
    const crossed = ATHLETE_REMINDER_OFFSETS_MIN.filter((o) => minutesLeft <= o);
    const latest = Math.min(...crossed);

    for (const e of u.entries) {
      if (!ALERT_STATES.has(e.state) || !e.collegeId) continue;
      const people = e.profileId ? [{ profileId: e.profileId, leg: null as number | null }] : runners.get(e.relayTeamId || '') || [];
      for (const p of people) {
        if (!webProfiles.has(p.profileId)) continue;
        // Claim every reminder already due; send only the latest one, if it was not sent before
        let sendNow = false;
        for (const o of crossed) {
          const ok = await claimAlert(`ath:${p.profileId}:${u.key}`, e.collegeId, `A${o}`);
          if (o === latest) sendNow = ok;
        }
        if (!sendNow) continue;
        const detail = [stageText(u.stage), u.heatNumber ? `Heat ${u.heatNumber}` : '', e.lane ? `Lane ${e.lane}` : '', p.leg ? `Leg ${p.leg}` : '']
          .filter(Boolean)
          .join(' · ');
        const mins = Math.max(1, Math.round(minutesLeft));
        sent += await sendPushToProfiles(
          [p.profileId],
          {
            title: `${u.eventName} — call room in ${mins} min`,
            body: `${detail ? `${detail}. ` : ''}Report to the Call Room by ${fmtTimeIst(u.callRoomAt!)}${u.callRoomEstimated ? ' (approx.)' : ''}. Carry your ID card.`,
            // eventId + offset = the notification tag; the open web page shows the same reminder as a backup
            data: { kind: 'call-room-reminder', key: u.key, eventId: u.eventId, offset: latest },
          },
          { webOnly: true }
        );
      }
    }
  }
  return sent;
}
