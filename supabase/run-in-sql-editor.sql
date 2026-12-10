-- ===========================================================================
-- Court Tracker: run this whole file ONCE in Supabase → SQL Editor.
-- It is safe to run again (every statement checks before changing anything).
--
-- Part 1 = Case Files (private PDF storage)      [migration 0006]
-- Part 2 = CAT Jammu bench support               [migration 0007]
--
-- Nothing here changes or deletes your existing cases, orders or cause list
-- history; existing data is simply labelled "Srinagar".
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- PART 1: Case Files
-- ---------------------------------------------------------------------------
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
  uploaded_at timestamptz not null default now(),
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

-- 4. Storage policies: deliberately none for this bucket either.
--    Supabase Storage denies every request that no policy allows, so with
--    no policies the public anon key can't list, download, upload or delete
--    anything in 'case-files'. The app doesn't need any: its server code
--    uses the service_role key (which bypasses policies) and gives the
--    browser one-time signed upload tokens and 5-minute signed view links.
--    Adding an "anon can read/insert" policy here would expose every file
--    to anyone who opens the website, so please don't.

-- Note: deleting a case removes its case_files rows (on delete cascade), but
-- not the PDFs in storage; the app's deleteCase action removes those first.

-- ---------------------------------------------------------------------------
-- PART 2: CAT Jammu bench
-- ---------------------------------------------------------------------------
-- CAT Jammu support: the bench (Srinagar or Jammu) becomes data instead of
-- being hardcoded. Existing data stays Srinagar, so nothing changes for it.
-- Safe to run more than once.

-- 1. Each case belongs to one bench. CAT case numbers are only unique within
--    a bench (O.A./130/2025 exists at both), so this is what stops a
--    Srinagar case being matched against Jammu's cause list and vice versa.
alter table public.cases
  add column if not exists bench text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'cases_bench_check'
  ) then
    alter table public.cases
      add constraint cases_bench_check check (bench in ('Srinagar', 'Jammu'));
  end if;
end $$;

-- Backfill from what's already known about each case.
update public.cases set bench = 'Jammu'
  where bench is null and court ilike '%jammu%';
update public.cases set bench = 'Srinagar'
  where bench is null
    and (court ilike '%srinagar%' or cgat_case_type_id is not null);

-- 2. Cause list entries already have a bench column (every existing row is
--    'Srinagar'). A case number can now appear once per bench per day, so
--    the uniqueness rule gains the bench.
do $$
declare
  c record;
begin
  for c in
    select con.conname
    from pg_constraint con
    where con.conrelid = 'public.causelist_entries'::regclass
      and con.contype = 'u'
      and (
        select array_agg(att.attname::text order by att.attname)
        from unnest(con.conkey) k
        join pg_attribute att
          on att.attrelid = con.conrelid and att.attnum = k
      ) = array['case_no', 'causelist_date']
  loop
    execute format('alter table public.causelist_entries drop constraint %I', c.conname);
  end loop;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'causelist_entries_date_bench_case_key'
  ) then
    alter table public.causelist_entries
      add constraint causelist_entries_date_bench_case_key
      unique (causelist_date, bench, case_no);
  end if;
end $$;

create index if not exists causelist_entries_date_bench_idx
  on public.causelist_entries (causelist_date, bench);

-- 3. Which bench(es) each watched advocate is flagged on. Existing advocates
--    keep watching Srinagar only, exactly as before; new ones choose.
alter table public.watched_advocates
  add column if not exists benches text[] not null default array['Srinagar'];

-- Editing an advocate's benches needs an update policy (the table so far
-- only had select/insert/delete).
drop policy if exists "Anyone can update watched advocates" on public.watched_advocates;
create policy "Anyone can update watched advocates"
  on public.watched_advocates for update
  using (true)
  with check (true);

-- ---------------------------------------------------------------------------
-- Check: these should all come back true.
-- ---------------------------------------------------------------------------
select
  exists (select 1 from storage.buckets where id = 'case-files' and public = false) as private_bucket_ok,
  to_regclass('public.case_files') is not null as case_files_table_ok,
  exists (select 1 from information_schema.columns
          where table_name = 'cases' and column_name = 'bench') as cases_bench_ok,
  exists (select 1 from information_schema.columns
          where table_name = 'watched_advocates' and column_name = 'benches') as advocate_benches_ok;
