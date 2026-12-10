"use client";

import { useState, useTransition } from "react";
import { setCaseBench } from "@/app/actions";
import { BENCHES, caseBench } from "@/lib/benches";

// The case's bench label, doubling as a picker: tap it to move the case to
// the other bench. The bench decides which cause list, display board and
// alerts the case is matched against.
export function CaseBenchSelect({
  caseId,
  bench,
}: {
  caseId: string;
  bench: string | null;
}) {
  const current = caseBench(bench);
  const [value, setValue] = useState(current);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      <label
        className={[
          "badge relative cursor-pointer pr-5",
          value === "Jammu" ? "badge-jammu" : "badge-srinagar",
          pending ? "opacity-60" : "",
        ].join(" ")}
      >
        <span className="sr-only">Bench</span>
        {value}
        <svg viewBox="0 0 12 12" className="pointer-events-none absolute right-1.5 h-2.5 w-2.5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
          <path d="m3 4.5 3 3 3-3" />
        </svg>
        <select
          value={value}
          disabled={pending}
          onChange={(e) => {
            const next = caseBench(e.target.value);
            const prev = value;
            setValue(next);
            startTransition(async () => {
              const res = await setCaseBench(caseId, next);
              if (res.error) {
                setValue(prev);
                setError(res.error);
              } else {
                setError(null);
              }
            });
          }}
          className="absolute inset-0 cursor-pointer opacity-0"
          aria-label="Bench"
        >
          {BENCHES.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
      </label>
      {error && <span className="text-error text-[11px]">{error}</span>}
    </span>
  );
}
