const CACHE = "smart-walk-v3";
const SHELL = ["./", "manifest.json", "icon-192.png", "icon-512.png"];
const LIBS = [
  "https://cdn.tailwindcss.com/3.4.17",
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js",
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js",
  "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js",
  "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap"
];

function isLib(url) {
  return (
    url.hostname === "cdn.tailwindcss.com" ||
    (url.hostname === "www.gstatic.com" && url.pathname.startsWith("/firebasejs/")) ||
    url.hostname === "fonts.googleapis.com" ||
    url.hostname === "fonts.gstatic.com"
  );
}

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then(async (c) => {
      // Each file is saved on its own, so one missing file can never stop the install
      await Promise.all(SHELL.map((u) => c.add(u).catch(() => {})));
      await Promise.all(
        LIBS.map((u) =>
          fetch(u, { mode: "no-cors" }).then((r) => c.put(u, r)).catch(() => {})
        )
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Libraries and fonts: use the saved copy, refresh it in the background
  if (url.origin !== location.origin) {
    if (!isLib(url)) return; // Firebase data, Google login etc. go straight to the network
    e.respondWith(
      caches.match(req).then((hit) => {
        const net = fetch(req)
          .then((res) => {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
            return res;
          })
          .catch(() => hit);
        return hit || net;
      })
    );
    return;
  }

  // The app itself: network first, saved copy when offline
  e.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        return res;
      })
      .catch(() =>
        caches.match(req, { ignoreSearch: true })
          .then((r) => r || caches.match("./", { ignoreSearch: true }))
          .then((r) => r || caches.match("index.html", { ignoreSearch: true }))
      )
  );
});
