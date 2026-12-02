import { requireAdmin } from '@/lib/auth-guard';
import { listTeamStaffAction } from '@/app/actions/team-staff';
import TeamStaffClient from './TeamStaffClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Team Staff — VTU SportsOS Admin',
};

export default async function AdminTeamStaffPage() {
  await requireAdmin();
  const entries = await listTeamStaffAction();
  return <TeamStaffClient entries={entries} />;
}
