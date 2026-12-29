/* 答题 · 离线缓存 Service Worker */
const CACHE = 'quiz-practice-v3.1.0';
const HTML_KEY = './index.html';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './apple-touch-icon.png',
  './favicon-32.png',
  './favicon.ico',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];

function isHtmlRequest(req, url) {
  if (req.mode === 'navigate') return true;
  if (url.pathname.endsWith('/index.html') || url.pathname.endsWith('/')) return true;
  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(
        ASSETS.map((u) =>
          fetch(new Request(u, { cache: 'reload' })).then((res) => {
            if (!res || !res.ok) throw new Error('Failed to fetch ' + u);
            return cache.put(u, res);
          })
        )
      )
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 手动检查更新等带 ?t= 参数的请求直接走网络，绕过缓存
  if (url.searchParams.has('t')) {
    event.respondWith(fetch(req, { cache: 'no-store' }));
    return;
  }

  if (isHtmlRequest(req, url)) {
    // 联网优先（3.5s 超时回退本地缓存），避免 iOS PWA 长期卡在旧版本
    const netPromise = fetch(new Request(req.url, { cache: 'no-cache' })).then((res) => {
      if (res && res.ok && res.type === 'basic') {
        const copy = res.clone();
        return caches.open(CACHE).then((c) => c.put(HTML_KEY, copy)).then(() => res);
      }
      return res;
    }).catch(() => null);

    // 同步挂到 event.waitUntil，确保超时回退后 SW 仍等待网络响应完成并写入缓存
    event.waitUntil(netPromise);

    event.respondWith(
      new Promise((resolve) => {
        let settled = false;
        const finish = (res) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(res);
        };

        const timer = setTimeout(() => {
          caches.match(HTML_KEY).then((hit) => {
            if (hit) finish(hit);
          });
        }, 3500);

        netPromise.then((res) => {
          if (res) {
            finish(res);
            return;
          }
          caches.match(HTML_KEY).then((hit) => {
            finish(hit || new Response('离线状态下无法加载页面，请联网后重试。', {
              status: 503,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' }
            }));
          });
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      });
    })
  );
});
