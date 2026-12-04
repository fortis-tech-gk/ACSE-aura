/** Web-app manifest of AURA Athletes (/athlete), so "Add to Home Screen" installs it as its own app */
export const dynamic = 'force-static';

export function GET() {
  return Response.json(
    {
      id: '/athlete/',
      name: 'AURA Athletes — Dr. ACS-AURA 2026',
      short_name: 'AURA Athletes',
      description: 'Your athlete pass, events, call room reminders, results and standings.',
      start_url: '/athlete/pass',
      scope: '/athlete/',
      display: 'standalone',
      orientation: 'portrait',
      background_color: '#f6f3ec',
      theme_color: '#0f1e3d',
      icons: [
        { src: '/aura-athletes/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/aura-athletes/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      ],
    },
    { headers: { 'Content-Type': 'application/manifest+json' } }
  );
}
