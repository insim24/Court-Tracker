import { caseBench } from "@/lib/benches";

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  children,
  icon = "inbox",
  compact = false,
}: {
  title: string;
  children?: React.ReactNode;
  icon?: "inbox" | "calendar" | "search" | "board";
  compact?: boolean;
}) {
  const paths: Record<string, React.ReactNode> = {
    inbox: <path d="M4 13h4l1.5 2.5h5L16 13h4M5.5 5h13L21 13v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5z" />,
    calendar: (
      <>
        <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
        <path d="M3.5 10h17M8 3v4M16 3v4" />
      </>
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="6.5" />
        <path d="m20 20-4.2-4.2" />
      </>
    ),
    board: (
      <>
        <rect x="3" y="4" width="18" height="13" rx="2.5" />
        <path d="M8 21h8M12 17v4" />
      </>
    ),
  };
  return (
    <div
      className={[
        "flex flex-col items-center justify-center rounded-2xl border border-dashed border-border text-center",
        compact ? "gap-1.5 px-4 py-5" : "gap-2 px-6 py-10",
      ].join(" ")}
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-bg text-accent-strong">
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          {paths[icon]}
        </svg>
      </span>
      <p className="text-sm font-medium text-foreground">{title}</p>
      {children && <div className="max-w-sm text-xs text-muted">{children}</div>}
    </div>
  );
}

export function BenchBadge({ bench }: { bench: string | null | undefined }) {
  const b = caseBench(bench);
  return (
    <span className={`badge ${b === "Jammu" ? "badge-jammu" : "badge-srinagar"}`}>
      {b}
    </span>
  );
}
