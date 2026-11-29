/*
 * Service worker d'Intothepool.
 * - Pages : réseau d'abord ; sans réseau, la dernière version vue (sinon la page « Hors ligne »).
 *   Les pages ouvertes pendant une journée de compétition restent ainsi consultables au bord du
 *   bassin quand le réseau tombe.
 * - Fichiers de l'app (/_next/static) : cache d'abord, ils ne changent jamais à URL égale.
 * - Séries, résultats, prochaine course : réseau d'abord, dernière réponse en secours.
 * - Notifications push : affichage et ouverture de la page liée.
 */
const VERSION = "v1";
const PAGES = `pages-${VERSION}`;
const STATIC = `static-${VERSION}`;
const DATA = `data-${VERSION}`;
const OFFLINE = "/hors-ligne";
const MAX_PAGES = 80;
const MAX_DATA = 200;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PAGES)
      .then((c) => c.addAll([OFFLINE, "/"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => ![PAGES, STATIC, DATA].includes(k)).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

/** Garde au plus `max` entrées (les plus anciennes partent en premier) */
async function trim(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map((k) => cache.delete(k)));
}

async function networkFirst(request, name, max, fallback) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(name);
      await cache.put(request, response.clone());
      trim(name, max);
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    if (cached) return cached;
    if (fallback) return (await caches.match(fallback)) ?? Response.error();
    return Response.error();
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) (await caches.open(STATIC)).put(request, response.clone());
  return response;
}

const LIVE_DATA = /^\/api\/(heats|results|next-race)\//;

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, PAGES, MAX_PAGES, OFFLINE));
  } else if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request));
  } else if (LIVE_DATA.test(url.pathname)) {
    event.respondWith(networkFirst(request, DATA, MAX_DATA));
  }
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Intothepool", {
      body: data.body || "",
      icon: "/pwa-icon/192",
      badge: "/pwa-icon/192",
      tag: data.tag,
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => w.url === target);
      if (open) return open.focus();
      return self.clients.openWindow(target);
    }),
  );
});
