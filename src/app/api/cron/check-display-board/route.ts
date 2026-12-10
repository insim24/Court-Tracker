import { NextRequest, NextResponse } from "next/server";
import webpush from "web-push";
import { createBackgroundClient } from "@/lib/supabase/background";
import {
  getTrackedListingsForDate,
  type TrackedListing,
} from "@/lib/causelist-matching";
import { fetchDisplayBoard } from "@/lib/adapters/cgat-displayboard";
import { BENCHES, type Bench } from "@/lib/benches";
import { todayIso } from "@/lib/date";

// How many serials ahead counts as "coming up soon".
const ALERT_THRESHOLD = 2;

type BenchReport = {
  bench: Bench;
  checked: number;
  alertsSent: number;
  error?: string;
};

// Called every few minutes during court hours (GitHub Actions). For each
// bench, compares today's listed serial of every tracked case with the
// serial its court is hearing right now, and pushes one alert per case per
// day once it's within ALERT_THRESHOLD.
export async function POST(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createBackgroundClient();
  const today = todayIso();

  const [{ data: existingAlerts }, { data: subscriptions }] = await Promise.all([
    supabase
      .from("display_board_alerts")
      .select("case_id")
      .eq("causelist_date", today),
    supabase.from("push_subscriptions").select("*"),
  ]);
  const alreadyAlerted = new Set(
    ((existingAlerts as { case_id: string }[] | null) ?? []).map((a) => a.case_id),
  );
  const subs =
    (subscriptions as { endpoint: string; p256dh: string; auth: string }[] | null) ??
    [];

  const vapidConfigured =
    !!process.env.VAPID_SUBJECT &&
    !!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY &&
    !!process.env.VAPID_PRIVATE_KEY;
  if (vapidConfigured) {
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT!,
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
      process.env.VAPID_PRIVATE_KEY!,
    );
  }

  async function sendAlert(listing: TrackedListing, currentItem: number) {
    if (vapidConfigured && subs.length > 0) {
      const payload = JSON.stringify({
        title: `Case coming up soon · ${listing.bench}`,
        body: `${listing.caseTitle} (${listing.caseNumber}) is #${listing.serialNo} in ${listing.bench} Court ${listing.courtNo} — now hearing #${currentItem}.`,
        url: "/cause-list",
      });
      for (const sub of subs) {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            payload,
          );
        } catch (err) {
          const statusCode = (err as { statusCode?: number }).statusCode;
          if (statusCode === 404 || statusCode === 410) {
            await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
          }
        }
      }
    }
    await supabase.from("display_board_alerts").insert({
      case_id: listing.caseId,
      causelist_date: today,
      court_no: listing.courtNo,
      target_serial: listing.serialNo,
      board_serial_at_alert: currentItem,
    });
    alreadyAlerted.add(listing.caseId);
  }

  async function checkBench(bench: Bench): Promise<BenchReport> {
    const listings = await getTrackedListingsForDate(supabase, today, bench);
    const relevant = listings.filter(
      (l) => l.courtNo !== null && l.serialNo !== null && !alreadyAlerted.has(l.caseId),
    );
    if (relevant.length === 0) return { bench, checked: 0, alertsSent: 0 };

    let board;
    try {
      board = await fetchDisplayBoard(bench);
    } catch (err) {
      return {
        bench,
        checked: relevant.length,
        alertsSent: 0,
        error: err instanceof Error ? err.message : "Board fetch failed",
      };
    }

    const currentItemByCourt = new Map<string, number>();
    for (const entry of board) {
      if (entry.inSession && entry.itemNo !== null) {
        currentItemByCourt.set(entry.courtNo, entry.itemNo);
      }
    }

    let alertsSent = 0;
    for (const listing of relevant) {
      const currentItem = currentItemByCourt.get(String(listing.courtNo));
      if (currentItem === undefined) continue;
      const gap = listing.serialNo! - currentItem;
      if (gap < 0 || gap > ALERT_THRESHOLD) continue;
      await sendAlert(listing, currentItem);
      alertsSent++;
    }
    return { bench, checked: relevant.length, alertsSent };
  }

  // One bench's board being down mustn't stop the other bench's alerts.
  const benches: BenchReport[] = [];
  for (const bench of BENCHES) benches.push(await checkBench(bench));

  return NextResponse.json({
    checked: benches.reduce((n, b) => n + b.checked, 0),
    alertsSent: benches.reduce((n, b) => n + b.alertsSent, 0),
    benches,
  });
}
