'use client';
import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAthleteSession } from '@/lib/athlete-app/session';
import { usePedSession } from '@/lib/athlete-app/ped-session';
import { AppFeedbackForm } from '../_components/AppFeedbackForm';
import { AppHeader, Loading, Screen } from '../_components/ui';

/**
 * ACS AURA x Fortis app feedback on the website (migration 0090). A logged-in PED answers for the
 * college, otherwise the logged-in athlete. Opened from More, the PED page, the pop-up and the
 * "Give feedback" notification.
 */
export default function FeedbackScreen() {
  const athlete = useAthleteSession();
  const ped = usePedSession();
  const router = useRouter();
  const role = ped.status === 'signedIn' ? 'ped' : athlete.status === 'signedIn' ? 'athlete' : null;
  const loading = athlete.status === 'loading' || ped.status === 'loading';

  useEffect(() => {
    if (!loading && !role) router.replace('/athlete/login');
  }, [loading, role, router]);

  if (!role) return <Loading />;
  return (
    <Screen
      header={<AppHeader back eyebrow="ACS AURA × Fortis" title="App Feedback" subtitle={role === 'ped' ? 'For the college PED' : 'Tell us how the app worked for you'} />}
    >
      <AppFeedbackForm role={role} />
    </Screen>
  );
}
