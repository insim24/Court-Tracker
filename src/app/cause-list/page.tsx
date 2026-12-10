import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { FetchCauselistButton } from "@/components/fetch-causelist-button";
import { WatchedAdvocates } from "@/components/watched-advocates";
import { CauselistCalendar } from "@/components/causelist-calendar";
import { PushSubscribeButton } from "@/components/push-subscribe-button";
import { DisplayBoardView } from "@/components/display-board-view";
import { BenchLinkTabs, benchFilterSlug } from "@/components/bench-tabs";
import { StatusPill } from "@/components/status-pill";
import { BenchBadge, EmptyState, PageHeader } from "@/components/ui";
import { benchCaseKey, matchWatchedAdvocate } from "@/lib/causelist-matching";
import {
  BENCHES,
  benchesFor,
  caseBench,
  isBench,
  parseBenchFilter,
  type Bench,
} from "@/lib/benches";
import { todayIso } from "@/lib/date";
import type { CauselistEntryRow, WatchedAdvocate, Case } from "@/lib/types";

type TrackedCaseInfo = Pick<
  Case,
  "id" | "title" | "case_number" | "status" | "next_hearing_date" | "bench"
>;

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Date(value + "T12:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

// Supabase caps every response at 1000 rows, and the full history is well
// past that, so page through it explicitly.
const PAGE_SIZE = 1000;

type LiteEntry = {
  causelist_date: string;
  bench: string;
  case_no: string;
  raw_text: string | null;
};

async function fetchAllLiteEntries(
  supabase: Awaited<ReturnType<typeof createClient>>,
  benches: Bench[],
) {
  const all: LiteEntry[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data } = await supabase
      .from("causelist_entries")
      .select("causelist_date, bench, case_no, raw_text")
      .in("bench", benches)
      .order("causelist_date", { ascending: false })
      .order("id")
      .range(from, from + PAGE_SIZE - 1)
      .returns<LiteEntry[]>();
    all.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) break;
  }
  return all;
}

type Matcher = {
  trackedCase: (bench: string, caseNo: string) => TrackedCaseInfo | undefined;
  advocate: (bench: string, text: string | null) => string | null;
};

function buildMatcher(cases: TrackedCaseInfo[], watched: WatchedAdvocate[]): Matcher {
  const byKey = new Map(
    cases
      .filter((c) => c.case_number)
      .map((c) => [benchCaseKey(caseBench(c.bench), c.case_number as string), c]),
  );
  const namesByBench = Object.fromEntries(
    BENCHES.map((b) => [
      b,
      watched
        // Advocates saved before benches existed watch Srinagar only.
        .filter((w) => (w.benches ?? ["Srinagar"]).includes(b))
        .map((w) => w.name),
    ]),
  ) as Record<Bench, string[]>;
  return {
    trackedCase: (bench, caseNo) => byKey.get(benchCaseKey(bench, caseNo)),
    advocate: (bench, text) =>
      isBench(bench) ? matchWatchedAdvocate(text, namesByBench[bench]) : null,
  };
}

// A watched advocate can appear on a case that's also tracked, so the two
// groups overlap: tracked entries go in the tracked list, every watched
// advocate hit (tracked or not) goes in the advocate section, and "rest" is
// everything that's neither.
function splitEntries(entries: CauselistEntryRow[], match: Matcher) {
  const tracked: { entry: CauselistEntryRow; case: TrackedCaseInfo; advocate: string | null }[] = [];
  const advocateFlagged: { entry: CauselistEntryRow; advocate: string; isTracked: boolean }[] = [];
  const rest: CauselistEntryRow[] = [];

  for (const entry of entries) {
    const trackedCase = match.trackedCase(entry.bench, entry.case_no);
    const advocate = match.advocate(entry.bench, entry.raw_text);
    if (trackedCase) tracked.push({ entry, case: trackedCase, advocate });
    if (advocate) advocateFlagged.push({ entry, advocate, isTracked: Boolean(trackedCase) });
    if (!trackedCase && !advocate) rest.push(entry);
  }
  return { tracked, advocateFlagged, rest };
}

function EntryCard({
  entry,
  showBench,
  badge,
}: {
  entry: CauselistEntryRow;
  showBench: boolean;
  badge?: { label: string; className: string };
}) {
  return (
    <article className="card flex flex-col gap-1.5 p-4 text-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="flex h-7 min-w-7 items-center justify-center rounded-lg bg-accent-bg px-1.5 text-xs font-bold text-accent-strong tabular-nums">
            {entry.serial_no ?? "—"}
          </span>
          <span className="font-mono text-[13px] font-medium text-foreground">{entry.case_no}</span>
          {showBench && <BenchBadge bench={entry.bench} />}
          {entry.is_paperless && <span className="badge badge-neutral">Paperless</span>}
          {entry.linked_from_serial && <span className="badge badge-neutral">With above</span>}
        </div>
        {badge && <span className={`badge ${badge.className}`}>{badge.label}</span>}
      </div>
      <p className="text-foreground">
        {entry.applicant ?? "—"} <span className="text-muted">vs</span> {entry.respondent ?? "—"}
      </p>
      <p className="text-xs text-muted">
        Court {entry.court_no ?? "—"}
        {entry.judge && ` · ${entry.judge}`}
        {entry.category && ` · ${entry.category}`}
      </p>
      {entry.tags.length > 0 && <p className="text-xs text-muted">{entry.tags.join(" · ")}</p>}
      {entry.advocate_after_dash && (
        <p className="text-xs text-muted">Advocate: {entry.advocate_after_dash}</p>
      )}
    </article>
  );
}

export default async function CauseListPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; bench?: string }>;
}) {
  const { date: requestedDate, bench: benchParam } = await searchParams;
  const benchFilter = parseBenchFilter(benchParam);
  const benches = benchesFor(benchFilter);
  const showBench = benches.length > 1;
  const benchSlug = benchFilterSlug(benchFilter);
  const supabase = await createClient();
  const today = todayIso();

  const [liteEntries, casesRes, watchedRes] = await Promise.all([
    fetchAllLiteEntries(supabase, benches),
    supabase.from("cases").select("*").returns<TrackedCaseInfo[]>(),
    supabase.from("watched_advocates").select("*").order("name").returns<WatchedAdvocate[]>(),
  ]);

  const watched = watchedRes.data ?? [];
  const match = buildMatcher(casesRes.data ?? [], watched);

  const availableDates = [...new Set(liteEntries.map((r) => r.causelist_date))];
  const trackedCounts: Record<string, number> = {};
  for (const e of liteEntries) {
    if (match.trackedCase(e.bench, e.case_no) || match.advocate(e.bench, e.raw_text)) {
      trackedCounts[e.causelist_date] = (trackedCounts[e.causelist_date] ?? 0) + 1;
    }
  }

  const activeDate = requestedDate ?? availableDates[0] ?? today;

  const loadDay = (date: string) =>
    supabase
      .from("causelist_entries")
      .select("*")
      .eq("causelist_date", date)
      .in("bench", benches)
      .order("bench", { ascending: false })
      .order("court_no", { ascending: true })
      .order("serial_no", { ascending: true })
      .returns<CauselistEntryRow[]>();

  const [activeEntriesRes, todayEntriesRes] = await Promise.all([
    loadDay(activeDate),
    activeDate === today ? Promise.resolve(null) : loadDay(today),
  ]);

  const activeSplit = splitEntries(activeEntriesRes.data ?? [], match);
  const todaySplit = todayEntriesRes
    ? splitEntries(todayEntriesRes.data ?? [], match)
    : activeSplit;

  const hasDataForActiveDate = availableDates.includes(activeDate);
  const hasDataForToday = availableDates.includes(today);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 animate-fade-in sm:px-6 lg:py-10">
      <PageHeader
        title="Cause List Watcher"
        subtitle="Daily cause lists, the live display board and alerts for your cases."
        actions={
          <>
            <PushSubscribeButton />
            <FetchCauselistButton bench={benchFilter} />
          </>
        }
      />

      <BenchLinkTabs
        current={benchFilter}
        basePath="/cause-list"
        params={{ date: requestedDate }}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-6">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-[260px_minmax(0,1fr)]">
            <div className="flex flex-col gap-6">
              <section className="card card-pad flex flex-col gap-3 border-accent-border bg-gradient-to-br from-surface to-accent-bg/60">
                <div className="flex items-baseline justify-between">
                  <h2 className="section-title">Today</h2>
                  <span className="text-xs text-muted">{formatDate(today)}</span>
                </div>

                {!hasDataForToday ? (
                  <p className="text-sm text-muted">No cause list fetched for today yet.</p>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-xl bg-surface px-3 py-2 shadow-sm">
                        <span className="eyebrow">Tracked</span>
                        <p className="text-2xl font-semibold text-foreground tabular-nums">
                          {todaySplit.tracked.length}
                        </p>
                      </div>
                      <div className="rounded-xl bg-surface px-3 py-2 shadow-sm">
                        <span className="eyebrow">Watched</span>
                        <p className="text-2xl font-semibold text-foreground tabular-nums">
                          {todaySplit.advocateFlagged.length}
                        </p>
                      </div>
                    </div>

                    {todaySplit.tracked.length > 0 && (
                      <ul className="flex flex-col gap-2 border-t border-accent-border pt-3">
                        {todaySplit.tracked.slice(0, 6).map(({ entry, case: c }) => (
                          <li key={entry.id} className="flex flex-col gap-0.5">
                            <span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-accent-strong uppercase">
                              Court {entry.court_no ?? "—"} · Sl. {entry.serial_no ?? "—"}
                              {showBench && <BenchBadge bench={entry.bench} />}
                            </span>
                            <span className="truncate text-xs text-muted">
                              {c.title} <span className="font-mono">({c.case_number ?? "—"})</span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}

                {activeDate !== today && (
                  <Link href={`/cause-list?bench=${benchSlug}&date=${today}`} scroll={false} className="link text-xs">
                    View today →
                  </Link>
                )}
              </section>

              {benches.map((b) => (
                <section key={b} className="card card-pad flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="section-title">Live display board</h2>
                    <BenchBadge bench={b} />
                  </div>
                  <DisplayBoardView bench={b} />
                </section>
              ))}
            </div>

            <section className="card card-pad self-start">
              <h2 className="section-title mb-3">Cause list calendar</h2>
              <CauselistCalendar
                basePath={`/cause-list?bench=${benchSlug}`}
                selectedDate={requestedDate ?? null}
                trackedCounts={trackedCounts}
                availableDates={availableDates}
              />
            </section>
          </div>

          {!hasDataForActiveDate ? (
            <EmptyState icon="calendar" title={`No cause list fetched for ${formatDate(activeDate)}`}>
              The CAT site only publishes the next hearing day. Use &quot;Fetch&quot;
              above to pull what&apos;s published now, or pick a date marked on the
              calendar.
            </EmptyState>
          ) : (
            <>
              <section className="flex flex-col gap-3">
                <h2 className="section-title">
                  Your tracked cases on {formatDate(activeDate)}{" "}
                  <span className="text-muted">({activeSplit.tracked.length})</span>
                </h2>
                {activeSplit.tracked.length === 0 ? (
                  <EmptyState title="None of your cases are listed" compact>
                    None of your tracked cases appear on this date&apos;s list.
                  </EmptyState>
                ) : (
                  <>
                    <div className="card hidden overflow-hidden md:block">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Sl.</th>
                            <th>Court</th>
                            <th>Case</th>
                            <th>Status</th>
                            <th>Next hearing</th>
                          </tr>
                        </thead>
                        <tbody>
                          {activeSplit.tracked.map(({ entry, case: c, advocate }) => (
                            <tr key={entry.id}>
                              <td className="font-semibold tabular-nums">
                                {entry.serial_no ?? "—"}
                                {entry.linked_from_serial && (
                                  <span className="ml-1 text-xs font-normal text-muted">(with above)</span>
                                )}
                              </td>
                              <td className="tabular-nums">{entry.court_no ?? "—"}</td>
                              <td>
                                <div className="flex flex-col gap-1">
                                  <span className="font-medium text-foreground">{c.title}</span>
                                  <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                                    <span className="font-mono">{c.case_number ?? "—"}</span>
                                    {showBench && <BenchBadge bench={entry.bench} />}
                                    {advocate && <span className="badge badge-warning">{advocate}</span>}
                                  </span>
                                </div>
                              </td>
                              <td>
                                <StatusPill status={c.status} />
                              </td>
                              <td className="whitespace-nowrap">{formatDate(c.next_hearing_date)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="flex flex-col gap-2 md:hidden">
                      {activeSplit.tracked.map(({ entry, advocate }) => (
                        <EntryCard
                          key={entry.id}
                          entry={entry}
                          showBench={showBench}
                          badge={
                            advocate
                              ? { label: advocate, className: "badge-warning" }
                              : { label: "Tracked", className: "badge-accent" }
                          }
                        />
                      ))}
                    </div>
                  </>
                )}
              </section>

              <section className="flex flex-col gap-3">
                <div>
                  <h2 className="section-title">
                    Watched advocate matches{" "}
                    <span className="text-muted">({activeSplit.advocateFlagged.length})</span>
                  </h2>
                  <p className="mt-0.5 text-xs text-muted">
                    Every case on this date&apos;s list involving a watched advocate on
                    that bench, including ones you already track.
                  </p>
                </div>
                {activeSplit.advocateFlagged.length === 0 ? (
                  <EmptyState icon="search" title="No watched advocate on this list" compact />
                ) : (
                  <div className="flex flex-col gap-2">
                    {activeSplit.advocateFlagged.map(({ entry, advocate, isTracked }) => (
                      <EntryCard
                        key={entry.id}
                        entry={entry}
                        showBench={showBench}
                        badge={{
                          label: isTracked ? `${advocate} · tracked` : advocate,
                          className: "badge-warning",
                        }}
                      />
                    ))}
                  </div>
                )}
              </section>

              <details className="group card card-pad">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
                  <span className="section-title">
                    All other entries <span className="text-muted">({activeSplit.rest.length})</span>
                  </span>
                  <svg viewBox="0 0 16 16" className="h-4 w-4 text-muted transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
                    <path d="m4 6 4 4 4-4" />
                  </svg>
                </summary>
                <div className="mt-4 flex flex-col gap-2">
                  {activeSplit.rest.map((entry) => (
                    <EntryCard key={entry.id} entry={entry} showBench={showBench} />
                  ))}
                </div>
              </details>
            </>
          )}
        </div>

        <aside className="lg:sticky lg:top-20">
          <WatchedAdvocates advocates={watched} />
        </aside>
      </div>
    </main>
  );
}
