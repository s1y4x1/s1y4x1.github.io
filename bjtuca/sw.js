const cacheName = 'bjtuca-shell-v1';
const assets = ['./','./?launch=1','install.js','manifest.webmanifest','icon.svg','16.png','128.png'];
self.addEventListener('install',event => event.waitUntil(
  caches.open(cacheName).then(cache => cache.addAll(assets)).then(()=>self.skipWaiting())
));
self.addEventListener('activate',event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event => {
  if (event.request.method !== 'GET' || !assets.some(file=>new URL(file,self.location).href === event.request.url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    try {
      const response = await fetch(event.request);
      if (response.ok) {
        await cache.put(event.request,response.clone());
        return response;
      }
    } catch {}
    return await cache.match(event.request) || Response.error();
  })());
});
