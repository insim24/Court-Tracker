import Link from "next/link";
import { BENCH_FILTERS, BENCH_SLUG, type BenchFilter } from "@/lib/benches";

export function benchFilterSlug(filter: BenchFilter): string {
  return filter === "Both" ? "both" : BENCH_SLUG[filter];
}

const segment = (active: boolean) =>
  [
    "flex-1 rounded-full px-4 py-1.5 text-center text-sm font-medium transition-colors sm:flex-none",
    active
      ? "bg-primary text-primary-fg shadow-sm"
      : "text-muted hover:bg-surface-hover hover:text-foreground",
  ].join(" ");

const wrapper =
  "flex w-full items-center gap-1 rounded-full border border-border bg-surface p-1 shadow-sm sm:w-auto sm:self-start";

// Srinagar | Jammu | Both, as links (keeps the choice in the URL).
export function BenchLinkTabs({
  current,
  basePath,
  params = {},
}: {
  current: BenchFilter;
  basePath: string;
  params?: Record<string, string | undefined>;
}) {
  return (
    <nav aria-label="Bench" className={wrapper}>
      {BENCH_FILTERS.map((f) => {
        const q = new URLSearchParams();
        q.set("bench", benchFilterSlug(f));
        for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
        return (
          <Link
            key={f}
            href={`${basePath}?${q.toString()}`}
            scroll={false}
            aria-current={f === current ? "page" : undefined}
            className={segment(f === current)}
          >
            {f}
          </Link>
        );
      })}
    </nav>
  );
}

// The same control as buttons, for client-side state.
export function BenchButtonTabs({
  value,
  onChange,
}: {
  value: BenchFilter;
  onChange: (value: BenchFilter) => void;
}) {
  return (
    <div role="radiogroup" aria-label="Bench" className={wrapper}>
      {BENCH_FILTERS.map((f) => (
        <button
          key={f}
          type="button"
          role="radio"
          aria-checked={f === value}
          onClick={() => onChange(f)}
          className={segment(f === value)}
        >
          {f}
        </button>
      ))}
    </div>
  );
}
