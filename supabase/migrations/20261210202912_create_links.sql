-- URL shortener schema (links + clicks) for Supabase with anonymous sign-ins.
-- Every visitor gets an auth.users row (role "authenticated"); links belong to auth.uid().
-- Short-link visitors never read tables directly: they go through resolve_link / record_click.

-- ============================================================================
-- links
-- ============================================================================
create table public.links (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid()
                  references auth.users (id) on delete cascade,
  -- Case-sensitive (base62 needs it). collate "C" = byte comparison, so 'abc' and 'ABC'
  -- are different codes and lookups never depend on the database locale.
  code            text collate "C" not null,
  url             text not null,
  is_active       boolean not null default true,
  expires_at      timestamptz,
  click_count     bigint not null default 0,
  last_clicked_at timestamptz,
  created_at      timestamptz not null default now(),

  constraint links_code_unique unique (code),
  -- Generated codes are 7 chars of [A-Za-z0-9]; custom aliases (stretch) may also use - and _.
  constraint links_code_format check (code ~ '^[A-Za-z0-9_-]{3,32}$'),
  -- Codes that would collide with app routes or look official. Checked case-insensitively.
  constraint links_code_not_reserved check (lower(code) not in (
    'api', 'app', 'auth', 'login', 'logout', 'signin', 'signup', 'dashboard', 'links',
    'settings', 'admin', 'static', 'public', 'assets', 'robots', 'sitemap', 'favicon',
    'health', 'new', 'edit', 'stats', 'help', 'about', 'terms', 'privacy'
  )),
  -- Only http(s) destinations (blocks javascript:, data:, file: ...). 2048 = practical URL limit.
  constraint links_url_format check (url ~* '^https?://[^\s/$.?#][^\s]*$'),
  constraint links_url_length check (char_length(url) <= 2048)
);

-- Dashboard: "my links, newest first". (The unique constraint already indexes code.)
create index links_user_id_created_at_idx on public.links (user_id, created_at desc);

-- ============================================================================
-- clicks (raw events; no IP addresses stored)
-- ============================================================================
create table public.clicks (
  id          bigint generated always as identity primary key,
  link_id     uuid not null references public.links (id) on delete cascade,
  clicked_at  timestamptz not null default now(),
  referrer    text,   -- hostname only (e.g. 'news.ycombinator.com'), null if direct
  country     text    -- ISO 3166-1 alpha-2 from a geo header, null if unknown (always null locally)
);

-- Covers the FK (cascade deletes) and every stats query (filter by link, range by time).
create index clicks_link_id_clicked_at_idx on public.clicks (link_id, clicked_at desc);

-- ============================================================================
-- Privileges + RLS
-- ============================================================================
alter table public.links  enable row level security;
alter table public.clicks enable row level security;

-- Visitors without a session (role anon) get nothing on the tables.
revoke all on public.links, public.clicks from anon;

-- Signed-in (incl. anonymous) users: read all their columns, but may only write the
-- user-editable ones. click_count / last_clicked_at / created_at / id are server-owned.
revoke insert, update on public.links from authenticated;
grant insert (user_id, code, url, is_active, expires_at) on public.links to authenticated;
grant update (url, is_active, expires_at)                on public.links to authenticated;

-- Clicks are written only by record_click(); users can only read them.
revoke insert, update, delete, truncate on public.clicks from authenticated;

create policy "links: owner can select" on public.links
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "links: owner can insert" on public.links
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "links: owner can update" on public.links
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "links: owner can delete" on public.links
  for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy "clicks: link owner can select" on public.clicks
  for select to authenticated
  using (exists (
    select 1 from public.links l
    where l.id = clicks.link_id and l.user_id = (select auth.uid())
  ));

-- ============================================================================
-- Public functions (security definer: bypass RLS, expose only what they return)
-- ============================================================================

-- Destination URL for an active, unexpired link; null otherwise (route handler -> 404).
create or replace function public.resolve_link(p_code text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select l.url
  from public.links l
  where l.code = p_code
    and l.is_active
    and (l.expires_at is null or l.expires_at > now());
$$;

-- Log one click and bump the counter in a single statement (atomic).
-- Takes the code, not the id, so link ids are never exposed to visitors.
-- Does nothing if the link is missing, inactive or expired.
create or replace function public.record_click(
  p_code     text,
  p_referrer text default null,
  p_country  text default null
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
  )
  insert into public.clicks (link_id, referrer, country)
  select
    b.id,
    nullif(left(lower(btrim(p_referrer)), 255), ''),
    case when upper(btrim(p_country)) ~ '^[A-Z]{2}$' then upper(btrim(p_country)) end
  from bumped b;
$$;

-- Postgres grants EXECUTE to PUBLIC by default and Supabase also grants it to anon /
-- authenticated through default privileges, so revoke from all three, then grant back.
revoke execute on function public.resolve_link(text)              from public, anon, authenticated;
revoke execute on function public.record_click(text, text, text)  from public, anon, authenticated;
grant  execute on function public.resolve_link(text)              to anon, authenticated;
-- Server only: the redirect route calls it from after() with the secret key, so nobody
-- can inflate counts via POST /rest/v1/rpc/record_click.
grant  execute on function public.record_click(text, text, text)  to service_role;

-- ============================================================================
-- Dashboard stats (security invoker: RLS on clicks applies, so you only see your own)
-- ============================================================================
-- Returns {"total": n, "daily": [{"day","clicks"}...], "referrers": [...], "countries": [...]}
-- Days are UTC. Daily series is zero-filled for charting.
create or replace function public.link_stats(p_link_id uuid, p_days int default 30)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with c as (
    select clicked_at, referrer, country
    from public.clicks
    where link_id = p_link_id
      and clicked_at >= (now() at time zone 'utc')::date - (p_days - 1)
  )
  select jsonb_build_object(
    'total', (select count(*) from c),
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'clicks', coalesce(x.n, 0)) order by d.day), '[]'::jsonb)
      from (
        select (now() at time zone 'utc')::date - i as day
        from generate_series(0, p_days - 1) as g(i)
      ) d
      left join (
        select (clicked_at at time zone 'utc')::date as day, count(*) as n
        from c group by 1
      ) x on x.day = d.day
    ),
    'referrers', (
      select coalesce(jsonb_agg(jsonb_build_object('referrer', r.referrer, 'clicks', r.n) order by r.n desc), '[]'::jsonb)
      from (
        select coalesce(referrer, '(direct)') as referrer, count(*) as n
        from c group by 1 order by 2 desc limit 10
      ) r
    ),
    'countries', (
      select coalesce(jsonb_agg(jsonb_build_object('country', k.country, 'clicks', k.n) order by k.n desc), '[]'::jsonb)
      from (
        select coalesce(country, '??') as country, count(*) as n
        from c group by 1 order by 2 desc limit 10
      ) k
    )
  );
$$;

revoke execute on function public.link_stats(uuid, int) from public, anon, authenticated;
grant  execute on function public.link_stats(uuid, int) to authenticated;
