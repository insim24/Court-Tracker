"use client";

import { useEffect, useState } from "react";
import { sendTestPush, subscribeToPush, unsubscribeFromPush } from "@/app/actions";

const VAPID_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error(message)), ms)),
  ]);
}

// serviceWorker.ready never settles if registration failed, so register
// (a no-op when already registered) to surface the error, and cap the wait.
async function getRegistration(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register("/sw.js");
  return withTimeout(
    navigator.serviceWorker.ready,
    10_000,
    "The app's background service didn't start. Reload the page and try again.",
  );
}

// A subscription is tied to the VAPID key it was made with; one made with a
// different key can't be sent to, and blocks subscribing again.
function usesCurrentKey(sub: PushSubscription): boolean {
  const key = sub.options.applicationServerKey;
  if (!key || !VAPID_KEY) return true;
  const current = urlBase64ToUint8Array(VAPID_KEY);
  const existing = new Uint8Array(key);
  return existing.length === current.length && existing.every((b, i) => b === current[i]);
}

async function save(sub: PushSubscription) {
  const json = sub.toJSON();
  const { error } = await subscribeToPush({
    endpoint: sub.endpoint,
    keys: { p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" },
  });
  if (error) throw new Error(`Couldn't save this device: ${error}`);
}

// Returns this device's subscription, creating it if needed, and makes sure
// it's in the database.
async function ensureSubscribed(): Promise<PushSubscription> {
  if (!VAPID_KEY) {
    throw new Error("Push notifications aren't configured (missing VAPID key).");
  }
  const reg = await getRegistration();
  let sub = await reg.pushManager.getSubscription();
  if (sub && !usesCurrentKey(sub)) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(VAPID_KEY) as BufferSource,
  });
  await save(sub);
  return sub;
}

// Resolves true once the service worker reports it displayed this test,
// either by message or (iOS often loses those) by the receipt it leaves in
// the shared cache. See confirmTest in public/sw.js.
async function waitForArrival(testId: string, signal: AbortSignal): Promise<boolean> {
  let arrived = false;
  const onMessage = (event: MessageEvent) => {
    if (event.data?.type === "push-shown" && event.data.testId === testId) arrived = true;
  };
  navigator.serviceWorker.addEventListener("message", onMessage);
  const receipt = `/push-receipts/${encodeURIComponent(testId)}`;
  const deadline = Date.now() + 30_000;
  try {
    while (!signal.aborted) {
      // Read the clock before the check: the page may have been frozen past
      // the deadline while the user was looking at the notification.
      const timedOut = Date.now() > deadline;
      if (!arrived) arrived = Boolean(await caches.match(receipt).catch(() => undefined));
      if (arrived || timedOut) break;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    return arrived;
  } finally {
    navigator.serviceWorker.removeEventListener("message", onMessage);
    void caches.delete("push-receipts").catch(() => {});
  }
}

type Status =
  | "checking"
  | "unsupported"
  | "needs-install" // iOS, not opened from the home screen
  | "subscribed"
  | "unsubscribed"
  | "denied";

export function PushSubscribeButton() {
  const [status, setStatus] = useState<Status>("checking");
  const [busy, setBusy] = useState<"toggle" | "test" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    async function check() {
      const isIos =
        /iphone|ipad|ipod/i.test(navigator.userAgent) ||
        // iPadOS reports itself as a Mac.
        (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
      const isStandalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as unknown as { standalone?: boolean }).standalone === true;

      if (isIos && !isStandalone) {
        setStatus("needs-install");
        return;
      }
      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        setStatus("unsupported");
        return;
      }
      if (Notification.permission === "denied") {
        setStatus("denied");
        return;
      }

      const reg = await getRegistration();
      const existing = await reg.pushManager.getSubscription();
      if (!existing || !usesCurrentKey(existing)) {
        setStatus("unsubscribed");
        return;
      }
      setStatus("subscribed");
      // The browser can stay subscribed after the database row is gone;
      // re-save so alerts really do reach this device.
      await save(existing);
    }
    check().catch((err) => {
      setStatus((s) => (s === "checking" ? "unsubscribed" : s));
      setError(err instanceof Error ? err.message : "Couldn't check notifications.");
    });
  }, []);

  async function run(kind: "toggle" | "test", task: () => Promise<void>) {
    setBusy(kind);
    setError(null);
    setMessage(null);
    try {
      await task();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  // Must be the first thing awaited after the tap, or iOS refuses to ask.
  async function askPermission(): Promise<boolean> {
    const permission = await Notification.requestPermission();
    if (permission === "granted") return true;
    if (permission === "denied") setStatus("denied");
    else setError("Notifications weren't allowed. Tap again and choose Allow.");
    return false;
  }

  const enable = () =>
    run("toggle", async () => {
      if (!(await askPermission())) return;
      await ensureSubscribed();
      setStatus("subscribed");
    });

  const disable = () =>
    run("toggle", async () => {
      const reg = await getRegistration();
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        const result = await unsubscribeFromPush(sub.endpoint);
        if (result.error) throw new Error(result.error);
        await sub.unsubscribe();
      }
      setStatus("unsubscribed");
    });

  const sendTest = () =>
    run("test", async () => {
      if (!(await askPermission())) return;
      let sub = await ensureSubscribed();
      setStatus("subscribed");

      const testId = crypto.randomUUID();
      const abort = new AbortController();
      const arrival = waitForArrival(testId, abort.signal);
      try {
        let result = await sendTestPush(sub.endpoint, testId);
        if (result.expired) {
          // The push service dropped this subscription: make a fresh one.
          await sub.unsubscribe();
          setStatus("unsubscribed");
          sub = await ensureSubscribed();
          setStatus("subscribed");
          result = await sendTestPush(sub.endpoint, testId);
        }
        if (result.error) throw new Error(result.error);
        setMessage("Sent. Waiting for it to arrive…");
        if (await arrival) {
          setMessage("Delivered to this device. Check your notifications.");
        } else {
          setMessage(
            `The push service accepted it (HTTP ${result.status}), but the app couldn't confirm it was shown. If you can see the notification, alerts are working. If not, check that notifications are allowed for this app in your phone's settings and that Focus or Do Not Disturb is off.`,
          );
        }
      } finally {
        abort.abort();
      }
    });

  if (status === "checking") return null;

  if (status === "needs-install") {
    return (
      <p className="max-w-md text-sm text-muted" role="status">
        On iPhone and iPad, notifications only work from the installed app
        (iOS 16.4 or later). Tap Share, then <strong>Add to Home Screen</strong>,
        open the app from your home screen and come back to this page.
      </p>
    );
  }

  if (status === "unsupported") {
    return (
      <p className="max-w-md text-sm text-muted" role="status">
        <strong>This browser doesn&apos;t support push notifications.</strong>{" "}
        On Android or a computer, open this page in an up-to-date Chrome, Edge
        or Firefox, not inside another app and not in a private window. On
        iPhone, update to iOS 16.4 or later.
      </p>
    );
  }

  if (status === "denied") {
    return (
      <p className="text-error max-w-md text-sm" role="status">
        Notifications are blocked for this site. Allow them in your browser or
        phone settings, then reload this page.
      </p>
    );
  }

  const subscribed = status === "subscribed";
  return (
    <div className="flex flex-col items-start gap-1.5 sm:items-end">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={subscribed ? disable : enable}
          disabled={busy !== null}
          className={`btn ${subscribed ? "btn-secondary" : "btn-soft"}`}
        >
          {busy === "toggle"
            ? "Working…"
            : subscribed
              ? "Alerts on · turn off"
              : "Enable hearing alerts"}
        </button>
        <button
          type="button"
          onClick={sendTest}
          disabled={busy !== null}
          className="btn btn-soft"
        >
          {busy === "test" ? "Sending…" : "Send test notification"}
        </button>
      </div>
      <div aria-live="polite" className="max-w-md text-xs sm:text-right">
        {message && <span className="text-success">{message}</span>}
        {error && <span className="text-error">{error}</span>}
      </div>
    </div>
  );
}
