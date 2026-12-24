import { BenchBadge } from "@/components/ui";
import type { ListedCase } from "./types";

// One cause list entry: court, then serial number, then the case name in
// capitals and the case number. Used for today's cases and the full list,
// so every card on the page reads the same way.
export function CaseCard({
  item,
  showBench,
  emphasis = false,
}: {
  item: ListedCase;
  showBench: boolean;
  emphasis?: boolean;
}) {
  const mine = item.tracked || item.watchedAdvocate;
  return (
    <article
      className={[
        "card flex gap-3 p-3.5 sm:p-4",
        mine ? "border-accent-border" : "",
        emphasis ? "bg-gradient-to-br from-surface to-accent-bg/50" : "",
      ].join(" ")}
    >
      <div className="flex w-16 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl bg-accent-bg px-1 py-2 text-accent-strong">
        <span className="text-[10px] font-semibold tracking-wider uppercase">
          {item.courtNo === null ? "Regr." : "Court"}
        </span>
        <span className="text-xl leading-none font-bold tabular-nums">{item.courtNo ?? "DR"}</span>
        <span className="mt-1 rounded-full bg-surface px-2 py-px text-[11px] font-semibold tabular-nums shadow-sm">
          Sl. {item.serialNo ?? "—"}
        </span>
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-[13px] leading-snug font-semibold tracking-wide text-foreground uppercase sm:text-sm">
          {item.title}
        </p>
        <p className="font-mono text-[13px] text-accent-strong">{item.caseNo}</p>
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {item.tracked && <span className="badge badge-accent">Tracked</span>}
          {item.watchedAdvocate && <span className="badge badge-warning">{item.watchedAdvocate}</span>}
          {showBench && <BenchBadge bench={item.bench} />}
          {item.isPaperless && <span className="badge badge-neutral">Paperless</span>}
          {item.withAbove && <span className="badge badge-neutral">With above</span>}
        </div>
        {(item.judge || item.category || item.advocate) && (
          <p className="text-xs text-muted">
            {[item.category, item.judge, item.advocate && `Adv. ${item.advocate}`]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
      </div>
    </article>
  );
}
