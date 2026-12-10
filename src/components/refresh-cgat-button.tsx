"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { refreshCaseFromCgat, type RefreshCaseState } from "@/app/actions";

const initialState: RefreshCaseState = { error: null, message: null };

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="btn btn-sm btn-soft"
    >
      {pending ? "Syncing…" : "Sync from CGAT"}
    </button>
  );
}

export function RefreshCgatButton({ caseId }: { caseId: string }) {
  const [state, formAction] = useActionState(refreshCaseFromCgat, initialState);

  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="caseId" value={caseId} />
      <SubmitButton />
      {state.error && (
        <span className="text-error max-w-56 text-right text-xs" role="alert">
          {state.error}
        </span>
      )}
      {state.message && (
        <span className="text-success max-w-56 text-right text-xs">{state.message}</span>
      )}
    </form>
  );
}
