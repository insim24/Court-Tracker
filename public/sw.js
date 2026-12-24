self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "CAT Case Tracker", body: event.data?.text() ?? "" };
  }

  const title = data.title || "CAT Case Tracker";
  const options = {
    body: data.body || "",
    icon: "/icons/icon-v2-192.png",
    badge: "/icons/icon-v2-192.png",
    data: { url: data.url || "/cause-list" },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/cause-list";
  event.waitUntil(
    self.clients.matchAll({ type: "window" }).then((clients) => {
      for (const client of clients) {
        if (client.url.includes(url) && "focus" in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(url);
      }
    }),
  );
});
