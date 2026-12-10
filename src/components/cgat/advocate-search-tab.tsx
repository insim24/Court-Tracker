"use client";

import { useState } from "react";
import type { CgatAdvocateSearchResult } from "@/lib/adapters/cgat-cases";
import type { BenchFilter } from "@/lib/benches";
import { EmptyState } from "@/components/ui";
import { CgatResultsTable, type NormalizedCgatResult } from "./results-table";
import { searchBenches } from "./search-benches";

export function AdvocateSearchTab({ bench }: { bench: BenchFilter }) {
  const [advType, setAdvType] = useState<"1" | "2">("1");
  const [advName, setAdvName] = useState("");
  const [results, setResults] = useState<NormalizedCgatResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!advName.trim()) return;
    setSearching(true);
    const { results, errors } = await searchBenches<CgatAdvocateSearchResult>(
      bench,
      "advocate-search",
      { advType, advName: advName.trim() },
    );
    setResults(
      results.map((r) => ({
        bench: r.bench,
        caseno: r.caseno,
        diaryno: r.diaryno,
        applicant: r.applicant,
        respondent: r.respondent,
        dateoffiling: r.dateoffiling,
        status: r.stage ?? null,
      })),
    );
    setErrors(errors);
    setSearching(false);
  }

  return (
    <div className="flex flex-col gap-6">
      <form
        onSubmit={handleSearch}
        className="card card-pad grid grid-cols-1 gap-3 sm:grid-cols-[10rem_minmax(0,1fr)_auto] sm:items-end"
      >
        <div>
          <label htmlFor="advType" className="label">Advocate for</label>
          <select
            id="advType"
            value={advType}
            onChange={(e) => setAdvType(e.target.value as "1" | "2")}
            className="input"
          >
            <option value="1">Applicant</option>
            <option value="2">Respondent</option>
          </select>
        </div>
        <div>
          <label htmlFor="advName" className="label">Advocate name</label>
          <input
            id="advName"
            value={advName}
            onChange={(e) => setAdvName(e.target.value)}
            required
            className="input"
            placeholder="e.g. Satinder Singh"
          />
        </div>
        <button type="submit" disabled={searching} className="btn btn-primary min-h-11">
          {searching ? "Searching…" : "Search"}
        </button>
      </form>

      {errors.map((err) => (
        <p key={err} className="text-error text-sm" role="alert">
          {err}
        </p>
      ))}
      {results && results.length === 0 && errors.length === 0 && (
        <EmptyState icon="search" title="No cases found for that advocate" />
      )}
      {results && <CgatResultsTable results={results} />}
    </div>
  );
}
