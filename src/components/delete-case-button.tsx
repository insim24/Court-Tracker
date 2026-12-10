"use client";

import { useState, useTransition } from "react";
import { deleteCase } from "@/app/actions";

// Two-step delete, so one stray tap can't remove a case (and its files).
export function DeleteCaseButton({ caseId }: { caseId: string }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="btn btn-sm btn-danger"
      >
        Delete
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(() => deleteCase(caseId))}
        className="btn btn-sm btn-danger-solid"
      >
        {pending ? "Deleting…" : "Delete case"}
      </button>
      <button
        type="button"
        onClick={() => setConfirming(false)}
        className="btn btn-sm btn-ghost"
      >
        Keep
      </button>
    </span>
  );
}
