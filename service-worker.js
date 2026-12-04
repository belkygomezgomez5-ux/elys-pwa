const CACHE_NAME = "elys-pwa-v33";
const APP_SHELL = [
  "./",
  "./index.html",
  "./catalogo.html",
  "./nosotros.html",
  "./style.css",
  "./app.js",
  "./admin.html",
  "./admin.js",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./images/hamburguesa.jpg",
  "./images/pasta.jpg",
  "./images/ensalada.jpg",
  "./images/tostadas-aguacate.jpg",
  "./images/limonada.jpg",
  "./images/frappe-cafe.jpg",
  "./images/pastel-chocolate.jpg",
  "./images/pay-limon.jpg",
  "./images/bowl-pollo.jpg"
];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Cache each resource independently so one missing file doesn't block the whole PWA.
    let saved = 0;
    const failedPaths = [];
    await Promise.allSettled(APP_SHELL.map(async path => {
      try {
        const response = await fetch(path, {cache: "reload"});
        if (!response.ok) throw new Error(`No se pudo guardar ${path}`);
        await cache.put(path, response);
        saved += 1;
        const clients = await self.clients.matchAll({includeUncontrolled: true, type: "window"});
        clients.forEach(client => client.postMessage({
          type: "CACHE_PROGRESS", saved, total: APP_SHELL.length
        }));
      } catch (error) {
        failedPaths.push(path);
        const clients = await self.clients.matchAll({includeUncontrolled: true, type: "window"});
        clients.forEach(client => client.postMessage({
          type: "CACHE_PROGRESS", saved, total: APP_SHELL.length, failed: path
        }));
      }
    }));
    const clients = await self.clients.matchAll({includeUncontrolled: true, type: "window"});
    clients.forEach(client => client.postMessage({
      type: "CACHE_FINISHED", saved, total: APP_SHELL.length, failedPaths
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith("sabores-urbanos-") && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const request = event.request;
  event.respondWith((async () => {
    // APIs remotas (api/menu.php, api/geo.php): primero la red y,
    // si no hay conexión, se responde con la última copia guardada.
    const requestUrl = new URL(request.url);
    if (requestUrl.origin === self.location.origin && requestUrl.pathname.includes("/api/")) {
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const apiCache = await caches.open(CACHE_NAME);
          await apiCache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        const cachedApi = await caches.match(request);
        if (cachedApi) return cachedApi;
        return new Response(
          JSON.stringify({source: "offline", ok: false, dishes: [], error: "Sin conexión y sin copia guardada."}),
          {status: 503, headers: {"Content-Type": "application/json; charset=utf-8"}}
        );
      }
    }
    const cache = await caches.open(CACHE_NAME);
    const cached = await caches.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response && response.ok && new URL(request.url).origin === self.location.origin) {
        await cache.put(request, response.clone());
      }
      return response;
    } catch (error) {
      if (request.mode === "navigate") {
        const requestedPath = new URL(request.url).pathname;
        if (requestedPath.endsWith("/nosotros.html")) {
          return (await caches.match("./nosotros.html")) || (await caches.match("./index.html"));
        }
        return (await caches.match("./index.html")) || new Response(
          "La página no está disponible sin conexión. Abre la aplicación una vez con internet para guardarla.",
          {status: 503, headers: {"Content-Type":"text/plain; charset=utf-8"}}
        );
      }
      return new Response("Recurso no disponible sin conexión.", {
        status: 503, headers: {"Content-Type":"text/plain; charset=utf-8"}
      });
    }
  })());
});

/* Notificaciones: al tocar una notificación se abre (o enfoca) la aplicación. */
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil((async () => {
    const allClients = await self.clients.matchAll({type: "window", includeUncontrolled: true});
    const existing = allClients.find(client => "focus" in client);
    if (existing) return existing.focus();
    const target = (event.notification.data && event.notification.data.url) || "./index.html";
    return self.clients.openWindow(target);
  })());
});

/* Notificaciones push (cuando el navegador las recibe desde un servidor). */
self.addEventListener("push", event => {
  const fallback = {title: "Sabores Urbanos", body: "Tienes una novedad en tu pedido."};
  let payload = fallback;
  if (event.data) {
    try {
      payload = {...fallback, ...event.data.json()};
    } catch (error) {
      payload = {...fallback, body: event.data.text()};
    }
  }
  event.waitUntil(self.registration.showNotification(payload.title, {
    body: payload.body,
    icon: "icons/icon-192.png",
    badge: "icons/icon-192.png",
    data: {url: "./index.html"}
  }));
});
