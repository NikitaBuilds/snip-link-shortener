-- Live, real numbers for the landing page + device on clicks + rename + abuse reports.
-- Everything public is aggregate only: no codes, URLs or user ids leave through these.

-- ============================================================================
-- clicks.device (parsed from the user agent in the redirect route; raw UA is never stored)
-- ============================================================================
alter table public.clicks
  add column device text,
  add constraint clicks_device_check check (device in ('mobile', 'tablet', 'desktop'));

-- Site-wide time ranges (clicks in the last hour / 7 days) without a link filter.
create index clicks_clicked_at_idx on public.clicks (clicked_at desc);
-- "Links created today" without a user filter.
create index links_created_at_idx on public.links (created_at desc);

-- ============================================================================
-- site_stats (one row of running totals; realtime pushes every change)
-- ============================================================================
create table public.site_stats (
  id           smallint primary key default 1 check (id = 1),
  total_links  bigint not null default 0,
  total_clicks bigint not null default 0,
  updated_at   timestamptz not null default now()
);

insert into public.site_stats (id, total_links, total_clicks)
select 1, (select count(*) from public.links), (select count(*) from public.clicks);

alter table public.site_stats enable row level security;

-- Read-only for everyone; only the security definer functions below write it.
revoke all on public.site_stats from anon, authenticated;
grant select on public.site_stats to anon, authenticated;

create policy "site_stats: anyone can select" on public.site_stats
  for select to anon, authenticated
  using (true);

-- "Links ever shortened": inserts count up, deletes never count down.
-- Statement-level with a transition table, so a bulk insert is one update.
create or replace function public.bump_total_links()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.site_stats
  set total_links = total_links + (select count(*) from new_links),
      updated_at = now()
  where id = 1;
  return null;
end;
$$;

revoke execute on function public.bump_total_links() from public, anon, authenticated;

create trigger links_bump_total_links
  after insert on public.links
  referencing new table as new_links
  for each statement
  execute function public.bump_total_links();

-- ============================================================================
-- record_click: + device, + site_stats.total_clicks (only when a click was recorded)
-- ============================================================================
drop function public.record_click(text, text, text);

create or replace function public.record_click(
  p_code     text,
  p_referrer text default null,
  p_country  text default null,
  p_device   text default null
)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  with bumped as (
    update public.links l
    set click_count = l.click_count + 1,
        last_clicked_at = now()
    where l.code = p_code
      and l.is_active
      and (l.expires_at is null or l.expires_at > now())
    returning l.id
  ),
  inserted as (
    insert into public.clicks (link_id, referrer, country, device)
    select
      b.id,
      nullif(left(lower(btrim(p_referrer)), 255), ''),
      case when upper(btrim(p_country)) ~ '^[A-Z]{2}$' then upper(btrim(p_country)) end,
      case when lower(btrim(p_device)) in ('mobile', 'tablet', 'desktop') then lower(btrim(p_device)) end
    from bumped b
    returning 1
  )
  update public.site_stats s
  set total_clicks = s.total_clicks + (select count(*) from inserted),
      updated_at = now()
  where s.id = 1
    and exists (select 1 from inserted);
$$;

revoke execute on function public.record_click(text, text, text, text) from public, anon, authenticated;
-- Server only (redirect route, secret key): nobody can inflate counts via the REST API.
grant  execute on function public.record_click(text, text, text, text) to service_role;

-- ============================================================================
-- public_stats: live aggregates for the landing page (all integers, all UTC)
-- ============================================================================
create or replace function public.public_stats()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'links_today', (
      select count(*)::int from public.links
      where created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'
    ),
    'clicks_last_hour', (
      select count(*)::int from public.clicks
      where clicked_at >= now() - interval '1 hour'
    ),
    'countries_7d', (
      select count(distinct country)::int from public.clicks
      where clicked_at >= now() - interval '7 days'
    ),
    'top_link_clicks_week', (
      select coalesce(max(n), 0)::int from (
        select count(*) as n from public.clicks
        where clicked_at >= now() - interval '7 days'
        group by link_id
      ) per_link
    )
  );
$$;

revoke execute on function public.public_stats() from public, anon, authenticated;
grant  execute on function public.public_stats() to anon, authenticated, service_role;

-- ============================================================================
-- rename_link: change the code of your own link, only while it has no clicks
-- (once it's been shared and clicked, renaming would break the shared link).
-- Security definer because authenticated has no UPDATE grant on links.code.
-- ============================================================================
create or replace function public.rename_link(p_id uuid, p_code text)
returns public.links
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_link public.links;
begin
  -- Lock the row so a concurrent click can't slip in between the check and the rename.
  select * into v_link
  from public.links l
  where l.id = p_id and l.user_id = (select auth.uid())
  for update;

  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  if v_link.click_count <> 0 then
    raise exception 'has_clicks' using errcode = 'P0001';
  end if;

  -- Same rule as the custom-alias field (lib/schemas.ts customAlias) and the
  -- reserved list in links_code_not_reserved (create_links migration).
  if p_code is null
     or p_code !~ '^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$'
     or p_code in (
       'api', 'app', 'auth', 'login', 'logout', 'signin', 'signup', 'dashboard', 'links',
       'settings', 'admin', 'static', 'public', 'assets', 'robots', 'sitemap', 'favicon',
       'health', 'new', 'edit', 'stats', 'help', 'about', 'terms', 'privacy'
     ) then
    raise exception 'invalid_code' using errcode = '22023';
  end if;

  -- A taken code raises unique_violation (23505) from links_code_unique.
  update public.links l
  set code = p_code
  where l.id = p_id
  returning l.* into v_link;

  return v_link;
end;
$$;

revoke execute on function public.rename_link(uuid, text) from public, anon, authenticated;
grant  execute on function public.rename_link(uuid, text) to authenticated;

-- ============================================================================
-- reports (abuse reports; written only by the server with the service-role key)
-- ============================================================================
create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  code        text not null,
  reason      text not null check (reason in ('phishing', 'malware', 'spam', 'other')),
  details     text check (char_length(details) <= 1000),
  reporter_id uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);

create index reports_code_idx on public.reports (code);

-- RLS on, no policies: anon / authenticated can do nothing; service_role bypasses RLS.
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;

-- ============================================================================
-- Realtime: links (RLS limits each subscriber to their own rows) + site_stats
-- ============================================================================
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'links'
  ) then
    alter publication supabase_realtime add table public.links;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'site_stats'
  ) then
    alter publication supabase_realtime add table public.site_stats;
  end if;
end;
$$;
