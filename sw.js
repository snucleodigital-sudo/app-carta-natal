/* Service worker de Núcleo Carta Natal: guarda la app para que funcione sin conexión.
   Al publicar cambios, sube el número de VERSION para que los teléfonos descarguen la nueva. */
const VERSION = 'v80';
const CACHE = 'carta-natal-' + VERSION;
const ARCHIVOS = [
  './',
  './index.html',
  './numerologia.html',
  './kin.html',
  './kin.v79.js',
  './data/kin.json',
  './diario.html',
  './diario.v79.js',
  './tiradas.v75.js',
  './paginas.v79.js',
  './paginas.v71.css',
  './baraja.v43.js',
  './cartadia.v75.js',
  './data/tarot.json',
  './data/tiradas.json',
  './privacidad.html',
  './terminos.html',
  './manifest.webmanifest',
  './fonts/fuentes.css',
  './cuenta.v75.js',
  './tema.v50.css',
  './fecha.v46.js',
  './asistente.v80.js',
  './recompensa.v80.js',
  './resumendia.v78.js',
  './guardar.v41.js',
  './tarjeta.v40.js',
  './compartir.v48.js',
  './procesos.v69.js',
  './encarta.v72.js',
  './servicios.html',
  './servicios.v77.js',
  './lib/supabase/supabase.js',
  './fonts/instrumentserif-normal-latin.woff2',
  './fonts/instrumentserif-normal-latin-ext.woff2',
  './fonts/instrumentserif-italic-latin.woff2',
  './fonts/instrumentserif-italic-latin-ext.woff2',
  './fonts/nunitosans-normal-latin.woff2',
  './fonts/nunitosans-normal-latin-ext.woff2',
  './fonts/pinyonscript-normal-latin.woff2',
  './fonts/pinyonscript-normal-latin-ext.woff2',
  './fonts/notosanssymbols-latin-6.woff2',
  './fonts/notosanssymbols-latin-ext-5.woff2',
  './fonts/notosanssymbols-symbols-4.woff2',
  './icons/favicon-v2.svg',
  './icons/favicon-32-v2.png',
  './icons/apple-touch-icon-v2.png',
  './icons/icono-192-v2.png',
  './icons/icono-512-v2.png',
  './icons/icono-maskable-512-v2.png',
  './lib/motor/motor.js',
  './lib/motor/astronomy.min.js',
  './lib/motor/quiron.js',
  './data/ciudades.txt',
  './data/enciclopedia.json',
  './data/numerologia.json'
];
// Los textos Pro no van en la lista: sin cobro se guardan la primera vez que se piden
// (data/enciclopedia-pro.json) y con cobro llegan del servidor solo a quien es Pro.

// Al abrir la app tras una actualización, la página llega nueva pero lo demás aún sale de la copia anterior:
// por eso los .js y tema.vXX.css cambian de nombre cada vez que cambia su contenido.
// 'reload' = pedir cada archivo al servidor, sin usar la copia del navegador.
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('carta-natal-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // La página: primero internet (para ver cambios), si no hay, la copia guardada.
  if (req.mode === 'navigate') {
    if (/\/(cupones|estadisticas|solicitudes)\.html$/.test(new URL(req.url).pathname)) return;   // páginas de administración: siempre de internet
    // Cada página se guarda con su propio nombre (index.html, numerologia.html, privacidad.html o terminos.html).
    const m = new URL(req.url).pathname.match(/\/(numerologia|kin|diario|servicios|privacidad|terminos)\.html$/);
    const pagina = m ? `./${m[1]}.html` : './index.html';
    const deInternet = () => fetch(req).then(r => {
      if (r.ok) { const copia = r.clone(); caches.open(CACHE).then(c => c.put(pagina, copia)); }
      return r;
    }).catch(() => caches.match(pagina, { ignoreSearch: true }));
    // Al pasar de una pestaña a otra dentro de la app sale la copia guardada, sin esperar a internet.
    // Al abrir la app (o al volver de un correo o del pago) se sigue pidiendo primero a internet.
    const deLaApp = !!req.referrer && new URL(req.referrer).origin === location.origin;
    e.respondWith(deLaApp ? caches.open(CACHE).then(c => c.match(pagina, { ignoreSearch: true })).then(hit => hit || deInternet()) : deInternet());
    return;
  }
  // Lo demás (motor, ciudades, fuentes, iconos): primero la copia guardada.
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(r => {
    if (r.ok && /\/data\/enciclopedia-pro\.json$/.test(new URL(req.url).pathname)) { const copia = r.clone(); caches.open(CACHE).then(c => c.put(req, copia)); }
    return r;
  })));
});
