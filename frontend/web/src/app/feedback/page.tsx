import type { Metadata } from 'next';
import { Navbar } from '@/components/layout/Navbar';
import { supabaseAdmin } from '@/lib/supabase';
import { fetchAllRows } from '@/lib/db-fetch-all';
import MeetFeedbackForm from './MeetFeedbackForm';
import '../info-page.css';
import './feedback.css';

export const metadata: Metadata = {
  title: 'Meet Feedback · Dr. ACS-AURA 2026',
  description: 'Tell Dr. ACS College of Engineering how the 28th VTU State Level Inter-Collegiate Athletic Meet went.',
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
          <div className="info-kicker">Dr. ACS AURA 2026</div>
          <h1>Feedback Form</h1>
          <p className="info-sub">
            28th State Level VTU Inter-Collegiate Athletic Meet · 7–10 December 2026 · Dr. ACS College of Engineering, Bengaluru.
            <br />
            Please take two minutes to tell us how the meet went.
          </p>
        </header>
        <MeetFeedbackForm colleges={colleges} />
      </main>
    </div>
  );
}
