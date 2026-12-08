'use client';
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { usePedSession, PED_PUSH_PATH, type Gender } from '@/lib/athlete-app/ped-session';
import { usePedData } from '@/lib/athlete-app/hooks';
import { confirmDialog } from '@/lib/athlete-app/misc';
import { AppHeader, Card, ErrorBox, Icon, ListRow, Loading, Screen, Segmented, colors } from '../_components/ui';
import { NotifyCard } from '../_components/NotifyCard';
import { FeedbackPrompt } from '../_components/FeedbackPrompt';
import { PedAttendance } from '../_components/ped/PedAttendance';
import { PedReserves } from '../_components/ped/PedReserves';
import { PedRelays } from '../_components/ped/PedRelays';
import { PedResults, type ResultsView } from '../_components/ped/PedResults';

type Section = 'callroom' | 'reserves' | 'relays' | 'results';
const SECTIONS: { key: Section; label: string }[] = [
  { key: 'callroom', label: 'Call room' },
  { key: 'reserves', label: 'Reserves' },
  { key: 'relays', label: 'Relays' },
  { key: 'results', label: 'Results' },
];
const PATHS: Record<Section, string> = {
  callroom: '/ped/attendance',
  reserves: '/ped/entries',
  relays: '/ped/entries',
  results: '/ped/results',
};

export default function PedHome() {
  const { status, info, gender, setGender, logout, token } = usePedSession();
  const router = useRouter();
  const [section, setSection] = useState<Section>('callroom');
  const [resultsView, setResultsView] = useState<ResultsView>('mine');
  // Attendance refreshes every 30 s while open (all results every 60 s); the others on refresh / after a change
  const allResults = section === 'results' && resultsView === 'all';
  const path = allResults ? '/ped/results/all' : `${PATHS[section]}?gender=${gender}`;
  const data = usePedData<any>(path, section === 'callroom' ? 30_000 : allResults ? 60_000 : 0);

  // A college with one squad only: never sit on the empty one (e.g. a remembered choice)
  const genders = (info?.squads || []).map((s) => s.gender);
  const gendersKey = genders.join(',');
  useEffect(() => {
    if (genders.length && !genders.includes(gender)) setGender(genders[0]);
  }, [gendersKey, gender, setGender]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (status === 'signedOut') router.replace('/athlete/login');
  }, [status, router]);

  if (status !== 'signedIn') return <Loading />;

  const genderOptions: { key: Gender; label: string }[] = (['men', 'women'] as Gender[])
    .filter((g) => genders.length === 0 || genders.includes(g))
    .map((g) => ({ key: g, label: g === 'men' ? 'Men' : 'Women' }));

  async function onLogout() {
    if (confirmDialog('Log out?', 'You will stop getting call room and result alerts on this device.')) {
      await logout();
      router.replace('/athlete/login');
    }
  }

  return (
    <Screen
      header={
        <AppHeader
          eyebrow="PED · AURA Athletes"
          title={info?.college.name || 'College PED'}
          subtitle={info?.college.code}
          onRefresh={data.reload}
          refreshing={data.loading}
          right={
            <button type="button" onClick={onLogout} aria-label="Log out" className="aa-icon-btn">
              <Icon name="logout" size={20} color={colors.goldBright} />
            </button>
          }
        >
          {genderOptions.length > 1 ? (
            <div style={{ marginTop: 10 }}>
              <Segmented value={gender} options={genderOptions} onChange={setGender} />
            </div>
          ) : null}
        </AppHeader>
      }
    >
      <NotifyCard token={token} path={PED_PUSH_PATH} />

      <Card className="flush">
        <ListRow icon="calendar" title="Order of Events" subtitle="Full schedule, MQS, VTU and national records" href="/athlete/order-of-events" />
        <div className="aa-divider" style={{ marginLeft: 70 }} />
        <ListRow icon="run" title="March Past Order" subtitle="Order of the 134 colleges at the opening ceremony" href="/athlete/march-past" />
        <div className="aa-divider" style={{ marginLeft: 70 }} />
        <ListRow icon="star" title="Give Feedback" subtitle="Rate the app for PEDs and tell us what to improve" href="/athlete/feedback" />
      </Card>
      <FeedbackPrompt role="ped" href="/athlete/feedback" />

      <Segmented value={section} options={SECTIONS} onChange={setSection} />

      {data.error ? <ErrorBox>{data.error}</ErrorBox> : null}

      {section === 'callroom' && <PedAttendance data={data.data} />}
      {section === 'reserves' && <PedReserves data={data.data} gender={gender} onChanged={data.reload} />}
      {section === 'relays' && <PedRelays data={data.data} gender={gender} onChanged={data.reload} />}
      {section === 'results' && <PedResults view={resultsView} onView={setResultsView} data={data.data} collegeId={info?.college.id} />}
    </Screen>
  );
}
