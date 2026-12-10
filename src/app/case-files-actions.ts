"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createAdminClient, CASE_FILES_BUCKET } from "@/lib/supabase/admin";
import { MAX_CASE_FILE_BYTES } from "@/lib/case-files";

// Case Files live in a private bucket the public anon key can't touch (see
// supabase/migrations/0006_case_files.sql). Every operation goes through
// these server actions, which use the server-only service-role key.

// Long enough to open the PDF, short enough that a leaked link soon dies.
const VIEW_URL_SECONDS = 5 * 60;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const NOT_CONFIGURED =
  "Case files aren't set up yet: SUPABASE_SERVICE_ROLE_KEY is missing on the server.";

function cleanFileName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw
    .replace(/[\\/\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
  if (!name) return null;
  return /\.pdf$/i.test(name) ? name : `${name}.pdf`;
}

export type CreateUploadResult =
  | { error: string }
  | { error: null; path: string; token: string };

// Step 1 of an upload: hand the browser a one-time signed upload token, so
// the PDF goes straight to Supabase Storage. (Going through this server
// instead would cap uploads at Vercel's 4.5 MB request limit.)
export async function createCaseFileUpload(
  caseId: string,
  size: number,
): Promise<CreateUploadResult> {
  const admin = createAdminClient();
  if (!admin) return { error: NOT_CONFIGURED };
  if (!UUID_RE.test(caseId)) return { error: "Invalid case." };
  if (!Number.isFinite(size) || size <= 0) return { error: "Empty file." };
  if (size > MAX_CASE_FILE_BYTES) {
    return { error: "File is larger than 25 MB." };
  }

  const { data: c } = await admin
    .from("cases")
    .select("id")
    .eq("id", caseId)
    .maybeSingle();
  if (!c) return { error: "Case not found." };

  const path = `${caseId}/${randomUUID()}.pdf`;
  const { data, error } = await admin.storage
    .from(CASE_FILES_BUCKET)
    .createSignedUploadUrl(path);
  if (error || !data) {
    return { error: error?.message ?? "Couldn't start the upload." };
  }
  return { error: null, path: data.path, token: data.token };
}

// Step 2: after the browser has uploaded, check the object really landed
// where we said it would and record it against the case.
export async function finalizeCaseFileUpload(
  caseId: string,
  path: string,
  fileName: string,
): Promise<{ error: string | null }> {
  const admin = createAdminClient();
  if (!admin) return { error: NOT_CONFIGURED };
  if (!UUID_RE.test(caseId)) return { error: "Invalid case." };
  const name = cleanFileName(fileName);
  if (!name) return { error: "File name is required." };

  const expected = new RegExp(
    `^${caseId}/[0-9a-f-]{36}\\.pdf$`,
    "i",
  );
  if (!expected.test(path)) return { error: "Invalid upload path." };

  const { data: info, error: infoError } = await admin.storage
    .from(CASE_FILES_BUCKET)
    .info(path);
  if (infoError || !info) {
    return { error: "Upload didn't arrive. Please try again." };
  }

  const { error } = await admin.from("case_files").insert({
    case_id: caseId,
    storage_path: path,
    file_name: name,
    size_bytes: info.size ?? null,
  });
  if (error) {
    await admin.storage.from(CASE_FILES_BUCKET).remove([path]);
    return { error: error.message };
  }

  revalidatePath("/");
  return { error: null };
}

export async function getCaseFileViewUrl(
  fileId: string,
): Promise<{ error: string | null; url: string | null }> {
  const admin = createAdminClient();
  if (!admin) return { error: NOT_CONFIGURED, url: null };
  if (!UUID_RE.test(fileId)) return { error: "Invalid file.", url: null };

  const { data: file } = await admin
    .from("case_files")
    .select("storage_path")
    .eq("id", fileId)
    .maybeSingle();
  if (!file) return { error: "File not found.", url: null };

  const { data, error } = await admin.storage
    .from(CASE_FILES_BUCKET)
    .createSignedUrl(file.storage_path, VIEW_URL_SECONDS);
  if (error || !data) {
    return { error: error?.message ?? "Couldn't open the file.", url: null };
  }
  return { error: null, url: data.signedUrl };
}

export async function renameCaseFile(
  fileId: string,
  newName: string,
): Promise<{ error: string | null }> {
  const admin = createAdminClient();
  if (!admin) return { error: NOT_CONFIGURED };
  if (!UUID_RE.test(fileId)) return { error: "Invalid file." };
  const name = cleanFileName(newName);
  if (!name) return { error: "File name is required." };

  const { error } = await admin
    .from("case_files")
    .update({ file_name: name })
    .eq("id", fileId);
  if (error) return { error: error.message };

  revalidatePath("/");
  return { error: null };
}

export async function deleteCaseFile(
  fileId: string,
): Promise<{ error: string | null }> {
  const admin = createAdminClient();
  if (!admin) return { error: NOT_CONFIGURED };
  if (!UUID_RE.test(fileId)) return { error: "Invalid file." };

  const { data: file } = await admin
    .from("case_files")
    .select("storage_path")
    .eq("id", fileId)
    .maybeSingle();
  if (!file) return { error: null }; // already gone

  const { error: storageError } = await admin.storage
    .from(CASE_FILES_BUCKET)
    .remove([file.storage_path]);
  if (storageError) return { error: storageError.message };

  const { error } = await admin.from("case_files").delete().eq("id", fileId);
  if (error) return { error: error.message };

  revalidatePath("/");
  return { error: null };
}
