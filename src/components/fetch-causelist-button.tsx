"use client";

import { useActionState, useEffect } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import {
  fetchLatestCauselist,
  type FetchCauselistState,
} from "@/app/actions";
import type { BenchFilter } from "@/lib/benches";

const initialState: FetchCauselistState = { error: null, message: null };

function SubmitButton({ label, lastFetched }: { label: string; lastFetched: string | null }) {
  const { pending } = useFormStatus();
  return (
    <>
      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="btn btn-primary min-h-11 w-full px-5 text-[15px] shadow-md sm:w-auto"
      >
        <svg viewBox="0 0 16 16" className={`h-4.5 w-4.5 ${pending ? "animate-spin" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
          <path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2.5v3h-3" />
        </svg>
        {pending ? "Fetching from CAT…" : label}
      </button>
      <span className="text-xs text-muted sm:text-right" aria-live="polite">
        {pending
          ? "Downloading and reading the cause list PDF. This can take 10–20 seconds."
          : lastFetched
            ? `Last fetched ${lastFetched}`
            : "Not fetched yet"}
      </span>
    </>
  );
}

// Fetches the currently published cause list for the bench(es) selected on
// the page ("Srinagar", "Jammu" or "Both").
export function FetchCauselistButton({
  bench,
  lastFetched = null,
}: {
  bench: BenchFilter;
  lastFetched?: string | null;
}) {
  const router = useRouter();
  const [state, formAction] = useActionState(
    fetchLatestCauselist,
    initialState,
  );

  // Belt-and-suspenders: revalidatePath() in the action already tells Next.js
  // the data is stale, but explicitly refreshing here guarantees every
  // server-rendered piece on this page (including the Today's Cases widget,
  // which reads a separate query for "today" that may differ from whatever
  // date is currently selected) re-fetches immediately after a successful
  // pull, with no manual reload needed.
  useEffect(() => {
    if (state.message) {
      router.refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.message]);

  return (
    <form action={formAction} className="flex w-full flex-col items-stretch gap-1.5 sm:w-auto sm:items-end">
      <input type="hidden" name="bench" value={bench} />
      <SubmitButton
        label={bench === "Both" ? "Fetch latest cause lists" : `Fetch latest ${bench} list`}
        lastFetched={lastFetched}
      />
      {state.error && (
        <span className="text-error max-w-80 text-xs sm:text-right" role="alert">
          {state.error}
        </span>
      )}
      {state.message && (
        <span className="text-success max-w-80 text-xs sm:text-right">{state.message}</span>
      )}
    </form>
  );
}
