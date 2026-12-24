import "server-only";
import webpush from "web-push";

export type StoredSubscription = { endpoint: string; p256dh: string; auth: string };

export type PushPayload = {
  title: string;
  body: string;
  url: string;
  testId?: string;
};

export type PushResult =
  | { ok: true }
  // `expired`: the push service says this subscription no longer exists, so
  // its row should be deleted.
  | { ok: false; expired: boolean; error: string };

export async function sendPush(
  sub: StoredSubscription,
  payload: PushPayload,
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

  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
      {
        vapidDetails: { subject, publicKey, privateKey },
        // High urgency wakes a dozing phone; a hearing alert is useless once
        // it's an hour old, so don't let the push service hold it longer.
        urgency: "high",
        TTL: 60 * 60,
        timeout: 10_000,
      },
    );
    return { ok: true };
  } catch (err) {
    const { statusCode, body } = err as { statusCode?: number; body?: string };
    console.error("Push send failed:", statusCode ?? err, body ?? "");
    return {
      ok: false,
      expired: statusCode === 404 || statusCode === 410,
      error: statusCode
        ? `The push service rejected the message (HTTP ${statusCode}).`
        : "Couldn't reach the push service.",
    };
  }
}
