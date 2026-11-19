// Clean-up worker. The first version of this site (a different app) installed an offline
// cache on some phones/browsers, which kept showing the old pages. This worker deletes
// every cache, removes itself, and reloads open tabs. This site has no offline mode.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
      await self.registration.unregister();
      const clients = await self.clients.matchAll({ type: "window" });
      clients.forEach((c) => c.navigate(c.url));
    })(),
  );
});
