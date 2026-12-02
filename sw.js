/* ============================================================
   PAPELITO - service worker
   Sirve para que la app abra aunque no haya señal (en el súper
   a veces no hay). Guarda una copia de los archivos de la app.

   Estrategia "primero la red, si falla la copia":
   - Con internet, siempre trae la versión más nueva (así no te
     quedás con un app.js viejo cuando lo actualizo).
   - Sin internet, usa la copia guardada.
   Cachea los archivos de este sitio y las librerías de Firebase
   (gstatic.com), para que la app arranque sin señal. Los datos
   (firestore.googleapis.com) los maneja el propio Firestore.
   ============================================================ */

const CACHE = 'papelito-v2'; // si cambiás la lista de ARCHIVOS, subí el número
const ARCHIVOS = ['./', 'index.html', 'style.css', 'app.js', 'firebase-config.js', 'almacen-firebase.js', 'manifest.json', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
    e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)));
    self.skipWaiting();
});

self.addEventListener('activate', (e) => {
    // Borra cachés de versiones viejas
    e.waitUntil(
        caches.keys().then((claves) => Promise.all(claves.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    );
    self.clients.claim();
});

self.addEventListener('fetch', (e) => {
    const req = e.request;
    const url = new URL(req.url);
    const esMiSitio = url.origin === self.location.origin;
    const esLibreriaFirebase = url.origin === 'https://www.gstatic.com' && url.pathname.startsWith('/firebasejs/');
    if (req.method !== 'GET' || !(esMiSitio || esLibreriaFirebase)) return;

    e.respondWith(
        fetch(req)
            .then((resp) => {
                const copia = resp.clone();
                caches.open(CACHE).then((c) => c.put(req, copia));
                return resp;
            })
            .catch(() => caches.match(req, { ignoreSearch: true }))
    );
});
