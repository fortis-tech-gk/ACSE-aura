/*
 * Service worker of AURA Athletes on the website (/athlete, scope /athlete/).
 *  - Shows the web push the AURA server sends (call room reminders, call room OPEN, schedule
 *    changes, PED alerts) and tells an open app to refresh.
 *  - Tapping a notification opens the right screen.
 *  - Keeps the app's pages and files so the pass opens with no network at the venue
 *    (the pass data itself is saved by the page in localStorage). The API is never cached here.
 */
const CACHE = 'aura-athletes-v2';
const OFFLINE_FALLBACK = '/athlete/pass';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('aura-athletes-') && k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/aura-api/')) return;

  // App pages, built files and the app's images: network first (always the newest version
  // online), the saved copy when offline — so the pass still opens at a venue with no signal
  const page = req.mode === 'navigate' && url.pathname.startsWith('/athlete');
  const asset = url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/aura-athletes/');
  if (!page && !asset) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      } catch {
        return (await cache.match(req)) || (page ? await cache.match(OFFLINE_FALLBACK) : undefined) || Response.error();
      }
    })()
  );
});

/** Which screen a notification opens */
function targetFor(data) {
  const kind = String((data && data.kind) || '');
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
    // A newer reminder for the same call room replaces the older one
    tag: data.kind === 'call-room-reminder' && data.key ? `reminder-${data.key}` : undefined,
    renotify: data.kind === 'call-room-reminder',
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
