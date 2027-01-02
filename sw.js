/* 튜너 PWA — 오프라인 서비스 워커
   HTML(문서 이동)·매니페스트(*.webmanifest)는 network-first + 캐시 fallback, 아이콘은 cache-first. */
var CACHE_NAME = 'tuner-pwa-v13';
var ASSETS = [
  './',
  './index.html',
  './manifest-v7.webmanifest?v=7',
  './manifest.webmanifest?v=7',
  './tn-icon.svg?v=7',
  './tn-icon-192.png?v=7',
  './tn-icon-512.png?v=7',
  './tn-apple-touch-icon.png?v=7'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) { return cache.addAll(ASSETS); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) {
        return k.indexOf('tuner-pwa-') === 0 && k !== CACHE_NAME;
      }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

/* 항상 네트워크에서 최신본을 받는다 — HTTP 캐시도 쓰지 않는다(cache: 'no-store'). */
function fetchFresh(req, url) {
  try {
    return fetch(new Request(req, { cache: 'no-store' }));
  } catch (e) {
    return fetch(url.href, { cache: 'no-store', credentials: 'same-origin' });
  }
}

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;

  var isDocument = req.mode === 'navigate' || req.destination === 'document';
  var isManifest = url.pathname.endsWith('.webmanifest');

  if (isDocument || isManifest) {
    /* HTML·매니페스트: Network-first — 항상 네트워크에서 최신본을 받아 캐시 갱신, 오프라인일 때만 캐시 fallback */
    var cacheKey = isManifest
      ? (url.pathname.indexOf('/manifest-v7.') !== -1 ? './manifest-v7.webmanifest?v=7' : './manifest.webmanifest?v=7')
      : './index.html';
    event.respondWith(
      fetchFresh(req, url).then(function (res) {
        if (!(res && res.ok)) return res;
        var copy = res.clone();
        return caches.open(CACHE_NAME).then(function (cache) {
          return cache.put(cacheKey, copy);
        }).catch(function () {}).then(function () { return res; });
      }).catch(function () {
        return caches.match(cacheKey, { ignoreSearch: true }).then(function (hit) {
          if (hit) return hit;
          return isManifest ? caches.match(cacheKey) : caches.match('./');
        });
      })
    );
    return;
  }

  /* 아이콘 등: Cache-first, 없으면 네트워크에서 받아 캐시에 채움 */
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match('./index.html');
      });
    })
  );
});

self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
