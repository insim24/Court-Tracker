"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { EmptyState } from "@/components/ui";

// Search over the case list. The page passes one searchable string per
// case; rows (desktop table) and cards (phone) hide themselves when their
// case doesn't match, so the server-rendered list stays as it is.

type SearchItem = { id: string; text: string };

type CaseSearchValue = {
  query: string;
  setQuery: (q: string) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
  matches: (id: string) => boolean;
  matchCount: number;
  total: number;
};

const CaseSearchContext = createContext<CaseSearchValue | null>(null);

function normalize(value: string) {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

export function CaseSearchProvider({
  items,
  children,
}: {
  items: SearchItem[];
  children: React.ReactNode;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const value = useMemo<CaseSearchValue>(() => {
    // Every word must appear somewhere, in any order: "saleem jammu" finds
    // Mohd Saleem's Jammu case.
    const words = normalize(query).split(" ").filter(Boolean);
    const matched = new Set(
      items
        .filter((item) => {
          const hay = normalize(item.text);
          return words.every((w) => hay.includes(w));
        })
        .map((item) => item.id),
    );
    return {
      query,
      setQuery,
      open,
      setOpen,
      matches: (id) => words.length === 0 || matched.has(id),
      matchCount: words.length === 0 ? items.length : matched.size,
      total: items.length,
    };
  }, [items, query, open]);

  return <CaseSearchContext.Provider value={value}>{children}</CaseSearchContext.Provider>;
}

export function useCaseSearch(): CaseSearchValue | null {
  return useContext(CaseSearchContext);
}

function SearchIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="none" aria-hidden>
      <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M11 11l3.5 3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

// The Search button next to the list heading.
export function CaseSearchButton() {
  const search = useCaseSearch();
  if (!search) return null;
  const { open, setOpen, query, setQuery } = search;
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls="case-search-field"
      onClick={() => {
        if (open) setQuery("");
        setOpen(!open);
      }}
      className={`btn btn-sm ${open || query ? "btn-primary" : "btn-secondary"}`}
    >
      <SearchIcon className="h-3.5 w-3.5" />
      {open ? "Close search" : "Search"}
    </button>
  );
}

// The search box itself, shown under the heading once Search is tapped.
export function CaseSearchField() {
  const search = useCaseSearch();
  const inputRef = useRef<HTMLInputElement>(null);
  const open = search?.open ?? false;

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  if (!search || !open) return null;
  const { query, setQuery, setOpen, matchCount, total } = search;

  return (
    <div id="case-search-field" className="flex flex-col gap-1.5">
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted">
          <SearchIcon />
        </span>
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setQuery("");
              setOpen(false);
            }
          }}
          placeholder="Search by name, case no., bench, status or date…"
          aria-label="Search your cases"
          className="input rounded-full pr-10 pl-10 [&::-webkit-search-cancel-button]:appearance-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-surface-hover hover:text-foreground"
          >
            ×
          </button>
        )}
      </div>
      {query.trim() && (
        <p className="px-1 text-xs text-muted" aria-live="polite">
          {matchCount} of {total} case{total === 1 ? "" : "s"} match
        </p>
      )}
    </div>
  );
}

// A desktop table row that hides itself when its case doesn't match.
export function SearchableRow({ id, children }: { id: string; children: React.ReactNode }) {
  const search = useCaseSearch();
  if (search && !search.matches(id)) return null;
  return <tr>{children}</tr>;
}

export function CaseSearchNoResults() {
  const search = useCaseSearch();
  if (!search || !search.query.trim() || search.matchCount > 0) return null;
  return (
    <EmptyState icon="search" title={`No cases match "${search.query.trim()}"`} compact>
      Try part of a name, a case number like 2762/2021, or a bench.
    </EmptyState>
  );
}

// Hides its children (e.g. the table and its header row) when a search
// matches nothing, so only the "no cases match" message shows.
export function HideWhenNoMatches({ children }: { children: React.ReactNode }) {
  const search = useCaseSearch();
  if (search && search.query.trim() && search.matchCount === 0) return null;
  return <>{children}</>;
}
