/* Adds the two headers that let the heavy machines use threads. A plain file host
   can't send them itself. Nothing is stored here and nothing is sent anywhere. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (new URL(request.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(request).then((res) => {
      // a redirect or an answer without a body has to be passed on as it is
      if (res.type === "opaqueredirect" || res.status === 0) return res;
      const headers = new Headers(res.headers);
      headers.set("Cross-Origin-Opener-Policy", "same-origin");
      headers.set("Cross-Origin-Embedder-Policy", "require-corp");
      headers.set("Cross-Origin-Resource-Policy", "same-origin");
      const { status, statusText } = res;
      return new Response([204, 205, 304].includes(status) ? null : res.body, { status, statusText, headers });
    }),
  );
});
