"use client";

import { useState } from "react";
import { CASE_TYPES, type CgatCaseResult } from "@/lib/adapters/cgat-cases";
import type { BenchFilter } from "@/lib/benches";
import { EmptyState } from "@/components/ui";
import { CgatResultsTable, type NormalizedCgatResult } from "./results-table";
import { searchBenches } from "./search-benches";

export function CaseNoTab({ bench }: { bench: BenchFilter }) {
  const [caseTypeId, setCaseTypeId] = useState("1");
  const [caseNo, setCaseNo] = useState("");
  const [caseYear, setCaseYear] = useState("");
  const [results, setResults] = useState<NormalizedCgatResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!caseTypeId || !caseNo.trim() || !caseYear.trim()) return;
    setSearching(true);
    const { results, errors } = await searchBenches<CgatCaseResult>(bench, "case-status", {
      caseTypeId,
      caseNo: caseNo.trim(),
      caseYear: caseYear.trim(),
    });
    setResults(
      results.map((r) => ({
        bench: r.bench,
        caseno: r.caseno,
        diaryno: r.diaryno,
        applicant: r.applicant,
        respondent: r.respondent,
        dateoffiling: r.dateoffiling,
        status: r.casestatus ?? null,
      })),
    );
    setErrors(errors);
    setSearching(false);
  }

  return (
    <div className="flex flex-col gap-6">
      <form
        onSubmit={handleSearch}
        className="card card-pad grid grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_7rem_7rem_auto] sm:items-end"
      >
        <div className="col-span-2 sm:col-span-1">
          <label htmlFor="caseTypeId" className="label">Case type</label>
          <select
            id="caseTypeId"
            value={caseTypeId}
            onChange={(e) => setCaseTypeId(e.target.value)}
            required
            className="input"
          >
            {Object.entries(CASE_TYPES).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="caseNo" className="label">Case no.</label>
          <input
            id="caseNo"
            inputMode="numeric"
            value={caseNo}
            onChange={(e) => setCaseNo(e.target.value)}
            required
            className="input"
            placeholder="130"
          />
        </div>
        <div>
          <label htmlFor="caseYear" className="label">Year</label>
          <input
            id="caseYear"
            inputMode="numeric"
            value={caseYear}
            onChange={(e) => setCaseYear(e.target.value)}
            required
            className="input"
            placeholder="2025"
          />
        </div>
        <button type="submit" disabled={searching} className="btn btn-primary col-span-2 min-h-11 sm:col-span-1">
          {searching ? "Searching…" : "Search"}
        </button>
      </form>

      {errors.map((err) => (
        <p key={err} className="text-error text-sm" role="alert">
          {err}
        </p>
      ))}
      {results && results.length === 0 && errors.length === 0 && (
        <EmptyState icon="search" title="No matching case found">
          Check the case type, number and year, or try the other bench.
        </EmptyState>
      )}
      {results && <CgatResultsTable results={results} />}
    </div>
  );
}
