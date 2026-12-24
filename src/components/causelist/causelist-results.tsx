"use client";

import { useMemo, useState } from "react";
import { EmptyState } from "@/components/ui";
import { CaseCard } from "./case-card";
import type { ListedCase } from "./types";

type Filter = "mine" | "advocates" | "all";

function matches(item: ListedCase, q: string) {
  if (!q) return true;
  const hay = [item.caseNo, item.title, item.advocate, item.watchedAdvocate, item.judge, item.category, ...item.tags]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .every((word) => hay.includes(word));
}

// The selected day's full cause list with a search box, a Mine / Advocates /
// All filter and a court filter.
export function CauselistResults({
  items,
  showBench,
  dateLabel,
}: {
  items: ListedCase[];
  showBench: boolean;
  dateLabel: string;
}) {
  const mineCount = items.filter((i) => i.tracked).length;
  const advCount = items.filter((i) => i.watchedAdvocate).length;
  const [filter, setFilter] = useState<Filter>(mineCount + advCount > 0 ? "mine" : "all");
  const [query, setQuery] = useState("");
  const [court, setCourt] = useState("all");

  const courts = useMemo(
    () =>
      [...new Set(items.map((i) => (i.courtNo === null ? "DR" : String(i.courtNo))))].sort(
        (a, b) => (a === "DR" ? 1 : b === "DR" ? -1 : Number(a) - Number(b)),
      ),
    [items],
  );

  const shown = items.filter((i) => {
    if (filter === "mine" && !(i.tracked || i.watchedAdvocate)) return false;
    if (filter === "advocates" && !i.watchedAdvocate) return false;
    if (court !== "all" && (i.courtNo === null ? "DR" : String(i.courtNo)) !== court) return false;
    return matches(i, query.trim());
  });

  const chips: { id: Filter; label: string; count: number }[] = [
    { id: "mine", label: "My cases", count: items.filter((i) => i.tracked || i.watchedAdvocate).length },
    { id: "advocates", label: "Watched advocates", count: advCount },
    { id: "all", label: "Everything", count: items.length },
  ];

  return (
    <section className="flex flex-col gap-3" aria-labelledby="results-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="results-title" className="section-title">
          Cause list · {dateLabel}
        </h2>
        <span className="text-xs text-muted">
          {shown.length} of {items.length} shown
        </span>
      </div>

      <div className="card flex flex-col gap-3 p-3 sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <svg viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
              <circle cx="11" cy="11" r="6.5" />
              <path d="m20 20-4.2-4.2" />
            </svg>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search case no., party, advocate…"
              aria-label="Search the cause list"
              className="input pl-9"
            />
          </div>
          <select
            value={court}
            onChange={(e) => setCourt(e.target.value)}
            aria-label="Filter by court"
            className="input sm:w-40"
          >
            <option value="all">All courts</option>
            {courts.map((c) => (
              <option key={c} value={c}>
                {c === "DR" ? "Deputy Registrar" : `Court ${c}`}
              </option>
            ))}
          </select>
        </div>
        <div role="radiogroup" aria-label="Show" className="flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={filter === c.id}
              onClick={() => setFilter(c.id)}
              className={[
                "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors",
                filter === c.id
                  ? "border-primary bg-primary text-primary-fg shadow-sm"
                  : "border-border bg-surface text-muted hover:bg-surface-hover hover:text-foreground",
              ].join(" ")}
            >
              {c.label}
              <span
                className={[
                  "rounded-full px-1.5 text-[11px] tabular-nums",
                  filter === c.id ? "bg-white/20" : "bg-chip",
                ].join(" ")}
              >
                {c.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <EmptyState icon="search" title={query ? `Nothing matches “${query}”` : filter === "all" ? "No entries here" : "None of your cases on this list"} compact>
          {query || court !== "all"
            ? "Try a shorter search or another court."
            : filter !== "all"
              ? "Switch to Everything to browse the whole list."
              : null}
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-2.5">
          {shown.map((item) => (
            <CaseCard key={item.id} item={item} showBench={showBench} />
          ))}
        </div>
      )}
    </section>
  );
}
