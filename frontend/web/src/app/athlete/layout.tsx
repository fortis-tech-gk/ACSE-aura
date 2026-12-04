import type { Metadata, Viewport } from 'next';
import './athlete.css';
import { Providers } from './_components/Providers';

/**
 * AURA Athletes on the website: the same app as the Android / iOS build (pass, events, results,
 * standings, stay & meals, PED login), for iPhones without the app. Add it to the Home Screen
 * for notifications (iOS 16.4+) — see lib/athlete-app/push.ts.
 */
export const metadata: Metadata = {
  title: 'AURA Athletes',
  description: 'Your Dr. ACS-AURA 2026 athlete pass, events, call room reminders, results and standings.',
  manifest: '/athlete/manifest.webmanifest',
  applicationName: 'AURA Athletes',
  appleWebApp: { capable: true, title: 'AURA Athletes', statusBarStyle: 'black-translucent' },
  icons: {
    icon: [{ url: '/aura-athletes/icon-192.png', sizes: '192x192', type: 'image/png' }],
    apple: [{ url: '/aura-athletes/apple-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0f1e3d',
};

export default function AthleteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* Cinzel: the ID card's display face, used for titles (only the athlete app needs it) */}
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@700;900&display=swap" precedence="default" />
      <Providers>{children}</Providers>
    </>
  );
}
