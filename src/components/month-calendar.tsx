"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { todayIso as istTodayIso } from "@/lib/date";

const WEEKDAY_LABELS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const MONTH_LABELS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function toIso(year: number, month: number, day: number): string {
  const m = String(month + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

function parseIso(iso: string): { year: number; month: number; day: number } {
  const [y, m, d] = iso.split("-").map(Number);
  return { year: y, month: m - 1, day: d };
}

type DayCell = {
  iso: string;
  day: number;
  inCurrentMonth: boolean;
};

function buildMonthGrid(year: number, month: number): DayCell[] {
  const firstOfMonth = new Date(year, month, 1);
  const startWeekday = firstOfMonth.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrevMonth = new Date(year, month, 0).getDate();

  const cells: DayCell[] = [];

  for (let i = startWeekday - 1; i >= 0; i--) {
    const day = daysInPrevMonth - i;
    const prevMonth = month === 0 ? 11 : month - 1;
    const prevYear = month === 0 ? year - 1 : year;
    cells.push({ iso: toIso(prevYear, prevMonth, day), day, inCurrentMonth: false });
  }
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push({ iso: toIso(year, month, day), day, inCurrentMonth: true });
  }
  const trailing = 42 - cells.length;
  for (let day = 1; day <= trailing; day++) {
    const nextMonth = month === 11 ? 0 : month + 1;
    const nextYear = month === 11 ? year + 1 : year;
    cells.push({ iso: toIso(nextYear, nextMonth, day), day, inCurrentMonth: false });
  }

  return cells;
}

export function MonthCalendar({
  basePath,
  selectedDate,
  primaryCounts,
  primaryLabel,
  secondaryDates,
  secondaryLabel,
  compact = false,
  onSelectDate,
}: {
  basePath: string;
  selectedDate: string | null;
  primaryCounts: Record<string, number>;
  primaryLabel: string;
  secondaryDates?: string[];
  secondaryLabel?: string;
  compact?: boolean;
  // When given, clicking a day calls this instead of navigating to
  // `${basePath}?date=...`.
  onSelectDate?: (iso: string) => void;
}) {
  const router = useRouter();
  // "Today" is always the IST date, and it rolls over at IST midnight even
  // if the page is left open.
  const [todayIso, setTodayIso] = useState(() => istTodayIso());
  useEffect(() => {
    const id = setInterval(() => setTodayIso(istTodayIso()), 60_000);
    return () => clearInterval(id);
  }, []);

  const initial = selectedDate ? parseIso(selectedDate) : parseIso(todayIso);
  const [viewYear, setViewYear] = useState(initial.year);
  const [viewMonth, setViewMonth] = useState(initial.month);

  const secondarySet = new Set(secondaryDates ?? []);
  const cells = buildMonthGrid(viewYear, viewMonth);

  function goToMonth(delta: number) {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  }

  function selectDay(cell: DayCell) {
    if (!cell.inCurrentMonth) {
      const { year, month } = parseIso(cell.iso);
      setViewYear(year);
      setViewMonth(month);
    }
    if (onSelectDate) onSelectDate(cell.iso);
    else
      router.push(
        `${basePath}${basePath.includes("?") ? "&" : "?"}date=${cell.iso}`,
        { scroll: false },
      );
  }

  return (
    <div
      className={[
        "flex flex-col",
        compact ? "gap-2" : "gap-3",
      ].join(" ")}
    >
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => goToMonth(-1)}
          aria-label="Previous month"
          className={[
            "flex items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-hover hover:text-foreground active:scale-95",
            compact ? "h-7 w-7" : "h-9 w-9",
          ].join(" ")}
        >
          <svg width={compact ? 12 : 16} height={compact ? 12 : 16} viewBox="0 0 16 16" fill="none">
            <path
              d="M10 3L5 8L10 13"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <span
          className={[
            "font-semibold text-foreground",
            compact ? "text-xs" : "text-sm",
          ].join(" ")}
        >
          {MONTH_LABELS[viewMonth]} {viewYear}
        </span>
        <button
          type="button"
          onClick={() => goToMonth(1)}
          aria-label="Next month"
          className={[
            "flex items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-hover hover:text-foreground active:scale-95",
            compact ? "h-7 w-7" : "h-9 w-9",
          ].join(" ")}
        >
          <svg width={compact ? 12 : 16} height={compact ? 12 : 16} viewBox="0 0 16 16" fill="none">
            <path
              d="M6 3L11 8L6 13"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>

      <div className={compact ? "grid grid-cols-7 gap-0.5" : "grid grid-cols-7 gap-1"}>
        {WEEKDAY_LABELS.map((label) => (
          <div
            key={label}
            className={[
              "flex items-center justify-center font-semibold text-muted-2",
              compact ? "h-5 text-[10px]" : "h-7 text-xs",
            ].join(" ")}
          >
            {compact ? label[0] : label}
          </div>
        ))}

        {cells.map((cell) => {
          const isToday = cell.iso === todayIso;
          const isSelected = cell.iso === selectedDate;
          const primaryCount = primaryCounts[cell.iso] ?? 0;
          const hasSecondary = secondarySet.has(cell.iso);

          return (
            <button
              key={cell.iso}
              type="button"
              onClick={() => selectDay(cell)}
              aria-label={`${cell.iso}${isToday ? " (today)" : ""}${primaryCount > 0 ? `, ${primaryCount} ${primaryLabel.toLowerCase()}${primaryCount === 1 ? "" : "s"}` : ""}`}
              aria-pressed={isSelected}
              className={[
                "relative flex aspect-square flex-col items-center justify-center gap-0.5 rounded-xl transition-colors active:scale-95",
                compact ? "text-[11px]" : "text-sm",
                isSelected
                  ? "bg-primary font-semibold text-primary-fg shadow-sm"
                  : cell.inCurrentMonth
                    ? "text-foreground hover:bg-surface-hover"
                    : "text-muted-2 hover:bg-surface-hover hover:text-foreground",
                isToday && !isSelected ? "ring-2 ring-inset ring-accent" : "",
              ].join(" ")}
            >
              <span className={isToday ? "font-bold" : ""}>{cell.day}</span>
              <span className={compact ? "flex h-2 items-center gap-0.5" : "flex h-3 items-center gap-0.5"}>
                {primaryCount === 1 && (
                  <span
                    className={[
                      "rounded-full",
                      isSelected ? "bg-primary-fg" : "bg-amber-500",
                      compact ? "h-1 w-1" : "h-1.5 w-1.5",
                    ].join(" ")}
                    title={`1 ${primaryLabel}`}
                  />
                )}
                {primaryCount > 1 && (
                  <span
                    className={[
                      "rounded-full bg-amber-400 font-bold leading-none text-amber-950",
                      compact ? "px-1 text-[8px]" : "px-1.5 py-px text-[10px]",
                    ].join(" ")}
                    title={`${primaryCount} ${primaryLabel}s`}
                  >
                    {primaryCount}
                  </span>
                )}
                {primaryCount === 0 && hasSecondary && (
                  <span
                    className={`h-1 w-1 rounded-full ${isSelected ? "bg-primary-fg" : "bg-muted-2"}`}
                    title={secondaryLabel}
                  />
                )}
              </span>
            </button>
          );
        })}
      </div>

      {!compact && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
          <span className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-md ring-2 ring-inset ring-accent" /> Today
          </span>
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> {primaryLabel}
          </span>
          {secondaryLabel && (
            <span className="flex items-center gap-1">
              <span className="h-1 w-1 rounded-full bg-muted-2" />{" "}
              {secondaryLabel}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
