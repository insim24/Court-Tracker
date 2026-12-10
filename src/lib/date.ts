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

// "2026-05-17" -> "17/05/2026", by rearranging the text. A plain date has
// no time or timezone, so it must never be shifted by one.
export function formatIsoDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

const IST_DMY = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

// A timestamp (e.g. "checked at", "uploaded at") as its IST date,
// dd/mm/yyyy. Fixing the timezone means the server (UTC) and the phone
// (IST) render the same text, so React never has to discard the page.
export function formatIstDate(timestamp: string | number | Date): string {
  return IST_DMY.format(new Date(timestamp));
}
