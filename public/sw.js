// service worker: Chrome/Android-ის ზოგ ვერსიაში აპლიკაციად
// დაინსტალირებადობისთვის სჭირდება fetch handler. არაფერს ვქეშავთ და
// არაფერს ვაჩერებთ — ყველა მოთხოვნა ჩვეულებრივ ქსელში გადის.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});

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
