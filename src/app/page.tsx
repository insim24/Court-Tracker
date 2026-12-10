import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { CaseBenchSelect } from "@/components/case-bench-select";
import { DeleteCaseButton } from "@/components/delete-case-button";
import { StatusPill } from "@/components/status-pill";
import { EmptyState, PageHeader } from "@/components/ui";
import {
  CaseSearchButton,
  CaseSearchField,
  CaseSearchNoResults,
  CaseSearchProvider,
  HideWhenNoMatches,
  SearchableRow,
} from "@/components/case-search";
import { parseCgatCaseNo } from "@/lib/adapters/cgat-cases";
import { todayIso } from "@/lib/date";
import { CaseForm } from "@/components/case-form";
import { RefreshCgatButton } from "@/components/refresh-cgat-button";
import { CaseCalendar } from "@/components/case-calendar";
import { MobileCaseBrowser } from "@/components/mobile-case-browser";
import { CaseOrders } from "@/components/case-orders";
import { FetchAllOrdersButton } from "@/components/fetch-all-orders-button";
import { NextHearingEditor } from "@/components/next-hearing-editor";
import { CaseFiles } from "@/components/case-files";
import { LiveCasesProvider } from "@/components/live-cases";
import { createAdminClient } from "@/lib/supabase/admin";
import type { CaseFileRow } from "@/lib/case-files";
import type { Case, CaseOrderRow } from "@/lib/types";

// Supabase returns at most 1000 rows per request, so page through.
async function loadAllOrders(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<CaseOrderRow[]> {
  const rows: CaseOrderRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("case_orders")
      .select("*")
      .order("id")
      .range(from, from + 999)
      .returns<CaseOrderRow[]>();
    if (error || !data) break;
    rows.push(...data);
    if (data.length < 1000) break;
  }
  return rows;
}

// Newest order date first; on the same day the final order beats the
// order sheet; undated rows last.
function sortOrdersNewestFirst(a: CaseOrderRow, b: CaseOrderRow) {
  const byDate = (b.order_date ?? "").localeCompare(a.order_date ?? "");
  if (byDate !== 0) return byDate;
  if (a.order_type !== b.order_type) return a.order_type === "final" ? -1 : 1;
  return 0;
}

// Case Files are only readable with the server-side service-role key.
async function loadCaseFiles(): Promise<{
  enabled: boolean;
  byCase: Record<string, CaseFileRow[]>;
}> {
  const admin = createAdminClient();
  if (!admin) return { enabled: false, byCase: {} };
  const { data } = await admin
    .from("case_files")
    .select("id, case_id, file_name, size_bytes, uploaded_at")
    .order("uploaded_at", { ascending: false })
    .returns<CaseFileRow[]>();
  const byCase: Record<string, CaseFileRow[]> = {};
  for (const f of data ?? []) (byCase[f.case_id] ??= []).push(f);
  return { enabled: true, byCase };
}

// Whether "Refresh from CGAT" can work: the case was imported (linked) or
// its number is in a CAT format the refresh can read.
function canRefreshFromCgat(c: Case) {
  return Boolean(
    (c.cgat_case_type_id && c.cgat_case_no && c.cgat_case_year) ||
      (c.case_number && parseCgatCaseNo(c.case_number)),
  );
}

// Everything a search should find a case by: names, number, bench, court,
// status and the hearing date in both 2026-12-19 and 19/12/2026 forms.
function searchTextFor(c: Case) {
  const d = c.next_hearing_date;
  return [
    c.title,
    c.case_number,
    c.bench ?? "Srinagar",
    c.court,
    c.case_type,
    c.status,
    c.notes,
    d,
    d ? d.split("-").reverse().join("/") : null,
  ]
    .filter(Boolean)
    .join(" ");
}

function addDaysIso(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function formatShortDate(iso: string) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function Stat({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="card flex flex-col gap-0.5 px-4 py-3">
      <span className="eyebrow">{label}</span>
      <span className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
        {value}
      </span>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </div>
  );
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date: selectedDate } = await searchParams;
  const supabase = await createClient();
  const { data: cases, error } = await supabase
    .from("cases")
    .select("*")
    .order("next_hearing_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false })
    .returns<Case[]>();

  const [allOrders, caseFiles] = await Promise.all([
    loadAllOrders(supabase),
    loadCaseFiles(),
  ]);

  const ordersByCase: Record<string, CaseOrderRow[]> = {};
  for (const o of allOrders) {
    (ordersByCase[o.case_id] ??= []).push(o);
  }
  for (const list of Object.values(ordersByCase)) {
    list.sort(sortOrdersNewestFirst);
  }

  const allCases = cases ?? [];
  const calendarCases = allCases.map((c) => ({
    id: c.id,
    title: c.title,
    case_number: c.case_number,
    court: c.court,
    status: c.status,
    next_hearing_date: c.next_hearing_date,
    bench: c.bench ?? null,
  }));

  const visibleCases = selectedDate
    ? allCases.filter((c) => c.next_hearing_date === selectedDate)
    : allCases;

  const today = todayIso();
  const weekEnd = addDaysIso(today, 7);
  const hearingsToday = allCases.filter((c) => c.next_hearing_date === today).length;
  const hearingsThisWeek = allCases.filter(
    (c) => c.next_hearing_date && c.next_hearing_date >= today && c.next_hearing_date < weekEnd,
  ).length;

  return (
    <LiveCasesProvider cases={calendarCases} selectedDate={selectedDate ?? null}>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 animate-fade-in sm:px-6 lg:py-10">
        <PageHeader
          title="Your cases"
          subtitle="Hearings, latest CAT orders and your own case files in one place."
          actions={<FetchAllOrdersButton />}
        />

        <div className="grid grid-cols-3 gap-3">
          <Stat label="Tracked" value={allCases.length} />
          <Stat label="Today" value={hearingsToday} hint="hearings" />
          <Stat label="Next 7 days" value={hearingsThisWeek} hint="hearings" />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
          {/* Calendar: first on phones, sticky sidebar on desktop. */}
          <aside className="lg:sticky lg:top-20 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <section className="card card-pad flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h2 className="section-title">Hearing calendar</h2>
                <span className="eyebrow">IST</span>
              </div>
              <div className="lg:hidden">
                <CaseCalendar compact={false} />
              </div>
              <div className="hidden lg:block">
                <CaseCalendar />
              </div>
            </section>
          </aside>

          <CaseSearchProvider
            items={visibleCases.map((c) => ({ id: c.id, text: searchTextFor(c) }))}
          >
          <section className="flex min-w-0 flex-col gap-3 lg:col-start-1 lg:row-start-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="section-title">
                {selectedDate
                  ? `Hearings on ${formatShortDate(selectedDate)}`
                  : `All cases (${allCases.length})`}
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                {visibleCases.length > 0 && <CaseSearchButton />}
                {selectedDate && (
                  <Link href="/" scroll={false} className="btn btn-sm btn-soft">
                    Show all cases ×
                  </Link>
                )}
              </div>
            </div>

            <CaseSearchField />
            <CaseSearchNoResults />

            {error && (
              <p className="text-error text-sm" role="alert">
                Failed to load cases: {error.message}
              </p>
            )}

            {!error && allCases.length === 0 && (
              <EmptyState title="No cases yet">
                Add one below, or import your matters from the CAT Srinagar or
                Jammu bench on the Import page.
              </EmptyState>
            )}

            {!error && allCases.length > 0 && visibleCases.length === 0 && (
              <EmptyState icon="calendar" title="No hearings on this date">
                Pick another date on the calendar, or show all cases.
              </EmptyState>
            )}

            {!error && visibleCases.length > 0 && (
              <>
                <HideWhenNoMatches>
                <div className="card hidden overflow-x-auto lg:block">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Case</th>
                        <th>Next hearing</th>
                        <th>Orders</th>
                        <th>Case Files</th>
                        <th>
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleCases.map((c) => (
                        <SearchableRow key={c.id} id={c.id}>
                          <td className="min-w-48 max-w-64">
                            <div className="flex flex-col gap-1">
                              <span className="font-medium text-foreground">{c.title}</span>
                              <span>
                                <StatusPill status={c.status} />
                              </span>
                              <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                                <span className="font-mono text-[12px]">{c.case_number ?? "No case #"}</span>
                                <CaseBenchSelect caseId={c.id} bench={c.bench ?? null} />
                              </span>
                              {c.court && !/^CAT (Srinagar|Jammu)$/.test(c.court) && (
                                <span className="text-xs text-muted">{c.court}</span>
                              )}
                            </div>
                          </td>
                          <td className="whitespace-nowrap">
                            <NextHearingEditor caseId={c.id} value={c.next_hearing_date} />
                          </td>
                          <td className="min-w-40">
                            <CaseOrders caseId={c.id} orders={ordersByCase[c.id] ?? []} />
                          </td>
                          <td>
                            <CaseFiles
                              caseId={c.id}
                              caseTitle={c.title}
                              files={caseFiles.byCase[c.id] ?? []}
                              enabled={caseFiles.enabled}
                            />
                          </td>
                          <td>
                            <div className="flex flex-col items-end gap-1">
                              {canRefreshFromCgat(c) && <RefreshCgatButton caseId={c.id} />}
                              <DeleteCaseButton caseId={c.id} />
                            </div>
                          </td>
                        </SearchableRow>
                      ))}
                    </tbody>
                  </table>
                </div>
                </HideWhenNoMatches>

                <MobileCaseBrowser
                  cases={visibleCases}
                  ordersByCase={ordersByCase}
                  filesByCase={caseFiles.byCase}
                  filesEnabled={caseFiles.enabled}
                  refreshable={visibleCases.filter(canRefreshFromCgat).map((c) => c.id)}
                />
              </>
            )}
          </section>
          </CaseSearchProvider>

          <section className="card card-pad flex flex-col gap-4 lg:col-start-1 lg:row-start-2">
            <div>
              <h2 className="section-title">Add a case</h2>
              <p className="mt-0.5 text-xs text-muted">
                For CAT matters, importing is quicker: it fills everything in
                and links the case for refreshes.{" "}
                <Link href="/cgat-import" className="link">
                  Import from CGAT →
                </Link>
              </p>
            </div>
            <CaseForm />
          </section>
        </div>
      </main>
    </LiveCasesProvider>
  );
}
