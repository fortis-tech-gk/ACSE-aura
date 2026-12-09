import type { Metadata } from 'next';
import Link from 'next/link';
import { Navbar } from '@/components/layout/Navbar';
import { loadAttendanceColleges, type AttendanceCollege } from '@/lib/attendance-certificates';
import CollegeSearch from './CollegeSearch';
import PrintButton from './PrintButton';
import './attendance.css';

/**
 * Public attendance certificates (layout of docs/Attandance.docx): pick a college, see one
 * certificate per PED / team staff member on the Dr. ACSCE letterhead, print it or download the PDF.
 * Only colleges that attended (checked in, or an athlete reported at a roll call) are listed.
 */
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Attendance Certificates · Dr. ACS-AURA 2026',
  robots: { index: false, follow: false },
};

function Certificate({ college, person }: { college: AttendanceCollege; person: { name: string; designation: string } | null }) {
  return (
    <article className="ac-paper">
      <img className="ac-header" src="/attendance/letterhead-header.jpg" alt="Dr. ACS College of Engineering letterhead" />
      <div className="ac-content">
        <h2 className="ac-title">ATTENDANCE CERTIFICATE</h2>
        <p className="ac-body">
          This is to certify that <strong>{person?.name || '______________________________'}</strong>,{' '}
          {person?.designation || 'Physical Education Director'}, <strong>{college.line},</strong> has attended the VTU{' '}
          <strong>
            28<sup>th</sup> State Level Inter Collegiate Athletic Meet 2026-27
          </strong>{' '}
          along with the college athletic team
          {college.men + college.women > 0 && (
            <>
              {' '}of {college.men > 0 && <strong>{college.men} Men</strong>}
              {college.men > 0 && college.women > 0 && ' and '}
              {college.women > 0 && <strong>{college.women} Women</strong>} athletes
            </>
          )}
          , organized by Dr. ACS College of Engineering, Bengaluru on 07<sup>th</sup>{' '}
          to 10<sup>th</sup> December, 2026.
        </p>
        {/* Right after the text: the principal's signature, then the office seal */}
        <div className="ac-sign-row">
          <img className="ac-college-seal" src="/attendance/college-seal.png" alt="Seal of Dr. ACS College of Engineering, Bengaluru" />
          <div className="ac-sign">
            <img className="ac-sign-sig" src="/attendance/principal-signature.png" alt="Principal's signature" />
            <img className="ac-sign-seal" src="/attendance/principal-seal.png" alt="Seal: Principal, Dr. ACS College of Engineering, Bengaluru" />
          </div>
        </div>
      </div>
      <img className="ac-footer" src="/attendance/letterhead-footer.png" alt="" />
    </article>
  );
}

export default async function AttendanceCertificatesPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { c } = await searchParams;
  const code = (c || '').trim().toUpperCase();

  let colleges: AttendanceCollege[] = [];
  let failed = false;
  try {
    colleges = await loadAttendanceColleges();
  } catch (err) {
    console.error('attendance certificates:', err);
    failed = true;
  }
  const college = code ? colleges.find((x) => x.code.toUpperCase() === code) : undefined;
  const pdfHref = college ? `/attendance-certificates/pdf?c=${encodeURIComponent(college.code)}` : '';

  return (
    <>
      <div className="ac-screen">
        <Navbar />
      </div>
      <main className="ac-wrap">
        <header className="ac-head ac-screen">
          <p className="ac-kicker">Dr. ACS-AURA 2026 · 28th VTU Inter-Collegiate Athletic Meet</p>
          <h1>Attendance Certificates</h1>
          <p>
            Find your college to print or download the attendance certificate of its Physical Education Director and
            team staff. Colleges appear here once they have attended the meet.
          </p>
        </header>

        {failed ? (
          <p className="ac-empty ac-screen">Certificates are not available right now. Try again in a moment.</p>
        ) : (
          <div className="ac-screen">
            <CollegeSearch colleges={colleges.map((x) => ({ code: x.code, name: x.name, count: x.people.length }))} selected={college?.code || ''} />
            {code && !college && (
              <p className="ac-empty">No attendance certificate for “{code}”. The college may not have attended yet.</p>
            )}
            {!college && colleges.length > 0 && (
              <p className="ac-all">
                {colleges.length} colleges ·{' '}
                <a href="/attendance-certificates/pdf?all=1">Download all certificates (PDF)</a>
              </p>
            )}
          </div>
        )}

        {college && (
          <section className="ac-result">
            <div className="ac-toolbar ac-screen">
              <div>
                <div className="ac-college">{college.name}</div>
                <div className="ac-meta">
                  {college.code} · {college.people.length || 1} certificate{(college.people.length || 1) === 1 ? '' : 's'}
                  {college.people.length === 0 && ' (no PED name registered, name left blank)'}
                </div>
              </div>
              <div className="ac-actions">
                <PrintButton />
                <a className="ac-btn ac-btn-outline" href={pdfHref}>
                  Download PDF
                </a>
                <Link className="ac-link" href="/attendance-certificates">
                  Other college
                </Link>
              </div>
            </div>
            <div className="ac-papers">
              {college.people.length === 0 ? (
                <Certificate college={college} person={null} />
              ) : (
                college.people.map((p) => <Certificate key={p.name} college={college} person={p} />)
              )}
            </div>
          </section>
        )}
      </main>
    </>
  );
}
