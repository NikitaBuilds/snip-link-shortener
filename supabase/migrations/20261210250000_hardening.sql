-- Hardening from the checkpoint review:
-- 1. link_stats: clamp p_days (an unbounded value made one call run for seconds).
-- 2. links: a BEFORE trigger enforces the rules createLink checks, so direct
--    PostgREST writes with a visitor's own JWT can't skip them.
-- 3. Drop table privileges PostgREST never needs (TRUNCATE ignores RLS).

-- ============================================================================
-- 1. link_stats with p_days clamped to 1..365
-- ============================================================================
create or replace function public.link_stats(p_link_id uuid, p_days int default 30)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with p as (
    select least(greatest(coalesce(p_days, 30), 1), 365) as days
  ),
  c as (
    select clicked_at, referrer, country
    from public.clicks, p
    where link_id = p_link_id
      and clicked_at >= (now() at time zone 'utc')::date - (p.days - 1)
  )
  select jsonb_build_object(
    'total', (select count(*) from c),
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'clicks', coalesce(x.n, 0)) order by d.day), '[]'::jsonb)
      from (
        select (now() at time zone 'utc')::date - i as day
        from p, generate_series(0, p.days - 1) as g(i)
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

-- ============================================================================
-- 2. Server-side backstop for link writes made by visitors (role authenticated).
--    The service role and migrations are not limited.
-- ============================================================================
create or replace function public.enforce_link_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_host text;
  v_recent int;
begin
  -- Security definer, so current_user is the owner: tell callers apart by their JWT role.
  if coalesce(current_setting('request.jwt.claims', true)::jsonb ->> 'role', '') <> 'authenticated' then
    return new;
  end if;

  -- Destination must be a real domain: no IP literals, no localhost, no dotless hosts.
  if tg_op = 'INSERT' or new.url is distinct from old.url then
    v_host := lower(substring(new.url from '^https?://(?:[^/?#@]*@)?(\[[^]]*\]|[^/?#:]+)'));
    if v_host is null
       or v_host like '[%'
       or v_host ~ '^[0-9.]+$'
       or v_host = 'localhost' or v_host like '%.localhost'
       or position('.' in v_host) = 0 then
      raise exception 'invalid_url' using errcode = '22023';
    end if;
  end if;

  -- Same limit as createLink: 20 new links per user per rolling hour.
  if tg_op = 'INSERT' then
    select count(*) into v_recent
    from public.links l
    where l.user_id = new.user_id
      and l.created_at > now() - interval '1 hour';
    if v_recent >= 20 then
      raise exception 'rate_limited' using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

revoke execute on function public.enforce_link_rules() from public, anon, authenticated;

drop trigger if exists links_enforce_rules on public.links;
create trigger links_enforce_rules
  before insert or update of url on public.links
  for each row execute function public.enforce_link_rules();

-- ============================================================================
-- 3. Least privilege: PostgREST never needs these, and TRUNCATE bypasses RLS.
-- ============================================================================
revoke truncate, trigger, references on public.links, public.clicks from anon, authenticated;
