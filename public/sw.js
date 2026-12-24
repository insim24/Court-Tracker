// Take over from an older version straight away. Nothing is cached here, so
// there's no risk of mixing old and new assets.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data?.json() ?? {};
  } catch {
    data = { body: event.data?.text() ?? "" };
  }

  event.waitUntil(
    (async () => {
      await self.registration.showNotification(data.title || "CAT Case Tracker", {
        body: data.body || "",
        icon: "/icons/icon-v4-192.png",
        // Android draws the badge from its transparency only, so this must be
        // a white-on-transparent glyph, not the (opaque) app icon.
        badge: "/icons/badge-v1-96.png",
        vibrate: [200, 100, 200, 100, 200],
        data: { url: data.url || "/cause-list" },
      });
      // Lets the "Send test notification" button confirm arrival.
      if (data.testId) {
        const windows = await self.clients.matchAll({
          type: "window",
          includeUncontrolled: true,
        });
        for (const client of windows) {
          client.postMessage({ type: "push-shown", testId: data.testId });
        }
      }
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/cause-list", self.location.origin);

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      // Prefer a window already on the page, else reuse any app window.
      const onPage = windows.find((c) => new URL(c.url).pathname === target.pathname);
      const client = onPage ?? windows[0];
      if (client) {
        try {
          const focused = await client.focus();
          if (!onPage) await focused.navigate(target.href);
          return;
        } catch {
          // Couldn't focus or navigate that window; open a new one instead.
        }
      }
      await self.clients.openWindow(target.href);
    })(),
  );
});
