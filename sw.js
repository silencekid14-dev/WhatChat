
// Change whatchat-v3 to whatchat-v4
const C = 'whatchat-v4', FILES = ['./', 'index.html', 'style.css', 'app.js', 'manifest.json', 'icon.svg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // never cache Supabase calls
  e.respondWith(fetch(e.request).then(r => { const x = r.clone(); caches.open(C).then(c => c.put(e.request, x)); return r; }).catch(() => caches.match(e.request)));
});

/* ---------- Notifications ---------- */

// Tap on a notification -> focus the app (or open it) and jump to the chat
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const room = e.notification.data && e.notification.data.room;
  const url = room ? './?room=' + encodeURIComponent(room) : './';
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of list) {
      if (new URL(c.url).origin !== self.location.origin) continue;
      await c.focus();
      if (room) c.postMessage({ type: 'open-room', room });
      return;
    }
    if (self.clients.openWindow) await self.clients.openWindow(url);
  })());
});

// Web Push hook (works already if you later add a push server / edge function)
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  const room = (d.data && d.data.room) || d.room || null;
  e.waitUntil(self.registration.showNotification(d.title || 'WhatChat', {
    body: d.body || 'New message',
    icon: 'icon.svg',
    badge: 'icon.svg',
    tag: d.tag || 'whatchat',
    renotify: true,
    data: { room }
  }));
});