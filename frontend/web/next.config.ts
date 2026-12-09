import type { NextConfig } from "next";

// Identifies this deployment. Inlined into the client bundle and served by /api/build-id, so an
// open tab can tell when a newer version has been deployed and ask the user to refresh.
const BUILD_ID = process.env.VERCEL_GIT_COMMIT_SHA || String(Date.now());

// AURA Athletes on the website (/athlete) calls the same Express API as the app through
// /aura-api, so the API needs no CORS setup for the website. Staging: set AURA_API_URL.
const AURA_API_URL = (process.env.AURA_API_URL || 'https://aura-api-1080803822966.asia-south1.run.app').replace(/\/+$/, '');

const nextConfig: NextConfig = {
  // AURA_API_URL is inlined so server actions (admin Send notification) reach the right API
  env: { NEXT_PUBLIC_BUILD_ID: BUILD_ID, AURA_API_URL },
  async rewrites() {
    return [{ source: '/aura-api/:path*', destination: `${AURA_API_URL}/api/:path*` }];
  },
  async headers() {
    return [
      {
        // The service worker must always be fetched fresh, so app updates reach phones
        source: '/athlete-sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
        ],
      },
    ];
  },
  // The attendance certificate PDF reads its letterhead images from disk on the server
  outputFileTracingIncludes: {
    '/attendance-certificates/pdf': ['./public/attendance/**/*'],
    '/admin/fee-receipts/pdf': ['./public/attendance/**/*'],
  },
  allowedDevOrigins: ['*', '*.ngrok-free.dev', '*.ngrok.io', 'manmade-navigator-hurled.ngrok-free.dev'],
  images: {
    // Athlete photos live in Supabase storage. Anything else is refused by /_next/image, so the
    // optimizer cannot be used as a free proxy for arbitrary internet images.
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
      },
    ],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb',
    },
    // Keep visited dynamic pages in the browser's router cache for 30s, so switching back to an
    // admin / squad page is instant. Server actions that call revalidatePath() still clear it,
    // so a page you just changed always shows fresh data.
    // `static` covers prefetched page skeletons (loading.tsx): kept for 60s (default 5 minutes).
    staleTimes: {
      dynamic: 30,
      static: 60,
    },
  },
};

export default nextConfig;
