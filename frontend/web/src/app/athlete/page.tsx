'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAthleteSession } from '@/lib/athlete-app/session';
import { usePedSession } from '@/lib/athlete-app/ped-session';
import { Loading } from './_components/ui';

/** Start: a PED login opens the PED screens, an athlete login the pass, otherwise the login */
export default function AthleteIndex() {
  const { status } = useAthleteSession();
  const ped = usePedSession();
  const router = useRouter();
  useEffect(() => {
    if (status === 'loading' || ped.status === 'loading') return;
    if (ped.status === 'signedIn') router.replace('/athlete/ped');
    else router.replace(status === 'signedIn' ? '/athlete/pass' : '/athlete/login');
  }, [status, ped.status, router]);
  return <Loading />;
}
