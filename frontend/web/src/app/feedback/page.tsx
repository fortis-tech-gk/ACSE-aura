import type { Metadata } from 'next';
import { Navbar } from '@/components/layout/Navbar';
import { supabaseAdmin } from '@/lib/supabase';
import { fetchAllRows } from '@/lib/db-fetch-all';
import MeetFeedbackForm from './MeetFeedbackForm';
import { FortisContact } from '@/components/FortisContact';
import { FORTIS_NAME } from '@/lib/fortis-contact';
import '../info-page.css';
import './feedback.css';

export const metadata: Metadata = {
  title: 'Meet Feedback · Fortis Softwares and Services',
  description: 'Tell Fortis Softwares and Services how the 28th VTU State Level Inter-Collegiate Athletic Meet (Dr. ACS AURA 2026) went.',
};

// College names for the suggestion list; refreshed hourly
export const revalidate = 3600;

export default async function FeedbackPage() {
  let colleges: string[] = [];
  try {
    const rows = await fetchAllRows<{ name: string }>(() => supabaseAdmin.from('colleges').select('name').order('name').order('id') as any);
    colleges = Array.from(new Set(rows.map((r) => r.name).filter(Boolean)));
  } catch {
    // the form still works with free text
  }
  return (
    <div className="info-page">
      <Navbar />
      <main className="info-main">
        <header className="info-head">
          <div className="info-kicker">{FORTIS_NAME}</div>
          <h1>Feedback Form</h1>
          <p className="info-sub">
            Dr. ACS AURA 2026 · 28th State Level VTU Inter-Collegiate Athletic Meet · 7–10 December 2026.
            <br />
            Please take two minutes to tell us how the meet and our tech support went.
          </p>
        </header>
        <FortisContact />
        <MeetFeedbackForm colleges={colleges} />
      </main>
    </div>
  );
}
