// Updates reach users automatically: files are fetched fresh (network first), so you do NOT
// need to change this version every time. Only bump it if you ever add/remove files in FILES.
const C = 'whatchat-v7', FILES = ['./', 'index.html', 'style.css', 'app.js', 'i18n.js', 'manifest.json', 'icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // never cache Supabase calls
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const x = r.clone(); caches.open(C).then(c => c.put(e.request, x)); return r; }).catch(() => caches.match(e.request)));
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

// Push from the server (supabase/functions/push). Works with the app fully closed.
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  const room = (d.data && d.data.room) || d.room || null;
  e.waitUntil((async () => {
    const isIOS = /iPhone|iPad|iPod/.test(self.navigator.userAgent);
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (!isIOS && wins.some(w => w.visibilityState === 'visible' && w.focused)) return;

    await self.registration.showNotification(d.title || 'WhatChat', {
      body: d.body || 'New message',
      icon: 'icon-192.png',
      badge: 'icon-192.png',
      tag: d.tag || 'whatchat',
      renotify: true,
      data: { room }
    });

    // Set the Home Screen badge on iOS (and Android) while the app is closed
    if ('setAppBadge' in self.navigator) {
      const notifs = await self.registration.getNotifications();
      const count = d.unread || notifs.length || 1;
      await self.navigator.setAppBadge(count).catch(() => {});
    }
  })());
});
