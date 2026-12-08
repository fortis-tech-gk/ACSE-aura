/*
 * Service worker of AURA Athletes on the website (/athlete, scope /athlete/).
 *  - Shows the web push the AURA server sends (call room reminders, call room OPEN, schedule
 *    changes, PED alerts) and tells an open app to refresh. Tapping one opens the right screen.
 *  - Weak or no network at the venue: every app screen and its files are saved on the phone
 *    (all screens once, right after install), so the app opens and switches screens with no
 *    signal. Online it always loads the newest version, but if the network is slow to answer it
 *    shows the saved copy after a few seconds and updates it in the background.
 *    (The pass / schedule data itself is saved by the page; the API is never cached here.)
 */
const VERSION = 'v3';
const CACHE = `aura-athletes-${VERSION}`;
const FONT_CACHE = 'aura-athletes-fonts';
const OFFLINE_FALLBACK = '/athlete/pass';
/** Slow network: show the saved copy after this long, keep loading the new one in the background */
const SLOW_MS = 3500;
const SCREENS = [
  '/athlete/pass',
  '/athlete/events',
  '/athlete/performance',
  '/athlete/leaderboard',
  '/athlete/more',
  '/athlete/stay',
  '/athlete/settings',
  '/athlete/certificate',
  '/athlete/rules',
  '/athlete/help',
  '/athlete/emergency',
  '/athlete/feedback',
  '/athlete/login',
  '/athlete/ped',
  '/athlete/ped/login',
];

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('aura-athletes-') && k !== CACHE && k !== FONT_CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

/** Save every screen and the files it needs (once per deploy; the page asks when it is idle) */
async function warm(build) {
  const cache = await caches.open(CACHE);
  const done = await cache.match('/__warm');
  if (done && (await done.text()) === build) return;
  const assets = new Set();
  for (const path of SCREENS) {
    try {
      const res = await fetch(path, { credentials: 'same-origin' });
      if (!res.ok) continue;
      const html = await res.clone().text();
      await cache.put(path, res);
      for (const m of html.matchAll(/\/_next\/static\/[^"'\s)\\]+/g)) assets.add(m[0]);
    } catch {
      return; // network gone: try again on the next app start
    }
  }
  for (const url of assets) {
    if (await cache.match(url)) continue;
    try {
      const res = await fetch(url);
      if (res.ok) await cache.put(url, res);
    } catch {
      return;
    }
  }
  await cache.put('/__warm', new Response(build));
}

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'warm') event.waitUntil(warm(String(event.data.build || '')));
});

/** Network first, with the saved copy when offline — or when the network is too slow to answer */
async function networkFirst(event, req, fallbackUrl) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
  const network = fetch(req).then(async (res) => {
    if (res.ok) await cache.put(req, res.clone());
    return res;
  });
  // Keep the download (and the cache update) going after a saved copy has been shown
  event.waitUntil(network.then(() => undefined, () => undefined));
  if (saved) {
    const slow = new Promise((resolve) => setTimeout(() => resolve(saved), SLOW_MS));
    return Promise.race([network.catch(() => saved), slow]);
  }
  try {
    return await network;
  } catch {
    return (fallbackUrl && (await cache.match(fallbackUrl))) || Response.error();
  }
}

/** Fonts never change: the saved copy first */
async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') await cache.put(req, res.clone());
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // The website's Google Fonts (loaded by every page): never wait on them twice
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(cacheFirst(req, FONT_CACHE).catch(() => Response.error()));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/aura-api/')) return;

  if (req.mode === 'navigate' && url.pathname.startsWith('/athlete')) {
    event.respondWith(networkFirst(event, req, OFFLINE_FALLBACK));
    return;
  }
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/aura-athletes/')) {
    event.respondWith(networkFirst(event, req, null));
  }
});

// --------------------------------------------------------------------------------------------
// Push
// --------------------------------------------------------------------------------------------

/** Which screen a notification opens */
function targetFor(data) {
  const kind = String((data && data.kind) || '');
  // Admin announcement with a chosen screen (migration 0089)
  const screen = String((data && data.screen) || '');
  if (screen === 'order-of-events') return '/athlete/order-of-events';
  if (screen === 'events') return '/athlete/events';
  if (screen === 'feedback') return '/athlete/feedback';
  if (kind.startsWith('ped-')) return '/athlete/ped';
  if (kind.startsWith('call-room') || kind.includes('schedule') || kind.includes('heat')) return '/athlete/events';
  return '/athlete/pass';
}

self.addEventListener('push', (event) => {
  let msg = {};
  try {
    msg = event.data ? event.data.json() : {};
  } catch {
    msg = { title: 'AURA Athletes', body: event.data ? event.data.text() : '' };
  }
  const data = msg.data || {};
  const title = msg.title || 'AURA Athletes';
  const options = {
    body: msg.body || '',
    data: { ...data, url: targetFor(data) },
    icon: '/aura-athletes/icon-192.png',
    badge: '/aura-athletes/icon-192.png',
    // Reminders: one per event and minutes-before. The open page shows the same reminder itself
    // as a backup (same tag), so whichever comes second replaces the first without a second alert.
    tag: data.kind === 'call-room-reminder' && data.eventId ? `reminder-${data.eventId}-${data.offset}` : undefined,
  };
  event.waitUntil(
    (async () => {
      await self.registration.showNotification(title, options);
      const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of open) c.postMessage({ type: 'aura-push', data });
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/athlete/pass';
  event.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of open) {
        if (new URL(c.url).pathname.startsWith('/athlete')) {
          await c.focus();
          if ('navigate' in c) await c.navigate(url).catch(() => {});
          return;
        }
      }
      await self.clients.openWindow(url);
    })()
  );
});
