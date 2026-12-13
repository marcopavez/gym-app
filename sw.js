// sw.js — caché con versión para que la app funcione sin conexión.
// Subir la versión al cambiar cualquier archivo, para que los teléfonos descarguen la nueva.
const CACHE = 'gym-v1';

const ARCHIVOS = [
  './', './index.html', './styles.css', './app.js', './db.js', './logic.js', './ui.js',
  './timer.js', './grafico.js',
  './views/hoy.js', './views/progreso.js', './views/historial.js', './views/rutina.js', './views/datos.js',
  './manifest.json', './rutina.json', './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' salta la caché HTTP (GitHub Pages cachea 10 min): así una versión nueva no guarda archivos viejos.
  const pedidos = ARCHIVOS.map((url) => new Request(url, { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(pedidos)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  // Borra las cachés de versiones anteriores.
  event.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((c) => c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((enCache) => {
      if (enCache) return enCache;
      return fetch(request).catch(() => (request.mode === 'navigate' ? caches.match('./index.html') : Response.error()));
    })
  );
});
