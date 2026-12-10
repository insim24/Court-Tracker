"use client";

import { MonthCalendar } from "./month-calendar";

export function CauselistCalendar({
  basePath,
  selectedDate,
  trackedCounts,
  availableDates,
}: {
  basePath: string;
  selectedDate: string | null;
  trackedCounts: Record<string, number>;
  availableDates: string[];
}) {
  return (
    <MonthCalendar
      basePath={basePath}
      selectedDate={selectedDate}
      primaryCounts={trackedCounts}
      primaryLabel="Tracked / watched listing"
      secondaryDates={availableDates}
      secondaryLabel="Causelist fetched"
    />
  );
}
