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
