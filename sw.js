/* PDF 듀얼뷰어 — service worker for the web (PWA) build.
   App-shell cache per version: everything the page needs is served from the cache of the installed
   version, so the app opens offline and never mixes files of two versions. A new version (new sw.js)
   installs in the background; the page then offers "새로고침" and calls skipWaiting.
   Also receives PDFs shared from other apps (Web Share Target, POST ./share). */
const VERSION = "1.17.0";
const CACHE = 'pdv-' + VERSION;
const CORE = ["./","manifest.webmanifest","lib/pdf-lib.min.js","lib/dmp.js","lib/pdfjs.js","lib/worker.js","lib/cmaps.js","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512.png","icons/maskable-512.png"];          // needed to open and show PDFs: cached on install
const LAZY = ["lib/tesseract.min.js","lib/ocrEngine.js","lib/ocrKor.js","lib/ocrEng.js","lib/mailLib.js","manual.html"];          // OCR engine and data, manual: cached in the background / on first use

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(CORE);
    c.addAll(LAZY).catch(() => {});            // best effort; anything missed is cached when first used
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('pdv-') && k !== CACHE && k !== 'pdv-share') await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });

async function takeShare(req) {
  const fd = await req.formData(), c = await caches.open('pdv-share');
  for (const k of await c.keys()) await c.delete(k);
  let n = 0;
  for (const f of fd.getAll('pdf')) {
    if (!f || typeof f === 'string') continue;
    await c.put(new Request(`share/${n++}`), new Response(f, { headers: { 'content-type': f.type || 'application/pdf', 'x-name': encodeURIComponent(f.name || `공유-${n}${{ 'message/rfc822': '.eml', 'image/jpeg': '.jpg', 'image/png': '.png', 'image/gif': '.gif', 'image/webp': '.webp', 'image/bmp': '.bmp', 'image/tiff': '.tif', 'text/html': '.html' }[f.type] || '.pdf'}`) } }));
  }
  return Response.redirect(`./?share=${n}`, 303);
}

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.method === 'POST' && url.pathname.endsWith('/share')) { e.respondWith(takeShare(req)); return; }
  if (req.method !== 'GET') return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await c.match('./') : null);
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok && res.type === 'basic') c.put(req, res.clone()).catch(() => {});
    return res;
  })());
});
