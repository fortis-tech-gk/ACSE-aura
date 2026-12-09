import type { Metadata, Viewport } from 'next';
import '../athlete/athlete.css';
import { Providers } from '../athlete/_components/Providers';

export const metadata: Metadata = {
  title: 'PED App Feedback · AURA Athletes',
  description: 'College PEDs: rate the AURA Athletes app (ACS AURA × Fortis) and tell us what to improve.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0f1e3d' };

/** No login needed; a PED already logged in on /athlete gets their college picked */
export default function FeedbackPedLayout({ children }: { children: React.ReactNode }) {
  return <Providers>{children}</Providers>;
}
