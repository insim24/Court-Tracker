"use client";

import { useMemo, useState } from "react";
import { deleteCase } from "@/app/actions";
import { RefreshCgatButton } from "@/components/refresh-cgat-button";
import { CaseOrders } from "@/components/case-orders";
import { NextHearingEditor } from "@/components/next-hearing-editor";
import { CaseFiles } from "@/components/case-files";
import { StatusPill } from "@/components/status-pill";
import type { CaseFileRow } from "@/lib/case-files";
import type { Case, CaseOrderRow } from "@/lib/types";

function SearchIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      className="text-accent"
    >
      <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M11 11L14.5 14.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MobileCaseBrowser({
  cases,
  ordersByCase,
  filesByCase,
  filesEnabled,
}: {
  cases: Case[];
  ordersByCase: Record<string, CaseOrderRow[]>;
  filesByCase: Record<string, CaseFileRow[]>;
  filesEnabled: boolean;
}) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return cases;
    return cases.filter((c) =>
      [c.title, c.case_number, c.court, c.status]
        .filter((v): v is string => Boolean(v))
        .some((v) => v.toLowerCase().includes(q)),
    );
  }, [cases, query]);

  return (
    <>
      <div className="flex flex-col gap-3 lg:hidden">
        {filtered.length === 0 && (
          <p className="rounded-2xl border border-dashed border-accent-border p-4 text-center text-sm text-zinc-500 dark:text-zinc-400">
            No cases match &quot;{query}&quot;.
          </p>
        )}
        {filtered.map((c) => (
          <div
            key={c.id}
            className="flex flex-col gap-2 rounded-2xl border border-accent-border bg-surface p-4 shadow-sm transition-all duration-200 active:scale-[0.98]"
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-semibold text-foreground">
                {c.title}
              </h3>
              <StatusPill status={c.status} />
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
              <div>
                <dt className="text-zinc-400 0">Case #</dt>
                <dd className="text-muted">
                  {c.case_number ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-zinc-400 0">Court</dt>
                <dd className="text-muted">
                  {c.court ?? "—"}
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-zinc-400 0">
                  Next hearing
                </dt>
                <dd className="font-medium text-accent-strong">
                  <NextHearingEditor
                    caseId={c.id}
                    value={c.next_hearing_date}
                  />
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="text-zinc-400 0">Latest order</dt>
                <dd>
                  <CaseOrders caseId={c.id} orders={ordersByCase[c.id] ?? []} />
                </dd>
              </div>
              <div className="col-span-2">
                <dt className="mb-1 text-zinc-400 0">Case files</dt>
                <dd>
                  <CaseFiles
                    caseId={c.id}
                    caseTitle={c.title}
                    files={filesByCase[c.id] ?? []}
                    enabled={filesEnabled}
                  />
                </dd>
              </div>
            </dl>
            <div className="mt-1 flex items-center justify-between gap-2 border-t border-blue-50 pt-2">
              <div>
                {c.cgat_case_type_id && c.cgat_case_no && c.cgat_case_year && (
                  <RefreshCgatButton caseId={c.id} />
                )}
              </div>
              <form action={deleteCase.bind(null, c.id)}>
                <button
                  type="submit"
                  className="rounded-full px-2.5 py-1 text-xs font-medium text-red-600 transition-colors duration-200 hover:bg-red-50 active:scale-95 dark:hover:bg-red-950/30"
                >
                  Delete
                </button>
              </form>
            </div>
          </div>
        ))}
      </div>

      <div className="lg:hidden">
        <div className="relative">
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2">
            <SearchIcon />
          </span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search your cases…"
            aria-label="Search your cases"
            className="w-full rounded-full border border-accent-border bg-surface py-2.5 pr-4 pl-9 text-sm text-foreground shadow-sm transition-all duration-200 outline-none placeholder:text-zinc-400 focus:border-accent focus:ring-2 focus:ring-accent-bg"
          />
        </div>
      </div>
    </>
  );
}
