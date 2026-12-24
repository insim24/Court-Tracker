"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, CASE_FILES_BUCKET } from "@/lib/supabase/admin";
import {
  refreshCase,
  parseCgatCaseNo,
  CASE_TYPES,
  type CaseTypeId,
} from "@/lib/adapters/cgat-cases";
import { fetchAllOrders } from "@/lib/adapters/cgat-orders";
import { syncLatestCauselists } from "@/lib/causelist-sync";
import { sendPush, type StoredSubscription } from "@/lib/push";
import {
  benchesFor,
  caseBench,
  isBench,
  parseBenchFilter,
  type Bench,
} from "@/lib/benches";

export type AddCaseState = {
  error: string | null;
  success: boolean;
};

function asNullable(value: FormDataEntryValue | null): string | null {
  const trimmed = typeof value === "string" ? value.trim() : "";
  return trimmed.length > 0 ? trimmed : null;
}

export async function addCase(
  _prevState: AddCaseState,
  formData: FormData,
): Promise<AddCaseState> {
  const title = asNullable(formData.get("title"));
  if (!title) {
    return { error: "Title is required.", success: false };
  }

  const benchValue = asNullable(formData.get("bench"));
  const bench = isBench(benchValue) ? benchValue : null;

  const supabase = await createClient();
  const { error } = await supabase.from("cases").insert({
    title,
    ...(bench ? { bench } : {}),
    case_number: asNullable(formData.get("case_number")),
    court: asNullable(formData.get("court")) ?? (bench ? `CAT ${bench}` : null),
    case_type: asNullable(formData.get("case_type")),
    status: asNullable(formData.get("status")) ?? "open",
    filed_date: asNullable(formData.get("filed_date")),
    next_hearing_date: asNullable(formData.get("next_hearing_date")),
    notes: asNullable(formData.get("notes")),
  });

  if (error) {
    return { error: error.message, success: false };
  }

  revalidatePath("/");
  return { error: null, success: true };
}

export async function deleteCase(id: string): Promise<void> {
  // The case's file rows cascade away with it, but the PDFs in storage
  // don't, so remove those first.
  const admin = createAdminClient();
  if (admin) {
    const { data: files } = await admin
      .from("case_files")
      .select("storage_path")
      .eq("case_id", id);
    const paths = (files ?? []).map((f) => f.storage_path as string);
    if (paths.length > 0) {
      await admin.storage.from(CASE_FILES_BUCKET).remove(paths);
    }
  }

  const supabase = await createClient();
  await supabase.from("cases").delete().eq("id", id);
  revalidatePath("/");
}

export type SetNextHearingState = {
  error: string | null;
  success: boolean;
};

// Manual override for any case, CGAT-linked or not. An empty date clears it.
export async function setNextHearingDate(
  _prevState: SetNextHearingState,
  formData: FormData,
): Promise<SetNextHearingState> {
  const caseId = formData.get("caseId");
  if (typeof caseId !== "string" || !caseId) {
    return { error: "Missing case id.", success: false };
  }
  const date = asNullable(formData.get("next_hearing_date"));
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { error: "Invalid date.", success: false };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("cases")
    .update({ next_hearing_date: date })
    .eq("id", caseId);

  if (error) {
    return { error: error.message, success: false };
  }

  revalidatePath("/");
  revalidatePath("/cause-list");
  return { error: null, success: true };
}

export type RefreshCaseState = {
  error: string | null;
  message: string | null;
};

export async function refreshCaseFromCgat(
  _prevState: RefreshCaseState,
  formData: FormData,
): Promise<RefreshCaseState> {
  const caseId = formData.get("caseId");
  if (typeof caseId !== "string" || !caseId) {
    return { error: "Missing case id.", message: null };
  }

  const supabase = await createClient();
  const { data: existing, error: fetchError } = await supabase
    .from("cases")
    .select("*")
    .eq("id", caseId)
    .single();

  if (fetchError || !existing) {
    return { error: "Case not found.", message: null };
  }

  // Linked on import; otherwise fall back to reading the case number, so
  // manually added CAT cases (e.g. "O.A./130/2025") can refresh too.
  const parsedNumber = existing.case_number
    ? parseCgatCaseNo(existing.case_number)
    : null;
  const caseTypeId = (existing.cgat_case_type_id ??
    parsedNumber?.caseTypeId) as CaseTypeId | undefined;
  const caseNo = existing.cgat_case_no ?? parsedNumber?.caseNo;
  const caseYear = existing.cgat_case_year ?? parsedNumber?.caseYear;
  const bench = caseBench(existing.bench);
  if (!caseTypeId || !caseNo || !caseYear) {
    return {
      error: "This case's number isn't in a CAT format (e.g. O.A./130/2025).",
      message: null,
    };
  }

  try {
    const result = await refreshCase({ bench, caseTypeId, caseNo, caseYear });

    // CGAT often has no next date for a pending matter (not yet listed).
    // Don't let that wipe a date the user set by hand; only clear it once
    // the case is actually disposed.
    const status = result.status.toLowerCase();
    const keepExistingDate =
      !result.nextHearingDate && !status.includes("dispos");

    const { error: updateError } = await supabase
      .from("cases")
      .update({
        status,
        ...(keepExistingDate
          ? {}
          : { next_hearing_date: result.nextHearingDate }),
        cgat_case_type_id: caseTypeId,
        cgat_case_no: caseNo,
        cgat_case_year: caseYear,
        cgat_last_synced_at: new Date().toISOString(),
      })
      .eq("id", caseId);

    if (updateError) {
      return { error: updateError.message, message: null };
    }

    revalidatePath("/");
    return {
      error: null,
      message: result.nextHearingDate
        ? `Updated: ${result.status}, next hearing ${result.nextHearingDate}`
        : `Updated: ${result.status}`,
    };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Refresh failed.",
      message: null,
    };
  }
}

export type ImportableCgatCase = {
  bench: Bench;
  // null when the matter only has a diary number and was never formally
  // assigned a case number (e.g. rejected before registration).
  caseno: string | null;
  diaryno: string;
  applicant: string;
  respondent: string;
  status?: string;
};

export type ImportCasesState = {
  error: string | null;
  imported: number;
  skipped: number;
};

export async function importCgatCases(
  rows: ImportableCgatCase[],
): Promise<ImportCasesState> {
  if (rows.length === 0) {
    return { error: null, imported: 0, skipped: 0 };
  }

  // Cases without a case number yet are identified by diary number instead,
  // so every row gets a stable, unique case_number for dedup and display.
  const withCaseNumber = rows.map((r) => ({
    ...r,
    caseNumber: r.caseno ?? `Diary ${r.diaryno}`,
  }));

  const supabase = await createClient();

  const { data: existingRows } = await supabase
    .from("cases")
    .select("*")
    .in(
      "case_number",
      withCaseNumber.map((r) => r.caseNumber),
    );
  // The same case number can exist at both benches, so "already tracked"
  // means same number AND same bench.
  const existingKeys = new Set(
    (existingRows ?? []).map(
      (r) => `${caseBench(r.bench)}|${r.case_number}`,
    ),
  );

  const toInsert = withCaseNumber
    .filter((r) => !existingKeys.has(`${r.bench}|${r.caseNumber}`))
    .map((r) => {
      const parsed = r.caseno ? parseCgatCaseNo(r.caseno) : null;
      return {
        title: `${r.applicant} vs ${r.respondent}`,
        case_number: r.caseNumber,
        bench: r.bench,
        court: `CAT ${r.bench}`,
        case_type: parsed ? CASE_TYPES[parsed.caseTypeId] : null,
        status: (r.status ?? "open").toLowerCase(),
        cgat_case_type_id: parsed?.caseTypeId ?? null,
        cgat_case_no: parsed?.caseNo ?? null,
        cgat_case_year: parsed?.caseYear ?? null,
      };
    });

  const skipped = rows.length - toInsert.length;
  if (toInsert.length === 0) {
    return { error: null, imported: 0, skipped };
  }

  const { error } = await supabase.from("cases").insert(toInsert);
  if (error) {
    return { error: error.message, imported: 0, skipped };
  }

  revalidatePath("/");
  return { error: null, imported: toInsert.length, skipped };
}

export type FetchCauselistState = {
  error: string | null;
  message: string | null;
};

export async function fetchLatestCauselist(
  _prevState: FetchCauselistState,
  formData: FormData,
): Promise<FetchCauselistState> {
  const filter = parseBenchFilter(
    typeof formData.get("bench") === "string" ? (formData.get("bench") as string) : null,
  );
  const supabase = await createClient();
  const results = await syncLatestCauselists(benchesFor(filter), supabase);

  const ok = results.filter((r) => r.error === null);
  const failed = results.filter((r) => r.error !== null);
  if (ok.length > 0) revalidatePath("/cause-list");

  return {
    error:
      failed.length > 0
        ? failed.map((r) => `${r.bench}: ${r.error}`).join(" ")
        : null,
    message:
      ok.length > 0
        ? ok
            .map((r) =>
              r.error === null
                ? `${r.bench}: ${r.count} entries for ${r.causelistDate}.`
                : "",
            )
            .join(" ")
        : null,
  };
}

export type WatchedAdvocateState = {
  error: string | null;
};

export async function addWatchedAdvocate(
  _prevState: WatchedAdvocateState,
  formData: FormData,
): Promise<WatchedAdvocateState> {
  const name = asNullable(formData.get("name"));
  if (!name) {
    return { error: "Name is required." };
  }

  const benches = formData.getAll("benches").filter(isBench);
  if (benches.length === 0) {
    return { error: "Pick at least one bench." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("watched_advocates")
    .insert({ name, benches });
  if (error) {
    return { error: error.message };
  }

  revalidatePath("/cause-list");
  return { error: null };
}

export async function setWatchedAdvocateBenches(
  id: string,
  benches: string[],
): Promise<{ error: string | null }> {
  const valid = [...new Set(benches.filter(isBench))];
  if (valid.length === 0) return { error: "Pick at least one bench." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("watched_advocates")
    .update({ benches: valid })
    .eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/cause-list");
  return { error: null };
}

export async function setCaseBench(
  caseId: string,
  bench: string,
): Promise<{ error: string | null }> {
  if (!isBench(bench)) return { error: "Unknown bench." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("cases")
    .update({ bench, court: `CAT ${bench}` })
    .eq("id", caseId);
  if (error) return { error: error.message };
  revalidatePath("/");
  revalidatePath("/cause-list");
  return { error: null };
}

export async function removeWatchedAdvocate(id: string): Promise<void> {
  const supabase = await createClient();
  await supabase.from("watched_advocates").delete().eq("id", id);
  revalidatePath("/cause-list");
}

export type PushSubscriptionInput = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

export async function subscribeToPush(
  subscription: PushSubscriptionInput,
): Promise<{ error: string | null }> {
  const { endpoint, keys } = subscription;
  if (!endpoint?.startsWith("https://") || !keys?.p256dh || !keys?.auth) {
    return { error: "The browser returned an incomplete push subscription." };
  }
  // The table has no UPDATE policy for the public key, so re-saving a device
  // that's already stored fails under RLS. The service-role client can.
  const supabase = createAdminClient();
  if (!supabase) {
    return { error: "The server is missing its Supabase service key." };
  }
  const { error } = await supabase
    .from("push_subscriptions")
    .upsert(
      { endpoint, p256dh: keys.p256dh, auth: keys.auth },
      { onConflict: "endpoint" },
    );
  return { error: error?.message ?? null };
}

export async function unsubscribeFromPush(
  endpoint: string,
): Promise<{ error: string | null }> {
  const supabase = await createClient();
  const { error } = await supabase
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", endpoint);
  return { error: error?.message ?? null };
}

// Pushes a test message to one device only: the one whose endpoint is given.
// Reads the keys back from the database, so success also proves the
// subscription was saved.
export async function sendTestPush(
  endpoint: string,
  testId: string,
): Promise<{ error: string | null; expired?: boolean; status?: number }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("push_subscriptions")
    .select("endpoint, p256dh, auth")
    .eq("endpoint", endpoint)
    .maybeSingle<StoredSubscription>();
  if (error) return { error: error.message };
  if (!data) return { error: "This device isn't saved in the database." };

  const host = (await headers()).get("host");
  const origin = `${host?.startsWith("localhost") ? "http" : "https"}://${host}`;
  const result = await sendPush(data, {
    title: "Test notification",
    body: "Hearing alerts are working on this device. Tap to open the Cause List.",
    url: "/cause-list",
    testId: String(testId).slice(0, 64),
  }, origin);
  if (result.ok) return { error: null, status: result.status };
  if (result.expired) await unsubscribeFromPush(endpoint);
  return { error: result.error, expired: result.expired };
}

// Deletes a case's order rows that the fetch stamped `stamp` didn't
// re-confirm. Only called for cases whose fetch succeeded AND returned at
// least one order, so a CAT outage or empty response never wipes good data.
async function purgeStaleOrders(
  supabase: Awaited<ReturnType<typeof createClient>>,
  caseIds: string[],
  stamp: string,
): Promise<{ error: string | null }> {
  if (caseIds.length === 0) return { error: null };
  const { error } = await supabase
    .from("case_orders")
    .delete()
    .in("case_id", caseIds)
    .lt("fetched_at", stamp);
  return { error: error?.message ?? null };
}

export type FetchOrdersState = {
  error: string | null;
  message: string | null;
};

export async function fetchCaseOrders(
  _prevState: FetchOrdersState,
  formData: FormData,
): Promise<FetchOrdersState> {
  const caseId = formData.get("caseId");
  if (typeof caseId !== "string" || !caseId) {
    return { error: "Missing case id.", message: null };
  }

  const supabase = await createClient();
  const { data: existing, error: fetchError } = await supabase
    .from("cases")
    .select("*")
    .eq("id", caseId)
    .single();

  if (fetchError || !existing) {
    return { error: "Case not found.", message: null };
  }

  const parsed = existing.case_number
    ? parseCgatCaseNo(existing.case_number)
    : null;
  if (!parsed) {
    return {
      error:
        "Case number isn't in a recognized CAT Srinagar format (e.g. T.A./1234/2021).",
      message: null,
    };
  }

  try {
    const orders = await fetchAllOrders({
      ...parsed,
      bench: caseBench(existing.bench),
    });

    if (orders.length === 0) {
      return { error: null, message: "No orders published for this case yet." };
    }

    const stamp = new Date().toISOString();
    const { error: upsertError } = await supabase.from("case_orders").upsert(
      orders.map((o) => ({
        case_id: caseId,
        order_type: o.orderType,
        order_date: o.orderDate,
        diary_no: o.diaryNo,
        applicant: o.applicant,
        respondent: o.respondent,
        pdf_url: o.pdfUrl,
        fetched_at: stamp,
      })),
      { onConflict: "case_id,pdf_url" },
    );

    if (upsertError) {
      return { error: upsertError.message, message: null };
    }

    // Anything this fetch didn't re-confirm is no longer on the CAT site
    // (or its link changed): drop it so the column never shows stale rows.
    const { error: purgeError } = await purgeStaleOrders(supabase, [caseId], stamp);
    if (purgeError) {
      return { error: purgeError, message: null };
    }

    revalidatePath("/");
    return { error: null, message: `Found ${orders.length} order(s).` };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Order fetch failed.",
      message: null,
    };
  }
}

export type FetchAllOrdersState = {
  error: string | null;
  message: string | null;
};

// Bounded concurrency so fetching orders for every tracked case doesn't
// fire dozens of simultaneous requests at the source site at once.
const ORDER_FETCH_CONCURRENCY = 4;

export async function fetchAllCaseOrders(
  _prevState: FetchAllOrdersState,
): Promise<FetchAllOrdersState> {
  const supabase = await createClient();
  const { data: cases, error: fetchError } = await supabase
    .from("cases")
    .select("*");

  if (fetchError) {
    return { error: fetchError.message, message: null };
  }
  if (!cases || cases.length === 0) {
    return { error: null, message: "No cases to fetch orders for." };
  }

  const targets = cases
    .map((c) => ({
      id: c.id as string,
      bench: caseBench(c.bench),
      parsed: c.case_number ? parseCgatCaseNo(c.case_number) : null,
    }))
    .filter(
      (c): c is {
        id: string;
        bench: Bench;
        parsed: NonNullable<typeof c.parsed>;
      } =>
        c.parsed !== null,
    );
  const skipped = cases.length - targets.length;

  let totalOrders = 0;
  let failedCases = 0;
  const stamp = new Date().toISOString();
  const refreshedCaseIds: string[] = [];
  const rows: {
    case_id: string;
    order_type: "daily" | "final";
    order_date: string | null;
    diary_no: string | null;
    applicant: string | null;
    respondent: string | null;
    pdf_url: string;
    fetched_at: string;
  }[] = [];

  for (let i = 0; i < targets.length; i += ORDER_FETCH_CONCURRENCY) {
    const batch = targets.slice(i, i + ORDER_FETCH_CONCURRENCY);
    const results = await Promise.allSettled(
      batch.map(async ({ id, bench, parsed }) => ({
        id,
        orders: await fetchAllOrders({ ...parsed, bench }),
      })),
    );

    for (const result of results) {
      if (result.status === "rejected") {
        failedCases++;
        continue;
      }
      totalOrders += result.value.orders.length;
      if (result.value.orders.length > 0) {
        refreshedCaseIds.push(result.value.id);
      }
      for (const o of result.value.orders) {
        rows.push({
          case_id: result.value.id,
          order_type: o.orderType,
          order_date: o.orderDate,
          diary_no: o.diaryNo,
          applicant: o.applicant,
          respondent: o.respondent,
          pdf_url: o.pdfUrl,
          fetched_at: stamp,
        });
      }
    }
  }

  if (rows.length > 0) {
    const { error: upsertError } = await supabase
      .from("case_orders")
      .upsert(rows, { onConflict: "case_id,pdf_url" });
    if (upsertError) {
      return { error: upsertError.message, message: null };
    }
    const { error: purgeError } = await purgeStaleOrders(
      supabase,
      refreshedCaseIds,
      stamp,
    );
    if (purgeError) {
      return { error: purgeError, message: null };
    }
  }

  revalidatePath("/");

  const parts = [
    `Checked ${targets.length} case(s), found ${totalOrders} order(s).`,
  ];
  if (skipped > 0) {
    parts.push(`${skipped} skipped (no recognizable case number).`);
  }
  if (failedCases > 0) {
    parts.push(`${failedCases} failed to fetch.`);
  }
  return { error: null, message: parts.join(" ") };
}
