import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { FetchCauselistButton } from "@/components/fetch-causelist-button";
import { WatchedAdvocates } from "@/components/watched-advocates";
import { CauselistCalendar } from "@/components/causelist-calendar";
import { PushSubscribeButton } from "@/components/push-subscribe-button";
import { DisplayBoardView } from "@/components/display-board-view";
import { BenchLinkTabs, benchFilterSlug } from "@/components/bench-tabs";
import { BenchBadge, EmptyState, PageHeader } from "@/components/ui";
import { CaseCard } from "@/components/causelist/case-card";
import { CauselistResults } from "@/components/causelist/causelist-results";
import type { BoardCase, ListedCase } from "@/components/causelist/types";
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

function formatDate(value: string | null, withWeekday = false) {
  if (!value) return "—";
  return new Date(value + "T12:00:00Z").toLocaleDateString("en-GB", {
    weekday: withWeekday ? "short" : undefined,
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

// "24 Dec, 9:00 pm" in IST, the same on the server and the phone.
const IST_STAMP = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

function toListed(entry: CauselistEntryRow, match: Matcher): ListedCase {
  const tracked = match.trackedCase(entry.bench, entry.case_no);
  return {
    id: entry.id,
    bench: entry.bench,
    courtNo: entry.court_no,
    serialNo: entry.serial_no,
    caseNo: entry.case_no,
    title:
      tracked?.title ??
      [entry.applicant ?? "—", entry.respondent ?? "—"].join(" vs "),
    judge: entry.judge,
    category: entry.category,
    tags: entry.tags,
    advocate: entry.advocate_after_dash,
    isPaperless: entry.is_paperless,
    withAbove: entry.linked_from_serial,
    tracked: Boolean(tracked),
    watchedAdvocate: match.advocate(entry.bench, entry.raw_text),
  };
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

async function lastFetchedAt(
  supabase: Awaited<ReturnType<typeof createClient>>,
  benches: Bench[],
): Promise<string | null> {
  const { data } = await supabase
    .from("causelist_entries")
    .select("created_at")
    .in("bench", benches)
    .order("created_at", { ascending: false })
    .limit(1)
    .returns<{ created_at: string }[]>();
  const stamp = data?.[0]?.created_at;
  return stamp ? `${IST_STAMP.format(new Date(stamp))} IST` : null;
}

function SectionHeading({
  title,
  aside,
  id,
}: {
  title: React.ReactNode;
  aside?: React.ReactNode;
  id?: string;
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id={id} className="section-title">
        {title}
      </h2>
      {aside && <span className="text-xs text-muted">{aside}</span>}
    </div>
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

  const [liteEntries, casesRes, watchedRes, lastFetched] = await Promise.all([
    fetchAllLiteEntries(supabase, benches),
    supabase.from("cases").select("*").returns<TrackedCaseInfo[]>(),
    supabase.from("watched_advocates").select("*").order("name").returns<WatchedAdvocate[]>(),
    lastFetchedAt(supabase, benches),
  ]);

  const watched = watchedRes.data ?? [];
  const match = buildMatcher(casesRes.data ?? [], watched);

  const availableDates = [...new Set(liteEntries.map((r) => r.causelist_date))];
  const myCounts: Record<string, number> = {};
  for (const e of liteEntries) {
    if (match.trackedCase(e.bench, e.case_no) || match.advocate(e.bench, e.raw_text)) {
      myCounts[e.causelist_date] = (myCounts[e.causelist_date] ?? 0) + 1;
    }
  }

  // The headline date: today if a list for today was fetched, else the next
  // published sitting (the evening fetch pulls tomorrow's list).
  const latest = availableDates[0];
  const headlineDate =
    availableDates.includes(today) || !latest || latest < today ? today : latest;
  const activeDate = requestedDate ?? latest ?? today;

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

  const [activeRes, headlineRes] = await Promise.all([
    loadDay(activeDate),
    headlineDate === activeDate ? Promise.resolve(null) : loadDay(headlineDate),
  ]);

  const activeItems = (activeRes.data ?? []).map((e) => toListed(e, match));
  const headlineItems = headlineRes
    ? (headlineRes.data ?? []).map((e) => toListed(e, match))
    : activeItems;
  const myHeadline = headlineItems.filter((i) => i.tracked || i.watchedAdvocate);
  const isToday = headlineDate === today;

  // Only today's listings can be "near" on the live board.
  const boardCases: BoardCase[] = isToday
    ? myHeadline.map((i) => ({
        bench: i.bench,
        courtNo: i.courtNo,
        serialNo: i.serialNo,
        caseNo: i.caseNo,
        title: i.title,
      }))
    : [];

  const hasDataForActiveDate = availableDates.includes(activeDate);
  const hasHeadlineData = availableDates.includes(headlineDate);

  const calendar = (
    <section className="card card-pad flex flex-col gap-3" aria-labelledby="cal-title">
      <SectionHeading
        id="cal-title"
        title="Calendar"
        aside={
          requestedDate && requestedDate !== latest ? (
            <Link href={`/cause-list?bench=${benchSlug}`} scroll={false} className="link">
              Latest list
            </Link>
          ) : null
        }
      />
      <CauselistCalendar
        basePath={`/cause-list?bench=${benchSlug}`}
        selectedDate={activeDate}
        trackedCounts={myCounts}
        availableDates={availableDates}
      />
    </section>
  );

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-5 animate-fade-in sm:gap-6 sm:px-6 lg:py-8">
      <PageHeader
        title="Cause List Watcher"
        subtitle="Your listings, the live display board and the full cause list in one place."
        actions={<PushSubscribeButton />}
      />

      {/* Controls: bench + fetch */}
      <div className="card flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <div className="flex flex-col gap-1.5">
          <span className="eyebrow">Bench</span>
          <BenchLinkTabs current={benchFilter} basePath="/cause-list" params={{ date: requestedDate }} />
        </div>
        <FetchCauselistButton bench={benchFilter} lastFetched={lastFetched} />
      </div>

      <div className="grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-5 sm:gap-6">
          {/* Today's (or the next sitting's) cases */}
          <section className="flex flex-col gap-3" aria-labelledby="today-title">
            <SectionHeading
              id="today-title"
              title={
                <>
                  {isToday ? "Today\u2019s cases" : "Next sitting"}{" "}
                  <span className="text-muted">({myHeadline.length})</span>
                </>
              }
              aside={formatDate(headlineDate, true)}
            />
            {!hasHeadlineData ? (
              <EmptyState icon="calendar" title="No cause list for today yet" compact>
                Tap &ldquo;Fetch latest&rdquo; above. Lists are also fetched
                automatically at 6:30 pm, 9 pm and 9 am.
              </EmptyState>
            ) : myHeadline.length === 0 ? (
              <EmptyState icon="inbox" title={isToday ? "Nothing of yours today" : "Nothing of yours at the next sitting"} compact>
                None of your tracked cases or watched advocates are on the{" "}
                {formatDate(headlineDate)} list. Enjoy the breather.
              </EmptyState>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {myHeadline.map((item) => (
                  <CaseCard key={item.id} item={item} showBench={showBench} emphasis />
                ))}
              </div>
            )}
          </section>

          {/* Live display board */}
          <section className="card card-pad flex flex-col gap-3" aria-labelledby="board-title">
            <SectionHeading
              id="board-title"
              title={
                <span className="flex items-center gap-2">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:hidden" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  </span>
                  Live display board
                </span>
              }
              aside={
                boardCases.length > 0
                  ? "Your courts are highlighted"
                  : isToday
                    ? "None of your cases listed today"
                    : null
              }
            />
            <div className={showBench ? "grid grid-cols-1 gap-4 md:grid-cols-2" : ""}>
              {benches.map((b) => (
                <div key={b} className="flex min-w-0 flex-col gap-2">
                  {showBench && <span className="self-start"><BenchBadge bench={b} /></span>}
                  <DisplayBoardView bench={b} myCases={boardCases.filter((c) => c.bench === b)} />
                </div>
              ))}
            </div>
          </section>

          <div className="lg:hidden">{calendar}</div>

          {!hasDataForActiveDate ? (
            <EmptyState icon="calendar" title={`No cause list saved for ${formatDate(activeDate)}`}>
              The CAT site only publishes the next hearing day, so only dates
              marked on the calendar have a list. Fetch the latest list or pick
              a marked date.
            </EmptyState>
          ) : (
            <CauselistResults
              key={`${activeDate}-${benchSlug}`}
              items={activeItems}
              showBench={showBench}
              dateLabel={formatDate(activeDate, true)}
            />
          )}

          <div className="lg:hidden">
            <WatchedAdvocates advocates={watched} idPrefix="m" />
          </div>
        </div>

        <aside className="hidden flex-col gap-5 lg:sticky lg:top-20 lg:flex">
          {calendar}
          <WatchedAdvocates advocates={watched} idPrefix="d" defaultOpen />
        </aside>
      </div>
    </main>
  );
}
