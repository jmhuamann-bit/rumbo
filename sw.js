/* Service worker de Rumbo: guarda la aplicación para que abra sin conexión.
   Solo toca archivos propios (mismo origen). Las llamadas a api.github.com van
   siempre directo a la red: tus datos nunca se guardan en esta caché. */
const CACHE = 'rumbo-v1';
const ARCHIVOS = [
  './', 'index.html', 'estilos.css', 'manifest.webmanifest',
  'iconos/icono.svg', 'iconos/icono-192.png', 'iconos/icono-512.png', 'iconos/icono-maskable-512.png', 'iconos/apple-touch-icon.png',
  'src/app.js', 'src/tema.js', 'src/almacen.js', 'src/github.js', 'src/motor.js', 'src/fechas.js', 'src/ui.js',
  'src/graficos.js', 'src/ics.js', 'src/exportar.js', 'src/hojas.js',
  'src/vistas/comunes.js', 'src/vistas/hoy.js', 'src/vistas/mes.js', 'src/vistas/areas.js', 'src/vistas/ingles.js',
  'src/vistas/programa.js', 'src/vistas/finanzas.js', 'src/vistas/vida.js', 'src/vistas/nutrir.js', 'src/vistas/ajustes.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Red primero (siempre la versión más nueva); la caché solo si no hay conexión.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith((async () => {
    try {
      const res = req.mode === 'navigate' ? await fetch(req) : await fetch(req, { cache: 'no-cache' });
      if (res.ok && res.type === 'basic') {
        const copia = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copia)).catch(() => {});
      }
      return res;
    } catch {
      const guardada = await caches.match(req, { ignoreSearch: true });
      if (guardada) return guardada;
      if (req.mode === 'navigate') return (await caches.match('index.html')) || Response.error();
      return Response.error();
    }
  })());
});
