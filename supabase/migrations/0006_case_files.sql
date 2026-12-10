-- Case Files: the user's own PDFs attached to a case.
--
-- PRIVACY MODEL
-- These are sensitive legal documents and the app has no login, so the
-- public "anon" key (which ships inside the website's JavaScript and can be
-- read by anyone who opens the site) must NOT be able to list, read, upload
-- or delete anything here. So, unlike the other tables in this app:
--
--   * the storage bucket is PRIVATE (no public URLs at all), and
--   * neither the bucket nor the case_files table has ANY policy for the
--     anon/authenticated roles. With Row Level Security on and no policies,
--     those roles are denied everything.
--
-- Only the app's server code touches these, using the service_role key
-- (SUPABASE_SERVICE_ROLE_KEY, server-side only, never NEXT_PUBLIC_). The
-- server hands the browser short-lived signed URLs to view a file, and
-- one-time signed upload tokens to upload one.
--
-- Safe to run more than once.

-- 1. Private storage bucket. 25 MB per file, PDFs only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('case-files', 'case-files', false, 26214400, array['application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 2. Table linking each stored file to its case. Files are stored at
--    "<case_id>/<random uuid>.pdf"; file_name is the display name, so a
--    rename only touches this row, never the stored object.
create table if not exists public.case_files (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases (id) on delete cascade,
  storage_path text not null unique,
  file_name text not null,
  size_bytes bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists case_files_case_id_idx on public.case_files (case_id);

drop trigger if exists case_files_set_updated_at on public.case_files;
create trigger case_files_set_updated_at
  before update on public.case_files
  for each row
  execute function public.set_updated_at();

-- 3. Lock the table down: RLS on, and deliberately NO policies.
alter table public.case_files enable row level security;
revoke all on public.case_files from anon, authenticated;

-- Note: deleting a case removes its case_files rows (on delete cascade), but
-- not the PDFs in storage; the app's deleteCase action removes those first.
