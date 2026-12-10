import { NextRequest, NextResponse } from "next/server";
import { syncLatestCauselists } from "@/lib/causelist-sync";

// Fetches the currently published cause list for both benches (Srinagar and
// Jammu). Called by Vercel Schedules at 18:30, 21:00 and 09:00 IST (see
// vercel.json); the same work as the "Fetch latest cause lists" button.
// Safe to run repeatedly: entries upsert on (date, bench, case number).
async function handle(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const results = await syncLatestCauselists();
  for (const r of results) {
    if (r.error !== null) {
      console.error(`[sync-causelists] ${r.bench} failed: ${r.error}`);
    } else {
      console.log(`[sync-causelists] ${r.bench}: ${r.count} entries for ${r.causelistDate}`);
    }
  }

  // One bench failing (e.g. nothing published yet) still records the other,
  // so only report failure when every bench failed.
  const allFailed = results.every((r) => r.error !== null);
  return NextResponse.json({ results }, { status: allFailed ? 502 : 200 });
}

export const GET = handle;
export const POST = handle;
