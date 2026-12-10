"use client";

import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { addCase, type AddCaseState } from "@/app/actions";

const initialState: AddCaseState = { error: null, success: false };

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn btn-primary w-full sm:w-auto">
      {pending ? "Adding…" : "Add case"}
    </button>
  );
}

export function CaseForm() {
  const [state, formAction] = useActionState(addCase, initialState);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.success) {
      formRef.current?.reset();
    }
  }, [state.success]);

  return (
    <form ref={formRef} action={formAction} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label htmlFor="title" className="label">
          Title <span className="text-error">*</span>
        </label>
        <input id="title" name="title" required className="input" placeholder="e.g. Mohd Saleem vs School Education Dept" />
      </div>

      <div>
        <label htmlFor="case_number" className="label">Case number</label>
        <input id="case_number" name="case_number" className="input font-mono" placeholder="O.A./130/2025" />
      </div>

      <div>
        <label htmlFor="bench" className="label">Bench</label>
        <select id="bench" name="bench" defaultValue="Srinagar" className="input">
          <option value="Srinagar">CAT Srinagar</option>
          <option value="Jammu">CAT Jammu</option>
          <option value="">Not a CAT case</option>
        </select>
      </div>

      <div>
        <label htmlFor="court" className="label">
          Court <span className="font-normal text-muted">(optional)</span>
        </label>
        <input id="court" name="court" className="input" placeholder="Defaults to the bench" />
      </div>

      <div>
        <label htmlFor="case_type" className="label">Case type</label>
        <input id="case_type" name="case_type" className="input" placeholder="Original Application" />
      </div>

      <div>
        <label htmlFor="status" className="label">Status</label>
        <select id="status" name="status" defaultValue="open" className="input">
          <option value="open">Open</option>
          <option value="pending">Pending</option>
          <option value="closed">Closed</option>
        </select>
      </div>

      <div>
        <label htmlFor="filed_date" className="label">Filed date</label>
        <input id="filed_date" name="filed_date" type="date" className="input" />
      </div>

      <div>
        <label htmlFor="next_hearing_date" className="label">Next hearing date</label>
        <input id="next_hearing_date" name="next_hearing_date" type="date" className="input" />
      </div>

      <div className="sm:col-span-2">
        <label htmlFor="notes" className="label">Notes</label>
        <textarea id="notes" name="notes" rows={2} className="input" />
      </div>

      {state.error && (
        <p className="text-error text-sm sm:col-span-2" role="alert">
          {state.error}
        </p>
      )}
      {state.success && (
        <p className="text-success text-sm sm:col-span-2" role="status">
          Case added.
        </p>
      )}

      <div className="sm:col-span-2">
        <SubmitButton />
      </div>
    </form>
  );
}
