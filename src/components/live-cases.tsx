"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useMemo, useState } from "react";
import type { Case } from "@/lib/types";

export type CalendarCase = Pick<
  Case,
  "id" | "title" | "case_number" | "court" | "status" | "next_hearing_date" | "bench"
>;

type LiveCasesValue = {
  cases: CalendarCase[];
  selectedDate: string | null;
  selectDate: (iso: string | null) => void;
  // Optimistically moves a case to a new hearing date, so the calendar
  // updates the moment a date is saved instead of after the server reply.
  setHearingDate: (caseId: string, date: string | null) => void;
};

const LiveCasesContext = createContext<LiveCasesValue | null>(null);

export function LiveCasesProvider({
  cases,
  selectedDate: urlSelectedDate,
  children,
}: {
  cases: CalendarCase[];
  selectedDate: string | null;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [overrides, setOverrides] = useState<Record<string, string | null>>({});
  const [prevCases, setPrevCases] = useState(cases);
  const [selectedDate, setSelectedDate] = useState(urlSelectedDate);
  const [prevUrlDate, setPrevUrlDate] = useState(urlSelectedDate);

  // Fresh server data (after any save/refresh) is the source of truth again.
  if (cases !== prevCases) {
    setPrevCases(cases);
    setOverrides({});
  }
  // Follow URL changes made elsewhere, e.g. the "Clear filter" link.
  if (urlSelectedDate !== prevUrlDate) {
    setPrevUrlDate(urlSelectedDate);
    setSelectedDate(urlSelectedDate);
  }

  const value = useMemo<LiveCasesValue>(() => {
    const merged = cases.map((c) =>
      c.id in overrides ? { ...c, next_hearing_date: overrides[c.id] } : c,
    );
    return {
      cases: merged,
      selectedDate,
      selectDate(iso) {
        setSelectedDate(iso);
        router.replace(iso ? `/?date=${iso}` : "/", { scroll: false });
      },
      setHearingDate(caseId, date) {
        setOverrides((prev) => ({ ...prev, [caseId]: date }));
      },
    };
  }, [cases, overrides, selectedDate, router]);

  return (
    <LiveCasesContext.Provider value={value}>
      {children}
    </LiveCasesContext.Provider>
  );
}

export function useLiveCases(): LiveCasesValue | null {
  return useContext(LiveCasesContext);
}
