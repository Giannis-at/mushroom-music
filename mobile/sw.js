// 蘑菇音乐移动端 Service Worker
// 只缓存应用壳（HTML/CSS/JS/manifest/icon），API 与音频始终走网络。

const CACHE_NAME = 'mushroom-mobile-v4';
const APP_SHELL = [
  './',
  './index.html',
  './css/mobile.css',
  './js/api.js',
  './js/app.js',
  './manifest.webmanifest',
  './icon.svg',
  './logo-mushroom.svg',
  './mushroom-mark.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

// 业务接口与音频流不进入缓存
function isDynamicRequest(url) {
  return url.pathname.startsWith('/api/')
    || url.pathname.startsWith('/media/audio/')
    || url.pathname.includes('/api/stream/');
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (isDynamicRequest(url)) return;

  // 页面导航：网络优先，离线回退应用壳 index.html
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME)
            .then((cache) => cache.put('./index.html', copy))
            .catch(() => {});
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          return (await cache.match(request))
            || (await cache.match('./index.html'))
            || (await cache.match('./'))
            || Response.error();
        })
    );
    return;
  }

  // 静态资源：缓存优先，后台补写缓存
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME)
              .then((cache) => cache.put(request, copy))
              .catch(() => {});
          }
          return response;
        })
        .catch(() => caches.match('./index.html'));
    })
  );
});
