"use client";

import { useState, useTransition } from "react";
import { importCgatCases, type ImportCasesState } from "@/app/actions";
import { StatusPill } from "@/components/status-pill";
import { BenchBadge } from "@/components/ui";
import type { Bench } from "@/lib/benches";

const initialImportState: ImportCasesState = {
  error: null,
  imported: 0,
  skipped: 0,
};

export type NormalizedCgatResult = {
  bench: Bench;
  // null when the matter only has a diary number and was never formally
  // assigned a case number (e.g. rejected before registration).
  caseno: string | null;
  diaryno: string;
  applicant: string;
  respondent: string;
  dateoffiling: string;
  status: string | null;
};

// Diary numbers repeat across benches, so a row is identified by both.
const rowKey = (r: NormalizedCgatResult) => `${r.bench}|${r.diaryno}`;

export function CgatResultsTable({ results }: { results: NormalizedCgatResult[] }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [importState, setImportState] = useState<ImportCasesState>(initialImportState);
  const [isImporting, startImport] = useTransition();

  function toggle(key: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleAll() {
    setSelected((prev) =>
      prev.size === results.length ? new Set() : new Set(results.map(rowKey)),
    );
  }

  function handleImport() {
    const rows = results
      .filter((r) => selected.has(rowKey(r)))
      .map((r) => ({
        bench: r.bench,
        caseno: r.caseno,
        diaryno: r.diaryno,
        applicant: r.applicant,
        respondent: r.respondent,
        status: r.status ?? undefined,
      }));
    startImport(async () => {
      const result = await importCgatCases(rows);
      setImportState(result);
      if (!result.error) setSelected(new Set());
    });
  }

  if (results.length === 0) return null;
  const allSelected = selected.size === results.length && results.length > 0;

  return (
    <section className="flex flex-col gap-3">
      <div className="sticky top-[72px] z-10 -mx-1 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-background/90 px-1 py-2 backdrop-blur">
        <h2 className="section-title">
          {results.length} result{results.length === 1 ? "" : "s"}
        </h2>
        <button
          onClick={handleImport}
          disabled={selected.size === 0 || isImporting}
          className="btn btn-primary"
        >
          {isImporting ? "Importing…" : `Import selected (${selected.size})`}
        </button>
      </div>

      {importState.error && (
        <p className="text-error text-sm" role="alert">
          {importState.error}
        </p>
      )}
      {!importState.error && (importState.imported > 0 || importState.skipped > 0) && (
        <p className="text-success text-sm" role="status">
          Imported {importState.imported}
          {importState.skipped > 0 && ` (${importState.skipped} already in your cases, skipped)`}.
        </p>
      )}

      <label className="flex items-center gap-2 px-1 text-sm text-muted md:hidden">
        <input type="checkbox" checked={allSelected} onChange={toggleAll} className="h-4 w-4 accent-[var(--primary)]" />
        Select all
      </label>

      {/* Phones: tappable cards. */}
      <ul className="flex flex-col gap-2 md:hidden">
        {results.map((r) => {
          const key = rowKey(r);
          const on = selected.has(key);
          return (
            <li key={key}>
              <label
                className={[
                  "card flex cursor-pointer items-start gap-3 p-4 transition-colors",
                  on ? "border-accent bg-accent-bg/50" : "",
                ].join(" ")}
              >
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => toggle(key)}
                  className="mt-1 h-4 w-4 shrink-0 accent-[var(--primary)]"
                />
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[13px] font-medium text-foreground">
                      {r.caseno ?? `Diary ${r.diaryno}`}
                    </span>
                    <BenchBadge bench={r.bench} />
                    {r.status && <StatusPill status={r.status} />}
                  </span>
                  <span className="text-sm text-foreground">
                    {r.applicant} <span className="text-muted">vs</span> {r.respondent}
                  </span>
                  <span className="text-xs text-muted">Filed {r.dateoffiling}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>

      {/* Desktop: table. */}
      <div className="card hidden overflow-hidden md:block">
        <table className="data-table">
          <thead>
            <tr>
              <th className="w-10">
                <input
                  type="checkbox"
                  aria-label="Select all"
                  checked={allSelected}
                  onChange={toggleAll}
                  className="h-4 w-4 accent-[var(--primary)]"
                />
              </th>
              <th>Case no</th>
              <th>Bench</th>
              <th>Applicant</th>
              <th>Respondent</th>
              <th>Filed</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {results.map((r) => {
              const key = rowKey(r);
              return (
                <tr
                  key={key}
                  onClick={() => toggle(key)}
                  className={`cursor-pointer ${selected.has(key) ? "bg-accent-bg/50" : ""}`}
                >
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Select ${r.caseno ?? r.diaryno}`}
                      checked={selected.has(key)}
                      onChange={() => toggle(key)}
                      onClick={(e) => e.stopPropagation()}
                      className="h-4 w-4 accent-[var(--primary)]"
                    />
                  </td>
                  <td className="font-mono text-[13px] whitespace-nowrap">
                    {r.caseno ?? (
                      <span className="text-muted" title="No case number assigned yet">
                        Diary {r.diaryno}
                      </span>
                    )}
                  </td>
                  <td>
                    <BenchBadge bench={r.bench} />
                  </td>
                  <td>{r.applicant}</td>
                  <td>{r.respondent}</td>
                  <td className="whitespace-nowrap">{r.dateoffiling}</td>
                  <td>{r.status ? <StatusPill status={r.status} /> : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
