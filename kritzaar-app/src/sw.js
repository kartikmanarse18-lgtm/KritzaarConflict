/* Keeps the page and the latest stories available offline. Saved audio lives in the 'kritzaar-audio' cache. */
const V = 'kz-shell-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  const data = u.hostname === 'raw.githubusercontent.com' && /\.json$/.test(u.pathname);
  const shell = u.origin === location.origin && (r.mode === 'navigate' || /\.(png|html)$/.test(u.pathname) || u.pathname.endsWith('/'));
  if (!data && !shell) return;
  e.respondWith(fetch(r).then(res => {
    if (res && res.ok) { const c = res.clone(); caches.open(V).then(ch => ch.put(r, c)).catch(() => {}); }
    return res;
  }).catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || Response.error())));
});
