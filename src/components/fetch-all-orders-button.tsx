"use client";

import { useActionState, useEffect } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import {
  fetchAllCaseOrders,
  type FetchAllOrdersState,
} from "@/app/actions";

const initialState: FetchAllOrdersState = { error: null, message: null };

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="btn btn-secondary"
    >
      <svg viewBox="0 0 16 16" className={`h-4 w-4 ${pending ? "animate-spin" : ""}`} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
        <path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2.5v3h-3" />
      </svg>
      {pending ? "Checking CAT for orders…" : "Refresh all orders"}
    </button>
  );
}

export function FetchAllOrdersButton() {
  const router = useRouter();
  const [state, formAction] = useActionState(fetchAllCaseOrders, initialState);

  useEffect(() => {
    if (state.message) {
      router.refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.message]);

  return (
    <form action={formAction} className="flex flex-col items-start gap-1 sm:items-end">
      <SubmitButton />
      {state.error && (
        <span className="text-error text-xs" role="alert">
          {state.error}
        </span>
      )}
      {state.message && (
        <span className="text-success text-xs">{state.message}</span>
      )}
    </form>
  );
}
