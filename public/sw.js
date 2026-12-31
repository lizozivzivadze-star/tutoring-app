// service worker. ერთადერთი, რასაც ვქეშავთ, აპის გახსნის ეკრანია (launch.html: ცოცხალი
// ტვინიონი), რომ გახსნისთანავე გამოჩნდეს და სერვერს არ ელოდოს.
// ყველა სხვა მოთხოვნა ჩვეულებრივ ქსელში გადის.
const LAUNCH_URL = "/launch.html";
const LAUNCH_CACHE = "tvinion-launch-3"; // launch.html-ის შეცვლისას ნომერი გაზარდეთ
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
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.mode !== "navigate" || request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname !== "/" || url.search) return;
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
