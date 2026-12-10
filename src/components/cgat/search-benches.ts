import { BENCH_SLUG, benchesFor, type Bench, type BenchFilter } from "@/lib/benches";

// Runs one CGAT search on each selected bench (in parallel) and tags every
// result with the bench it came from. A failure on one bench is reported
// without hiding the other bench's results.
export async function searchBenches<T>(
  filter: BenchFilter,
  endpoint: "case-status" | "party-search" | "advocate-search",
  query: Record<string, string>,
): Promise<{ results: (T & { bench: Bench })[]; errors: string[] }> {
  const qs = new URLSearchParams(query).toString();
  const settled = await Promise.all(
    benchesFor(filter).map(async (bench) => {
      try {
        const res = await fetch(`/api/cgat/${BENCH_SLUG[bench]}/${endpoint}?${qs}`);
        const data = await res.json();
        if (!res.ok) {
          return { bench, rows: [] as T[], error: `${bench}: ${data.error ?? "search failed"}` };
        }
        return { bench, rows: data as T[], error: null };
      } catch {
        return { bench, rows: [] as T[], error: `${bench}: search failed` };
      }
    }),
  );
  return {
    results: settled.flatMap((s) => s.rows.map((r) => ({ ...r, bench: s.bench }))),
    errors: settled.flatMap((s) => (s.error ? [s.error] : [])),
  };
}
