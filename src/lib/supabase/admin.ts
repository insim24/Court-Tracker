import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const CASE_FILES_BUCKET = "case-files";

// Service-role client for the private Case Files bucket and table, which the
// public anon key is deliberately locked out of (see
// supabase/migrations/0006_case_files.sql). The "server-only" import makes
// the build fail if this module is ever pulled into browser code, so the key
// can't leak into the client bundle.
//
// Returns null when SUPABASE_SERVICE_ROLE_KEY isn't configured, so the rest
// of the app keeps working and the Case Files column can say so.
export function createAdminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
