import { Alert, Platform } from 'react-native';
import { router } from 'expo-router';
import { notify } from '@/lib/officials/confirm';

/** What the server did after a heat was finalized (backend/src/utils/progression.ts) */
type FinalizeResult = {
  stage?: string;
  roundComplete?: boolean;
  waitingFor?: number[];
  /** Photo finish MANUAL mode for this event: the app builds no next round */
  photoFinishManual?: boolean;
  nextRound?: { manual?: boolean; note?: string; nextStage: string; heats?: { heatNumber: number; entries: number }[]; qualified?: number; skipped?: string } | null;
  pointsAwarded?: { placers_awarded?: number } | null;
  recordsBroken?: RecordBroken[];
};

/** A result in this heat that beats the VTU / national record (backend/src/utils/records.ts) */
type RecordBroken = {
  kind: 'VTU' | 'NATIONAL';
  event: string;
  who: string;
  bib: number | null;
  college: string | null;
  mark: string;
  oldMark: string;
  oldHolder: string | null;
  oldYear: number | null;
  windAssisted: number | null;
};

const KIND_NAME = { NATIONAL: 'NATIONAL RECORD', VTU: 'VTU MEET RECORD' } as const;

/** One block per record: kind, who (bib, college): new mark, then the old record and a wind warning */
function recordLines(list: RecordBroken[]): string {
  return list
    .map((r) => {
      const tag = [r.bib != null ? `bib ${r.bib}` : null, r.college].filter(Boolean).join(', ');
      const old = `old record ${r.oldMark}${r.oldHolder ? ` by ${r.oldHolder}` : ''}${r.oldYear ? ` (${r.oldYear})` : ''}`;
      const wind = r.windAssisted != null ? `\n⚠ Wind +${r.windAssisted.toFixed(1)} m/s: over +2.0, so it does not count as a record.` : '';
      return `${KIND_NAME[r.kind]}\n${r.who}${tag ? ` (${tag})` : ''}: ${r.mark}\n${old}${wind}`;
    })
    .join('\n\n');
}

const STAGE_NAME: Record<string, string> = { SEMI_FINAL: 'the semi-final', FINAL: 'the final' };

/** Tell the referee what happened, then go back to the home screen, which briefs the next heat */
export function afterFinalize(d: FinalizeResult | undefined, heatId: string) {
  const lines = ['Results are published to the live results, the leaderboard and the athletes’ app.'];
  if (d?.pointsAwarded) lines.push('Championship points are awarded.');
  if (d?.nextRound?.manual) {
    lines.push(`Round complete: ${d.nextRound.qualified} qualified. ${d.nextRound.note}`);
  } else if (d?.photoFinishManual && d.roundComplete === false && d.waitingFor?.length) {
    lines.push(`Heat ${d.waitingFor.join(', ')} still to finish. Photo finish MANUAL mode: the next round is typed in Admin > Photo Finish.`);
  } else if (d?.nextRound?.heats?.length) {
    const n = d.nextRound.heats.length;
    lines.push(`Round complete: ${d.nextRound.qualified} qualified for ${STAGE_NAME[d.nextRound.nextStage] || d.nextRound.nextStage} (first 2 of each heat). ${n === 1 ? 'The heat is' : `${n} heats are`} drawn with lanes.`);
  } else if (d?.nextRound?.skipped) {
    lines.push(d.nextRound.skipped);
  } else if (d && d.roundComplete === false && d.waitingFor?.length) {
    lines.push(`The next round is drawn when heat ${d.waitingFor.join(', ')} ${d.waitingFor.length === 1 ? 'is' : 'are'} finalized too.`);
  }
  const done = () => {
    notify('Results finalized', lines.join('\n\n'));
    router.replace({ pathname: '/officials', params: { finished: heatId } });
  };
  const recs = d?.recordsBroken || [];
  if (!recs.length) return done();
  // Record popup first; the usual summary follows when the referee taps OK
  const title = `🏆 RECORD BROKEN — ${recs[0].event}`;
  const body = `${recordLines(recs)}\n\nTell the technical delegate / announcer. The record is checked and ratified by the meet office.`;
  if (Platform.OS === 'web') {
    notify(title, body);
    return done();
  }
  Alert.alert(title, body, [{ text: 'OK', onPress: done }], { cancelable: false });
}
