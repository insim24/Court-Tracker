import cron from "node-cron";
import { syncLatestCauselists } from "@/lib/causelist-sync";

// Local-dev only: same times as the production Vercel Schedules in
// vercel.json (18:30, 21:00 and 09:00 IST). Only fires while this Node.js
// process is running; on Vercel, Schedules call /api/cron/sync-causelists.
const DAILY_SCHEDULES = ["30 18 * * *", "0 21 * * *", "0 9 * * *"];

let started = false;

async function runSync() {
  for (const result of await syncLatestCauselists()) {
    if (result.error !== null) {
      console.error(`[causelist-scheduler] ${result.bench} sync failed:`, result.error);
    } else {
      console.log(
        `[causelist-scheduler] ${result.bench}: synced ${result.count} entries for ${result.causelistDate}`,
      );
    }
  }
}

export function startCauselistScheduler() {
  if (started) return;
  started = true;

  for (const expr of DAILY_SCHEDULES) {
    cron.schedule(expr, runSync, { timezone: "Asia/Kolkata" });
  }
  console.log(
    "[causelist-scheduler] registered: daily at 18:30, 21:00 and 09:00 IST",
  );
}
