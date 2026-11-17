// Service worker: offline fallback for pages, cache for static assets and photos, web push.
const VERSION = "v2";
const STATIC = `static-${VERSION}`;
const PAGES = `pages-${VERSION}`;
const OFFLINE = "/offline.html";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(STATIC).then((c) => c.addAll([OFFLINE, "/icons/icon-192.png"])));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => !k.endsWith(VERSION)).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // immutable assets and uploaded photos: cache first
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/api/img/") || url.pathname.startsWith("/icons/")) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) caches.open(STATIC).then((c) => c.put(req, res.clone()));
            return res;
          }),
      ),
    );
    return;
  }
  if (url.pathname.startsWith("/api/")) return;

  // pages: network first (with two quick retries for flaky mobile connections),
  // then the last version we saw, then the offline page
  if (req.mode === "navigate") {
    e.respondWith(
      fetchRetry(req, 2)
        .then((res) => {
          if (res.ok && !url.pathname.includes("/messages")) caches.open(PAGES).then((c) => c.put(req, res.clone()));
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match(OFFLINE))),
    );
  }
});

async function fetchRetry(req, retries) {
  for (let i = 0; ; i++) {
    try {
      return await fetch(req);
    } catch (err) {
      if (i >= retries) throw err;
      await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
  }
}

self.addEventListener("push", (e) => {
  let data = { title: "Flatmate", body: "", url: "/" };
  try {
    data = { ...data, ...e.data.json() };
  } catch {}
  e.waitUntil(
    self.registration.showNotification(data.title, { body: data.body, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", data: { url: data.url } }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = e.notification.data?.url || "/";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) if (c.url === url && "focus" in c) return c.focus();
      return self.clients.openWindow(url);
    }),
  );
});
