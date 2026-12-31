// service worker. ერთადერთი, რასაც ვქეშავთ, აპის გახსნის ეკრანია (launch.html: ცოცხალი
// ტვინიონი), რომ გახსნისთანავე გამოჩნდეს და სერვერს არ ელოდოს.
// ყველა სხვა მოთხოვნა ჩვეულებრივ ქსელში გადის.
const LAUNCH_URL = "/launch.html";
const LAUNCH_CACHE = "tvinion-launch-4"; // launch.html-ის შეცვლისას ნომერი გაზარდეთ
const APP_CACHE = "tvinion-app"; // ნიშანი, რომ ამ მოწყობილობაზე აპი გამოიყენება (install-provider.tsx)

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches
      .open(LAUNCH_CACHE)
      .then((c) => c.add(new Request(LAUNCH_URL, { cache: "reload" })))
      .catch(() => {})
  );
});
self.addEventListener("activate", (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("tvinion-launch-") && k !== LAUNCH_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .catch(() => {})
      .then(() => self.clients.claim())
  )
);

// აპის ხატულა "/"-ს ხსნის: თუ აპი აქ უკვე გამოყენებულია, ჯერ გახსნის ეკრანი ჩანს
// (ის თავად გადადის დაფაზე). თუ რამე ვერ მოხერხდა — ჩვეულებრივი გზა.
async function launch(request) {
  try {
    const app = await caches.match("/__app", { cacheName: APP_CACHE });
    const page = app && (await caches.match(LAUNCH_URL, { cacheName: LAUNCH_CACHE }));
    if (page) return page;
  } catch {}
  return fetch(request);
}

// გახსნის ეკრანი (launch.html) დაფის გვერდს აქედან ითხოვს, სანამ ტვინიონი მოძრაობს. გვერდი მხოლოდ
// მეხსიერებაში, ერთი გამოყენებისთვის ინახება: გადასვლისას უკვე მზად არის და ეკრანი არ იყინება.
const READY_MAX_AGE = 15000;
let ready = null;
async function prepare(to) {
  const target = new URL(to, self.location.origin);
  if (target.origin !== self.location.origin) throw new Error("origin");
  const res = await fetch(target.href, { credentials: "same-origin" });
  const final = new URL(res.url);
  if (!res.ok || final.origin !== self.location.origin) throw new Error("page");
  const html = await res.text();
  const path = final.pathname + final.search;
  ready = { path, html, at: Date.now() };
  return new Response(html, { headers: { "content-type": "text/plain; charset=utf-8", "x-url": path } });
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === "/__launch") {
    event.respondWith(
      prepare(url.searchParams.get("to") || "/?go").catch(() => new Response("", { status: 503 }))
    );
    return;
  }
  if (request.mode !== "navigate") return;
  const page = ready;
  ready = null;
  if (page && page.path === url.pathname + url.search && Date.now() - page.at < READY_MAX_AGE) {
    event.respondWith(new Response(page.html, { headers: { "content-type": "text/html; charset=utf-8" } }));
    return;
  }
  if (url.pathname !== "/" || url.search) return;
  event.respondWith(launch(request));
});

// push notification: „Tvinion: მასწავლებლის ტესტი მოგივიდათ :)“ +
// აიქონზე წითელი წრე გაუკეთებელი ტესტების რაოდენობით
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {}
  const title = data.title || "Tvinion";
  const tasks = [
    self.registration.showNotification(title, {
      body: data.body || "მასწავლებლის ტესტი მოგივიდათ :)",
      icon: "/icons/icon-192.png?v=2",
      tag: "new-test",
      renotify: true,
      vibrate: [200, 100, 200],
      data: { url: data.url || "/dashboard/student" },
    }),
  ];
  if (typeof data.badge === "number" && self.navigator.setAppBadge) {
    tasks.push(
      (data.badge > 0
        ? self.navigator.setAppBadge(data.badge)
        : self.navigator.clearAppBadge()
      ).catch(() => {})
    );
  }
  event.waitUntil(Promise.all(tasks));
});

// notification-ზე დაჭერა: აპი იხსნება მოსწავლის გვერდზე
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/dashboard/student";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ("focus" in client) {
          client.navigate(url).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
