'use client';
import React, { useEffect } from 'react';
import { AthleteSessionProvider } from '@/lib/athlete-app/session';
import { PedSessionProvider } from '@/lib/athlete-app/ped-session';
import { registerServiceWorker, warmOfflineCopy } from '@/lib/athlete-app/push';

/** Both logins of the app (athlete, college PED) and the service worker (push + offline pass) */
export function Providers({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    registerServiceWorker().then(() => warmOfflineCopy());
  }, []);
  return (
    <AthleteSessionProvider>
      <PedSessionProvider>
        <div className="aa">{children}</div>
      </PedSessionProvider>
    </AthleteSessionProvider>
  );
}
