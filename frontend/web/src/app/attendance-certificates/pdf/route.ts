import { loadAttendanceColleges } from '@/lib/attendance-certificates';
import { buildAttendancePdf } from '@/lib/attendance-pdf';

/**
 * PDF of attendance certificates. Public, like the page.
 *   ?c=<college code>  one college (a page per person)
 *   ?all=1             every college that attended
 */
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = (url.searchParams.get('c') || '').trim().toUpperCase();
  const all = url.searchParams.get('all') === '1';

  const colleges = await loadAttendanceColleges();
  const chosen = all ? colleges : colleges.filter((c) => c.code.toUpperCase() === code);
  if (!chosen.length) {
    return new Response(all ? 'No college has attended yet.' : 'College not found, or it has not attended the meet.', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  const bytes = await buildAttendancePdf(chosen);
  const fileName = all ? 'Attendance-Certificates-All-Colleges.pdf' : `Attendance-Certificate-${chosen[0].code.replace(/[^A-Za-z0-9_-]/g, '')}.pdf`;
  return new Response(Buffer.from(bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${url.searchParams.get('view') === '1' ? 'inline' : 'attachment'}; filename="${fileName}"`,
      'Cache-Control': 'public, max-age=60',
    },
  });
}
