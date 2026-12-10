"use client";

import { useMemo, useState } from "react";
import { RefreshCgatButton } from "@/components/refresh-cgat-button";
import { CaseOrders } from "@/components/case-orders";
import { NextHearingEditor } from "@/components/next-hearing-editor";
import { CaseFiles } from "@/components/case-files";
import { CaseBenchSelect } from "@/components/case-bench-select";
import { DeleteCaseButton } from "@/components/delete-case-button";
import { StatusPill } from "@/components/status-pill";
import { EmptyState } from "@/components/ui";
import type { CaseFileRow } from "@/lib/case-files";
import type { Case, CaseOrderRow } from "@/lib/types";

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="text-muted" aria-hidden>
      <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M11 11L14.5 14.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

// Phone layout: one card per case, then the search box (calendar first,
// then the list, then search, as the page has always been ordered).
export function MobileCaseBrowser({
  cases,
  ordersByCase,
  filesByCase,
  filesEnabled,
  refreshable,
}: {
  cases: Case[];
  ordersByCase: Record<string, CaseOrderRow[]>;
  filesByCase: Record<string, CaseFileRow[]>;
  filesEnabled: boolean;
  refreshable: string[];
}) {
  const [query, setQuery] = useState("");
  const canRefresh = useMemo(() => new Set(refreshable), [refreshable]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return cases;
    return cases.filter((c) =>
      [c.title, c.case_number, c.court, c.status, c.bench]
        .filter((v): v is string => Boolean(v))
        .some((v) => v.toLowerCase().includes(q)),
    );
  }, [cases, query]);

  return (
    <>
      <div className="flex flex-col gap-3 lg:hidden">
        {filtered.length === 0 && (
          <EmptyState icon="search" title={`No cases match "${query}"`} compact />
        )}
        {filtered.map((c) => (
          <article key={c.id} className="card flex flex-col gap-3 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1">
                <h3 className="text-[15px] leading-snug font-semibold text-foreground">
                  {c.title}
                </h3>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                  <span className="font-mono text-[12px]">{c.case_number ?? "No case #"}</span>
                  <CaseBenchSelect caseId={c.id} bench={c.bench ?? null} />
                </div>
              </div>
              <StatusPill status={c.status} />
            </div>

            <div className="grid grid-cols-1 gap-3 rounded-xl bg-surface-hover/60 p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="eyebrow">Next hearing</span>
                <span className="font-medium text-foreground">
                  <NextHearingEditor caseId={c.id} value={c.next_hearing_date} />
                </span>
              </div>
              <div className="flex flex-col gap-1.5 border-t border-border pt-3">
                <span className="eyebrow">Latest order</span>
                <CaseOrders caseId={c.id} orders={ordersByCase[c.id] ?? []} />
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-border pt-3">
                <span className="eyebrow">Case files</span>
                <CaseFiles
                  caseId={c.id}
                  caseTitle={c.title}
                  files={filesByCase[c.id] ?? []}
                  enabled={filesEnabled}
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div>{canRefresh.has(c.id) && <RefreshCgatButton caseId={c.id} />}</div>
              <DeleteCaseButton caseId={c.id} />
            </div>
          </article>
        ))}
      </div>

      <div className="lg:hidden">
        <div className="relative">
          <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2">
            <SearchIcon />
          </span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search your cases…"
            aria-label="Search your cases"
            className="input rounded-full pl-10"
          />
        </div>
      </div>
    </>
  );
}
