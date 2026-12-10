import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { CaseForm } from "@/components/case-form";
import { RefreshCgatButton } from "@/components/refresh-cgat-button";
import { CaseCalendar } from "@/components/case-calendar";
import { MobileCaseBrowser } from "@/components/mobile-case-browser";
import { CaseOrders } from "@/components/case-orders";
import { FetchAllOrdersButton } from "@/components/fetch-all-orders-button";
import { NextHearingEditor } from "@/components/next-hearing-editor";
import { CaseFiles } from "@/components/case-files";
import { LiveCasesProvider } from "@/components/live-cases";
import { deleteCase } from "@/app/actions";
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
    .select("id, case_id, file_name, size_bytes, created_at")
    .order("created_at", { ascending: false })
    .returns<CaseFileRow[]>();
  const byCase: Record<string, CaseFileRow[]> = {};
  for (const f of data ?? []) (byCase[f.case_id] ??= []).push(f);
  return { enabled: true, byCase };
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

  const calendarCases = (cases ?? []).map((c) => ({
    id: c.id,
    title: c.title,
    case_number: c.case_number,
    court: c.court,
    status: c.status,
    next_hearing_date: c.next_hearing_date,
  }));

  const visibleCases = selectedDate
    ? (cases ?? []).filter((c) => c.next_hearing_date === selectedDate)
    : (cases ?? []);

  return (
    <LiveCasesProvider cases={calendarCases} selectedDate={selectedDate ?? null}>
    <div className="relative flex flex-1 flex-col overflow-hidden bg-background font-sans animate-fade-in">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-b from-accent-bg via-accent-bg/60 to-transparent lg:hidden"
      />
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-5 py-8 sm:px-6 lg:gap-8 lg:py-12">
        <div className="flex flex-wrap items-center justify-between gap-3 lg:flex-nowrap">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Court Case Tracker
          </h1>
          <div className="flex flex-wrap gap-3 lg:gap-4">
            <Link
              href="/cause-list"
              className="text-sm font-medium text-accent hover:underline"
            >
              Cause List Watcher →
            </Link>
            <Link
              href="/cgat-import"
              className="text-sm font-medium text-accent hover:underline"
            >
              Import from CGAT Srinagar →
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_260px] lg:items-start lg:gap-8">
          <aside className="lg:sticky lg:top-8 lg:col-start-2 lg:row-start-1 lg:row-span-2">
            {/* Mobile: full-size hero calendar */}
            <div className="flex flex-col gap-3 rounded-2xl border border-accent-border bg-gradient-to-br from-surface to-accent-bg p-4 shadow-sm shadow-accent-border/80 lg:hidden dark:shadow-none">
              <h2 className="text-sm font-semibold tracking-wide text-accent-strong uppercase">
                Your Calendar
              </h2>
              <CaseCalendar compact={false} />
            </div>
            {/* Desktop: original compact sidebar calendar, unchanged */}
            <div className="hidden lg:flex lg:flex-col lg:gap-3">
              <h2 className="text-sm font-medium text-foreground">
                Calendar
              </h2>
              <CaseCalendar />
            </div>
          </aside>

          <section className="flex flex-col gap-3 lg:col-start-1 lg:row-start-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-medium text-foreground">
                {selectedDate ? `Cases on ${selectedDate}` : "Cases"}
              </h2>
              <div className="flex flex-wrap items-center gap-3">
                <FetchAllOrdersButton />
                {selectedDate && (
                  <Link
                    href="/"
                    className="text-sm font-medium text-accent hover:underline"
                  >
                    Clear filter ×
                  </Link>
                )}
              </div>
            </div>

            {error && (
              <p className="text-sm text-red-600" role="alert">
                Failed to load cases: {error.message}
              </p>
            )}

            {!error && (!cases || cases.length === 0) && (
              <p className="text-sm text-muted">
                No cases yet. Add one below.
              </p>
            )}

            {!error && cases && cases.length > 0 && selectedDate && visibleCases.length === 0 && (
              <p className="text-sm text-muted">
                No cases have a hearing on this date.
              </p>
            )}

            {!error && visibleCases.length > 0 && (
              <>
                {/* Desktop: original table, unchanged */}
                <div className="hidden overflow-x-auto rounded-lg border border-border lg:block">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-surface-hover">
                      <tr>
                        <th className="px-3 py-2 font-medium">Title</th>
                        <th className="px-3 py-2 font-medium">Case #</th>
                        <th className="px-3 py-2 font-medium">Court</th>
                        <th className="px-3 py-2 font-medium">Status</th>
                        <th className="px-3 py-2 font-medium">Next hearing</th>
                        <th className="px-3 py-2 font-medium">Orders</th>
                        <th className="px-3 py-2 font-medium">Case Files</th>
                        <th className="px-3 py-2 font-medium">
                          <span className="sr-only">Actions</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleCases.map((c) => (
                        <tr
                          key={c.id}
                          className="border-t border-border"
                        >
                          <td className="px-3 py-2">{c.title}</td>
                          <td className="px-3 py-2">{c.case_number ?? "—"}</td>
                          <td className="px-3 py-2">{c.court ?? "—"}</td>
                          <td className="px-3 py-2 capitalize">{c.status}</td>
                          <td className="px-3 py-2">
                            <NextHearingEditor
                              caseId={c.id}
                              value={c.next_hearing_date}
                            />
                          </td>
                          <td className="min-w-40 px-3 py-2 align-top">
                            <CaseOrders
                              caseId={c.id}
                              orders={ordersByCase[c.id] ?? []}
                            />
                          </td>
                          <td className="px-3 py-2 align-top">
                            <CaseFiles
                              caseId={c.id}
                              caseTitle={c.title}
                              files={caseFiles.byCase[c.id] ?? []}
                              enabled={caseFiles.enabled}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex flex-col items-end gap-2">
                              {c.cgat_case_type_id &&
                                c.cgat_case_no &&
                                c.cgat_case_year && (
                                  <RefreshCgatButton caseId={c.id} />
                                )}
                              <form action={deleteCase.bind(null, c.id)}>
                                <button
                                  type="submit"
                                  className="text-xs text-red-600 hover:underline"
                                >
                                  Delete
                                </button>
                              </form>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile: interactive card list + search bar (search appears after the list) */}
                <MobileCaseBrowser
                  cases={visibleCases}
                  ordersByCase={ordersByCase}
                  filesByCase={caseFiles.byCase}
                  filesEnabled={caseFiles.enabled}
                />
              </>
            )}
          </section>

          <section className="flex flex-col gap-3 lg:col-start-1 lg:row-start-1">
            <h2 className="text-lg font-medium text-foreground">
              Add a Case
            </h2>
            <CaseForm />
          </section>
        </div>
      </main>
    </div>
    </LiveCasesProvider>
  );
}
