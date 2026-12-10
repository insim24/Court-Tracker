"use client";

import { useState } from "react";
import { AdvocateSearchTab } from "@/components/cgat/advocate-search-tab";
import { PartySearchTab } from "@/components/cgat/party-search-tab";
import { CaseNoTab } from "@/components/cgat/case-no-tab";
import { BenchButtonTabs } from "@/components/bench-tabs";
import { PageHeader } from "@/components/ui";
import type { BenchFilter } from "@/lib/benches";

const TABS = [
  { id: "case-no", label: "Case no." },
  { id: "party-name", label: "Party name" },
  { id: "advocate-name", label: "Advocate" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default function CgatImportPage() {
  const [tab, setTab] = useState<TabId>("case-no");
  const [bench, setBench] = useState<BenchFilter>("Both");

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 animate-fade-in sm:px-6 lg:py-10">
      <PageHeader
        title="Import from CGAT"
        subtitle="Search the CAT Srinagar and Jammu benches and add matters to your cases in one tap."
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <BenchButtonTabs value={bench} onChange={setBench} />
        <div role="tablist" aria-label="Search by" className="flex gap-1 overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={[
                "rounded-full px-4 py-1.5 text-sm font-medium whitespace-nowrap transition-colors",
                tab === t.id
                  ? "bg-accent-bg text-accent-strong ring-1 ring-accent-border ring-inset"
                  : "text-muted hover:bg-surface-hover hover:text-foreground",
              ].join(" ")}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Keyed by bench so switching bench clears stale results. */}
      <div key={bench}>
        {tab === "case-no" && <CaseNoTab bench={bench} />}
        {tab === "party-name" && <PartySearchTab bench={bench} />}
        {tab === "advocate-name" && <AdvocateSearchTab bench={bench} />}
      </div>
    </main>
  );
}
