import type { Metadata } from 'next';
import { Navbar } from '@/components/layout/Navbar';
import { listCollegesForStaffFormAction } from '@/app/actions/team-staff';
import TeamStaffForm from './TeamStaffForm';
import '../info-page.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Team Staff Details · Dr. ACS-AURA 2026',
  description: 'PEDs, team managers and coaches of participating colleges: send your details and photo for the Dr. ACS-AURA 2026 athletic meet.',
  robots: { index: false, follow: false },
};

export default async function TeamStaffPage() {
  const colleges = await listCollegesForStaffFormAction();

  return (
    <div className="info-page">
      <Navbar />
      <main className="info-main" style={{ maxWidth: 640 }}>
        <header className="info-head">
          <div className="info-kicker">Team officials</div>
          <h1>Team Staff Details</h1>
          <p className="info-sub">
            For PEDs, team managers, coaches and other staff coming with a college team. One form per person.
          </p>
        </header>
        <TeamStaffForm colleges={colleges} />
      </main>
    </div>
  );
}
