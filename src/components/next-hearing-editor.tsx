"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  setNextHearingDate,
  type SetNextHearingState,
} from "@/app/actions";
import { useLiveCases } from "@/components/live-cases";
import { formatIsoDate } from "@/lib/date";

const initialState: SetNextHearingState = { error: null, success: false };

function formatDate(value: string | null) {
  if (!value) return "—";
  // Fixed locale so SSR and client hydration always agree.
  return formatIsoDate(value);
}

function SaveButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="btn btn-sm btn-primary"
    >
      {pending ? "Saving…" : "Save"}
    </button>
  );
}

// Shows a case's next hearing date with an inline editor, so the date can be
// set or corrected by hand on any case, including CGAT-imported ones.
export function NextHearingEditor({
  caseId,
  value,
  className = "",
}: {
  caseId: string;
  value: string | null;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const live = useLiveCases();
  const [state, formAction] = useActionState(
    async (prev: SetNextHearingState, formData: FormData) => {
      const raw = formData.get("next_hearing_date");
      const next = typeof raw === "string" && raw ? raw : null;
      // Update the calendar right away; roll back if the save fails.
      live?.setHearingDate(caseId, next);
      const result = await setNextHearingDate(prev, formData);
      if (result.success) setEditing(false);
      else live?.setHearingDate(caseId, value);
      return result;
    },
    initialState,
  );

  if (!editing) {
    return (
      <span className={`inline-flex items-center gap-2 ${className}`}>
        <span className={value ? "font-medium text-foreground tabular-nums" : "text-muted"}>
          {formatDate(value)}
        </span>
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="btn btn-sm btn-ghost min-h-7 px-2"
          aria-label="Edit next hearing date"
        >
          {value ? "Edit" : "Set"}
        </button>
      </span>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-1">
      <input type="hidden" name="caseId" value={caseId} />
      <input
        type="date"
        name="next_hearing_date"
        defaultValue={value ?? ""}
        aria-label="Next hearing date"
        autoFocus
        className="input py-1.5"
      />
      <div className="flex items-center gap-2">
        <SaveButton />
        <button
          type="button"
          onClick={() => setEditing(false)}
          className="btn btn-sm btn-ghost"
        >
          Cancel
        </button>
      </div>
      <span className="text-[11px] text-muted">
        Leave empty and save to clear.
      </span>
      {state.error && (
        <span className="text-error text-xs" role="alert">
          {state.error}
        </span>
      )}
    </form>
  );
}
