// Take over from an older version straight away. Nothing is cached here, so
// there's no risk of mixing old and new assets.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

// Reports what happened to a push to the server log. Never includes the
// notification's text, which can name a case.
function report(event, detail) {
  return fetch("/api/client-log", {
    method: "POST",
    keepalive: true,
    body: JSON.stringify({ event, detail: detail || "", ua: self.navigator?.userAgent || "" }),
  }).catch(() => {});
}

// Normalises the two payload formats sent by src/lib/push.ts: our own flat
// one, and Apple's declarative one ({ web_push: 8030, notification }), which
// iOS may hand over parsed as event.notification rather than as event.data.
function readPush(event) {
  let raw = null;
  try {
    raw = event.data?.json() ?? null;
  } catch {
    return { body: event.data?.text() ?? "" };
  }
  const declared = raw?.notification ?? event.notification;
  if (!declared) return raw ?? {};
  return {
    title: declared.title,
    body: declared.body,
    url: declared.data?.url,
    testId: declared.data?.testId,
  };
}

async function show(data) {
  const title = data.title || "CAT Case Tracker";
  const body = data.body || "";
  const extra = { url: data.url || "/cause-list" };
  try {
    await self.registration.showNotification(title, {
      body,
      icon: "/icons/icon-v4-192.png",
      // Android draws the badge from its transparency only, so this must be
      // a white-on-transparent glyph, not the (opaque) app icon.
      badge: "/icons/badge-v1-96.png",
      vibrate: [200, 100, 200, 100, 200],
      data: extra,
    });
  } catch (err) {
    // An option this browser rejects mustn't cost the user the alert.
    await report("push-options-rejected", String(err));
    await self.registration.showNotification(title, { body, data: extra });
  }
}

// Tells the "Send test notification" button the push arrived. On iOS a worker
// woken by a push may not see the open page, so postMessage alone gets lost;
// the page also polls this cache entry, which both sides share.
async function confirmTest(testId) {
  const cache = await caches.open("push-receipts");
  await cache.put(`/push-receipts/${encodeURIComponent(testId)}`, new Response("shown"));
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  for (const client of windows) client.postMessage({ type: "push-shown", testId });
}

self.addEventListener("push", (event) => {
  event.waitUntil(
    (async () => {
      const data = readPush(event);
      const kind = data.testId ? "test" : "alert";
      try {
        await show(data);
      } catch (err) {
        await report("push-show-failed", `${kind} ${err}`);
        throw err;
      }
      await Promise.allSettled([
        data.testId ? confirmTest(data.testId) : null,
        report("push-shown", kind),
      ]);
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
