"use client";

import { useActionState, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import {
  addWatchedAdvocate,
  removeWatchedAdvocate,
  setWatchedAdvocateBenches,
  type WatchedAdvocateState,
} from "@/app/actions";
import { BENCHES, isBench, type Bench } from "@/lib/benches";

const initialState: WatchedAdvocateState = { error: null };

function AddButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn btn-primary">
      {pending ? "Adding…" : "Add"}
    </button>
  );
}

function BenchToggle({
  bench,
  on,
  disabled,
  onToggle,
}: {
  bench: Bench;
  on: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      onClick={onToggle}
      className={[
        "badge cursor-pointer transition-colors",
        on ? (bench === "Jammu" ? "badge-jammu" : "badge-srinagar") : "badge-neutral opacity-70",
      ].join(" ")}
    >
      {on ? "✓ " : ""}
      {bench}
    </button>
  );
}

function AdvocateRow({
  advocate,
}: {
  advocate: { id: string; name: string; benches?: string[] | null };
}) {
  // Advocates saved before benches existed watch Srinagar only.
  const [benches, setBenches] = useState<Bench[]>(
    (advocate.benches ?? ["Srinagar"]).filter(isBench),
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function toggle(b: Bench) {
    const next = benches.includes(b) ? benches.filter((x) => x !== b) : [...benches, b];
    if (next.length === 0) {
      setError("Keep at least one bench, or remove the advocate.");
      return;
    }
    const prev = benches;
    setBenches(next);
    setError(null);
    startTransition(async () => {
      const res = await setWatchedAdvocateBenches(advocate.id, next);
      if (res.error) {
        setBenches(prev);
        setError(res.error);
      }
    });
  }

  return (
    <li className="flex flex-col gap-1.5 rounded-xl bg-surface-hover/60 px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-foreground">{advocate.name}</span>
        <form action={removeWatchedAdvocate.bind(null, advocate.id)}>
          <button
            type="submit"
            className="btn btn-sm btn-danger min-h-7 px-2"
            aria-label={`Stop watching ${advocate.name}`}
          >
            Remove
          </button>
        </form>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {BENCHES.map((b) => (
          <BenchToggle
            key={b}
            bench={b}
            on={benches.includes(b)}
            disabled={pending}
            onToggle={() => toggle(b)}
          />
        ))}
      </div>
      {error && <span className="text-error text-xs">{error}</span>}
    </li>
  );
}

export function WatchedAdvocates({
  advocates,
}: {
  advocates: { id: string; name: string; benches?: string[] | null }[];
}) {
  const [state, formAction] = useActionState(addWatchedAdvocate, initialState);

  return (
    <section className="card card-pad flex flex-col gap-3">
      <div>
        <h2 className="section-title">Watched advocates</h2>
        <p className="mt-0.5 text-xs text-muted">
          Flagged on the cause list even for cases you don&apos;t track. Tap a
          bench to switch it on or off.
        </p>
      </div>

      {advocates.length === 0 ? (
        <p className="text-xs text-muted">None yet.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {advocates.map((a) => (
            <AdvocateRow key={a.id} advocate={a} />
          ))}
        </ul>
      )}

      <form action={formAction} className="flex flex-col gap-2 border-t border-border pt-3">
        <label htmlFor="advocate-name" className="label mb-0">
          Add an advocate
        </label>
        <div className="flex gap-2">
          <input
            id="advocate-name"
            name="name"
            placeholder="Advocate name"
            required
            className="input flex-1"
          />
          <AddButton />
        </div>
        <fieldset className="flex flex-wrap items-center gap-3 text-sm">
          <legend className="sr-only">Benches to watch</legend>
          {BENCHES.map((b) => (
            <label key={b} className="inline-flex items-center gap-1.5 text-foreground">
              <input
                type="checkbox"
                name="benches"
                value={b}
                defaultChecked
                className="h-4 w-4 accent-[var(--primary)]"
              />
              {b}
            </label>
          ))}
        </fieldset>
      </form>
      {state.error && (
        <span className="text-error text-xs" role="alert">
          {state.error}
        </span>
      )}
    </section>
  );
}
