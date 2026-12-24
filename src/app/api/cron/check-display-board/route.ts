import { NextRequest, NextResponse } from "next/server";
import { createBackgroundClient } from "@/lib/supabase/background";
import {
  getTrackedListingsForDate,
  type TrackedListing,
} from "@/lib/causelist-matching";
import { fetchDisplayBoard } from "@/lib/adapters/cgat-displayboard";
import { BENCHES, type Bench } from "@/lib/benches";
import { todayIso } from "@/lib/date";
import { sendPush, type StoredSubscription } from "@/lib/push";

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
  const subs = (subscriptions as StoredSubscription[] | null) ?? [];

  // Returns whether at least one device got the alert. Only then is the case
  // marked as alerted for the day, so a failed send is retried next poll.
  async function sendAlert(
    listing: TrackedListing,
    currentItem: number,
  ): Promise<boolean> {
    const results = await Promise.all(
      subs.map(async (sub) => {
        const result = await sendPush(sub, {
          title: `Case coming up soon · ${listing.bench}`,
          body: `${listing.caseTitle} (${listing.caseNumber}) is #${listing.serialNo} in ${listing.bench} Court ${listing.courtNo} — now hearing #${currentItem}.`,
          url: "/cause-list",
        }, request.nextUrl.origin);
        if (!result.ok && result.expired) {
          await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
        }
        return result.ok;
      }),
    );
    if (!results.some(Boolean)) return false;

    await supabase.from("display_board_alerts").insert({
      case_id: listing.caseId,
      causelist_date: today,
      court_no: listing.courtNo,
      target_serial: listing.serialNo,
      board_serial_at_alert: currentItem,
    });
    alreadyAlerted.add(listing.caseId);
    return true;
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
      if (await sendAlert(listing, currentItem)) alertsSent++;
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
