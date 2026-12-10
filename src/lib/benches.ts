// The CAT benches this app follows. Each one has its own numeric "schema
// id" in CGAT's backend, used by every CGAT source (case status, party and
// advocate search, cause list, display board, orders). The ids are the
// values of the bench dropdown on cis.cgat.gov.in/catlive/display_causelist.php.
export const BENCHES = ["Srinagar", "Jammu"] as const;
export type Bench = (typeof BENCHES)[number];

export const BENCH_SCHEMA_ID: Record<Bench, number> = {
  Srinagar: 119,
  Jammu: 117,
};

// URL-safe slugs, e.g. /api/cgat/jammu/case-status.
export const BENCH_SLUG: Record<Bench, string> = {
  Srinagar: "srinagar",
  Jammu: "jammu",
};

export function isBench(value: unknown): value is Bench {
  return typeof value === "string" && (BENCHES as readonly string[]).includes(value);
}

export function benchFromSlug(slug: string | null | undefined): Bench | null {
  const match = BENCHES.find((b) => BENCH_SLUG[b] === slug?.toLowerCase());
  return match ?? null;
}

// A page-level choice: one bench, or both.
export type BenchFilter = Bench | "Both";
export const BENCH_FILTERS: BenchFilter[] = ["Srinagar", "Jammu", "Both"];

export function parseBenchFilter(
  value: string | null | undefined,
  fallback: BenchFilter = "Both",
): BenchFilter {
  if (value?.toLowerCase() === "both") return "Both";
  const bench = benchFromSlug(value) ?? (isBench(value) ? value : null);
  return bench ?? fallback;
}

export function benchesFor(filter: BenchFilter): Bench[] {
  return filter === "Both" ? [...BENCHES] : [filter];
}

// Cases created before benches existed (and any manually-added case with no
// bench set) were Srinagar-only, so that stays their default.
export function caseBench(bench: string | null | undefined): Bench {
  return isBench(bench) ? bench : "Srinagar";
}
