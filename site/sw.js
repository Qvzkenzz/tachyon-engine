// Keeps the editor working without the internet. New versions are fetched first whenever there is a connection.
const NAME = 'tachyon-editor-9cf7fa0701',
  FILES = [
    'editor.html',
    'editor.css',
    'editor.js',
    'editor-font.woff2',
    'tachyon.min.js',
    'play.html',
    'play.js',
    'rapier3d.js',
    'tachyon-mesh.js',
    'icon-192.png',
    'icon-512.png',
    'editor.webmanifest',
  ];
addEventListener('install', e => {
  e.waitUntil(
    caches
      .open(NAME)
      .then(c => Promise.allSettled(FILES.map(f => c.add(new Request(f, { cache: 'reload' })))))
      .then(() => skipWaiting()),
  );
});
addEventListener('activate', e => {
  e.waitUntil(
    caches
      .keys()
      .then(k => Promise.all(k.filter(n => n.startsWith('tachyon-editor-') && n !== NAME).map(n => caches.delete(n))))
      .then(() => clients.claim()),
  );
});
addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (
    e.request.method !== 'GET' ||
    u.origin !== location.origin ||
    !(FILES.includes(u.pathname.split('/').pop()) || u.pathname.includes('/start/'))
  )
    return;
  e.respondWith(
    (async () => {
      const c = await caches.open(NAME),
        have = await c.match(u.pathname.split('/').pop() === 'editor.html' ? 'editor.html' : e.request, { ignoreSearch: true }),
        net = fetch(e.request).then(r => {
          if (r.ok) c.put(u.pathname.split('/').pop() === 'editor.html' ? 'editor.html' : e.request, r.clone());
          return r;
        });
      if (!have) return net;
      const slow = new Promise(r => setTimeout(() => r(have), 2500));
      return Promise.race([net.catch(() => have), slow]);
    })(),
  );
});
