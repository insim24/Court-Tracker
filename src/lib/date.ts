// The court sits in India, so "today" always means the current date in IST
// (Asia/Kolkata), regardless of where the code runs: Vercel servers run in
// UTC, which is still "yesterday" between midnight and 5:30am IST.
const IST_DATE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

// yyyy-mm-dd in IST. en-CA formats dates as yyyy-mm-dd.
export function todayIso(now: Date = new Date()): string {
  return IST_DATE.format(now);
}
