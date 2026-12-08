import type { Metadata, Viewport } from 'next';
import '../athlete/athlete.css';
import { Providers } from '../athlete/_components/Providers';

export const metadata: Metadata = {
  title: 'PED App Feedback · AURA Athletes',
  description: 'College PEDs: rate the AURA Athletes app (ACS AURA × Fortis) and tell us what to improve.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0f1e3d' };

/** Same logins as /athlete (the PED login is shared), so a PED logged in there is logged in here */
export default function FeedbackPedLayout({ children }: { children: React.ReactNode }) {
  return <Providers>{children}</Providers>;
}
