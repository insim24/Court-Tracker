"use client";

import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { fetchCaseOrders, type FetchOrdersState } from "@/app/actions";
import type { CaseOrderRow } from "@/lib/types";

const initialState: FetchOrdersState = { error: null, message: null };

function formatDate(value: string | null) {
  if (!value) return "Undated";
  return new Date(value + "T00:00:00").toLocaleDateString("en-GB");
}

function TypeBadge({ type }: { type: CaseOrderRow["order_type"] }) {
  return (
    <span
      className={
        type === "final"
          ? "rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
          : "rounded-full bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
      }
    >
      {type === "final" ? "Final order" : "Order sheet"}
    </span>
  );
}

function ViewLink({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-accent hover:underline"
    >
      View
    </a>
  );
}

function RefreshButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="font-medium text-accent hover:underline disabled:opacity-50"
    >
      {pending ? "Checking CAT…" : "Refresh"}
    </button>
  );
}

// The Orders cell: the case's latest order / order sheet from the CAT
// Srinagar site, linked to the real PDF there. `orders` must be sorted
// newest first (see sortOrdersNewestFirst in page.tsx).
export function CaseOrders({
  caseId,
  orders,
}: {
  caseId: string;
  orders: CaseOrderRow[];
}) {
  const router = useRouter();
  const [state, formAction] = useActionState(fetchCaseOrders, initialState);
  const [showEarlier, setShowEarlier] = useState(false);

  useEffect(() => {
    if (state.message) router.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.message]);

  const [latest, ...earlier] = orders;
  const lastChecked = orders.reduce<string | null>(
    (max, o) => (max === null || o.fetched_at > max ? o.fetched_at : max),
    null,
  );

  return (
    <div className="flex flex-col gap-1 text-xs">
      {latest ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <TypeBadge type={latest.order_type} />
          <span className="text-foreground">{formatDate(latest.order_date)}</span>
          <ViewLink href={latest.pdf_url} />
        </div>
      ) : (
        <span className="text-muted">No orders yet</span>
      )}

      <form action={formAction} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500">
        <input type="hidden" name="caseId" value={caseId} />
        <RefreshButton />
        {lastChecked && (
          <span>checked {new Date(lastChecked).toLocaleDateString("en-GB")}</span>
        )}
        {earlier.length > 0 && (
          <button
            type="button"
            onClick={() => setShowEarlier((v) => !v)}
            className="hover:underline"
            aria-expanded={showEarlier}
          >
            {showEarlier ? "Hide earlier" : `${earlier.length} earlier`}
          </button>
        )}
      </form>

      {state.error && (
        <span className="text-red-600" role="alert">
          {state.error}
        </span>
      )}

      {showEarlier && (
        <ul className="mt-1 flex flex-col gap-1 border-l border-border pl-2">
          {earlier.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center gap-1.5">
              <TypeBadge type={o.order_type} />
              <span>{formatDate(o.order_date)}</span>
              <ViewLink href={o.pdf_url} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
