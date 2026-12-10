"use client";

import { MonthCalendar } from "./month-calendar";
import { StatusPill } from "./status-pill";
import { useLiveCases } from "./live-cases";
import { BenchBadge } from "./ui";

function formatLongDate(iso: string) {
  // Noon UTC keeps the weekday right in every timezone.
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

// Tracked cases plotted by their next hearing date. Reads from the live
// cases store, so a date changed in the cases table shows up here at once.
export function CaseCalendar({ compact = true }: { compact?: boolean }) {
  const live = useLiveCases();
  if (!live) return null;
  const { cases, selectedDate, selectDate } = live;

  const hearingCounts: Record<string, number> = {};
  for (const c of cases) {
    if (c.next_hearing_date) {
      hearingCounts[c.next_hearing_date] =
        (hearingCounts[c.next_hearing_date] ?? 0) + 1;
    }
  }
  const dayCases = selectedDate
    ? cases.filter((c) => c.next_hearing_date === selectedDate)
    : [];

  return (
    <div className="flex flex-col gap-3">
      <MonthCalendar
        basePath="/"
        selectedDate={selectedDate}
        primaryCounts={hearingCounts}
        primaryLabel="Hearing"
        compact={compact}
        onSelectDate={(iso) => selectDate(iso === selectedDate ? null : iso)}
      />

      {selectedDate && (
        <div
          className="flex flex-col gap-2 rounded-xl border border-accent-border bg-accent-bg/40 p-3"
          aria-live="polite"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">
              {formatLongDate(selectedDate)}
            </h3>
            <button
              type="button"
              onClick={() => selectDate(null)}
              className="btn btn-sm btn-ghost"
            >
              Clear ×
            </button>
          </div>
          {dayCases.length === 0 ? (
            <p className="text-xs text-muted">No tracked cases on this date.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {dayCases.map((c) => (
                <li key={c.id} className="flex flex-col gap-1 py-2 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-medium text-foreground">
                      {c.title}
                    </span>
                    <StatusPill status={c.status} />
                  </div>
                  <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                    <span className="font-mono">{c.case_number ?? "No case #"}</span>
                    {c.bench || (c.court && /^CAT /.test(c.court)) ? (
                      <BenchBadge bench={c.bench} />
                    ) : (
                      <span>· {c.court ?? "No court"}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
