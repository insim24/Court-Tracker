"use client";

import { useCallback, useEffect, useState } from "react";
import type { DisplayBoardEntry } from "@/lib/adapters/cgat-displayboard";
import { BENCH_SLUG, type Bench } from "@/lib/benches";
import { EmptyState } from "@/components/ui";
import type { BoardCase } from "@/components/causelist/types";

const POLL_INTERVAL_MS = 10_000;

function courtSortKey(courtNo: string): number {
  const n = Number(courtNo);
  return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER;
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

type BoardResult =
  | { ok: true; entries: DisplayBoardEntry[]; fetchedAt: string }
  | { ok: false; error: string };

async function fetchBoard(bench: Bench): Promise<BoardResult> {
  try {
    const res = await fetch(`/api/cgat/${BENCH_SLUG[bench]}/display-board`, {
      cache: "no-store",
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data.error ?? "Failed to load display board." };
    }
    return { ok: true, entries: data.entries, fetchedAt: data.fetchedAt };
  } catch {
    return { ok: false, error: "Failed to load display board." };
  }
}

// How close the court is to my nearest case still to come in it.
const NEAR_ITEMS = 5;

type Proximity =
  | { kind: "now"; item: BoardCase }
  | { kind: "near" | "later"; item: BoardCase; away: number }
  | null;

function proximity(entry: DisplayBoardEntry, mine: BoardCase[]): Proximity {
  const inCourt = mine.filter((c) =>
    entry.courtNo === "Registrar Court" ? c.courtNo === null : String(c.courtNo) === entry.courtNo,
  );
  if (inCourt.length === 0) return null;
  const norm = (s: string) => s.replace(/\s+/g, "").toLowerCase();
  const now = inCourt.find(
    (c) =>
      (entry.caseNo && norm(entry.caseNo).includes(norm(c.caseNo))) ||
      (entry.itemNo !== null && c.serialNo === entry.itemNo),
  );
  if (entry.inSession && now) return { kind: "now", item: now };
  const current = entry.inSession ? (entry.itemNo ?? 0) : 0;
  const upcoming = inCourt
    .filter((c) => c.serialNo !== null && c.serialNo > current)
    .sort((a, b) => (a.serialNo as number) - (b.serialNo as number));
  if (upcoming.length === 0) return null;
  const away = (upcoming[0].serialNo as number) - current;
  return { kind: entry.inSession && away <= NEAR_ITEMS ? "near" : "later", item: upcoming[0], away };
}

function CourtRow({ entry, mine }: { entry: DisplayBoardEntry; mine: BoardCase[] }) {
  const label =
    entry.courtNo === "Registrar Court"
      ? "Registrar Court"
      : `Court ${entry.courtNo}`;
  const prox = proximity(entry, mine);

  return (
    <li
      className={[
        "flex flex-col gap-0.5 rounded-xl px-3 py-2.5 transition-colors",
        prox?.kind === "now"
          ? "bg-emerald-50 ring-2 ring-emerald-400 dark:bg-emerald-950/40"
          : prox?.kind === "near"
            ? "bg-amber-50 ring-2 ring-amber-300 dark:bg-amber-950/40"
            : "bg-surface-hover/60",
      ].join(" ")}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-muted uppercase">
          <span className="relative flex h-2 w-2">
            {entry.inSession && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:hidden" />
            )}
            <span
              className={`relative inline-flex h-2 w-2 rounded-full ${entry.inSession ? "bg-emerald-500" : "bg-muted-2"}`}
            />
          </span>
          {label}
        </span>
        {entry.inSession && (
          <span className="text-xl font-semibold tracking-tight text-foreground tabular-nums">
            #{entry.itemNo ?? "—"}
          </span>
        )}
      </div>
      {entry.inSession ? (
        <>
          {entry.caseNo && (
            <span className="text-xs font-medium text-foreground">
              {entry.caseNo}
            </span>
          )}
          {entry.causeTitle && (
            <span className="truncate text-xs text-muted" title={entry.causeTitle}>
              {entry.causeTitle}
            </span>
          )}
          {entry.passover && (
            <span className="text-[11px] text-muted">
              Passover: {entry.passover}
            </span>
          )}
        </>
      ) : (
        (entry.statusMessage || entry.note) && (
          <span className="text-xs text-muted">
            {entry.statusMessage ?? entry.note}
          </span>
        )
      )}
      {prox && (
        <span
          className={[
            "mt-1 flex items-center gap-1.5 text-xs font-semibold",
            prox.kind === "now"
              ? "text-emerald-800 dark:text-emerald-300"
              : prox.kind === "near"
                ? "text-amber-800 dark:text-amber-300"
                : "text-accent-strong",
          ].join(" ")}
        >
          {prox.kind === "now"
            ? `Your case is being heard now · Sl. ${prox.item.serialNo ?? "—"}`
            : prox.kind === "near"
              ? `Your Sl. ${prox.item.serialNo} is ${prox.away} away · get ready`
              : `Your Sl. ${prox.item.serialNo}${entry.inSession ? ` · ${prox.away} to go` : " is listed here"}`}
        </span>
      )}
    </li>
  );
}

export function DisplayBoardView({
  bench,
  myCases = [],
}: {
  bench: Bench;
  // My cases listed today on this bench, to highlight when they're near.
  myCases?: BoardCase[];
}) {
  const [entries, setEntries] = useState<DisplayBoardEntry[]>([]);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const applyResult = useCallback((result: BoardResult) => {
    if (result.ok) {
      setEntries(result.entries);
      setFetchedAt(result.fetchedAt);
      setError(null);
    } else {
      setError(result.error);
    }
    setLoading(false);
  }, []);

  const load = useCallback(() => {
    fetchBoard(bench).then(applyResult);
  }, [applyResult, bench]);

  useEffect(() => {
    let active = true;
    const tick = () => {
      fetchBoard(bench).then((result) => {
        if (active) applyResult(result);
      });
    };
    tick();
    const interval = setInterval(tick, POLL_INTERVAL_MS);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [applyResult, bench]);

  const sorted = [...entries].sort(
    (a, b) => courtSortKey(a.courtNo) - courtSortKey(b.courtNo),
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
        <span>
          {fetchedAt
            ? `Updated ${formatTime(fetchedAt)} · every ${POLL_INTERVAL_MS / 1000}s`
            : "Loading…"}
        </span>
        <button
          type="button"
          onClick={load}
          className="btn btn-sm btn-ghost min-h-7 px-2"
        >
          Refresh
        </button>
      </div>

      {error && (
        <p className="text-error text-xs" role="alert">
          {error}
        </p>
      )}

      {!error && !loading && sorted.length === 0 && (
        <EmptyState icon="board" title="No courts on the board" compact>
          The board only lists courts that are sitting right now.
        </EmptyState>
      )}

      {loading && sorted.length === 0 && !error && (
        <div className="flex flex-col gap-2" aria-hidden>
          <div className="skeleton h-14" />
          <div className="skeleton h-14" />
        </div>
      )}

      {sorted.length > 0 && (
        <ul className="flex flex-col gap-2">
          {sorted.map((entry, i) => (
            <CourtRow key={`${entry.courtNo}-${i}`} entry={entry} mine={myCases} />
          ))}
        </ul>
      )}
    </div>
  );
}
