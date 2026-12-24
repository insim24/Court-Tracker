import "server-only";
import webpush from "web-push";

export type StoredSubscription = { endpoint: string; p256dh: string; auth: string };

export type PushPayload = {
  title: string;
  body: string;
  /** Path within the app to open, e.g. "/cause-list". */
  url: string;
  testId?: string;
};

export type PushResult =
  | { ok: true; status: number }
  // `expired`: the push service says this subscription no longer exists, so
  // its row should be deleted.
  | { ok: false; expired: boolean; error: string };

// Apple devices get the declarative format (iOS 18.4+): the system can show it
// by itself if the service worker fails to. `mutable` still lets our worker
// handle it first; older iOS just passes it to the worker as plain data.
// `navigate` must be an absolute URL, hence `origin`.
function encodePayload(isApple: boolean, payload: PushPayload, origin: string): string {
  if (!isApple) return JSON.stringify(payload);
  const { title, body, url, testId } = payload;
  return JSON.stringify({
    web_push: 8030,
    mutable: true,
    notification: {
      title,
      body,
      navigate: new URL(url, origin).href,
      data: { url, testId },
    },
  });
}

export async function sendPush(
  sub: StoredSubscription,
  payload: PushPayload,
  origin: string,
): Promise<PushResult> {
  const subject = process.env.VAPID_SUBJECT;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!subject || !publicKey || !privateKey) {
    return {
      ok: false,
      expired: false,
      error: "Push isn't configured on the server (missing VAPID settings).",
    };
  }

  const service = new URL(sub.endpoint).hostname;
  const kind = payload.testId ? "test" : "alert";
  try {
    const res = await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      encodePayload(service.endsWith("push.apple.com"), payload, origin),
      {
        vapidDetails: { subject, publicKey, privateKey },
        // High urgency wakes a dozing phone; a hearing alert is useless once
        // it's an hour old, so don't let the push service hold it longer.
        urgency: "high",
        TTL: 60 * 60,
        timeout: 10_000,
      },
    );
    console.log(`[push] ${kind} ${service} HTTP ${res.statusCode}`);
    return { ok: true, status: res.statusCode };
  } catch (err) {
    const { statusCode, body } = err as { statusCode?: number; body?: string };
    console.error(
      `[push] ${kind} ${service} FAILED HTTP ${statusCode ?? "none"}`,
      body || (err instanceof Error ? err.message : err),
    );
    return {
      ok: false,
      expired: statusCode === 404 || statusCode === 410,
      error: statusCode
        ? `The push service rejected the message (HTTP ${statusCode}).`
        : "Couldn't reach the push service.",
    };
  }
}
