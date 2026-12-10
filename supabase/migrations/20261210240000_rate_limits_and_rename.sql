-- 1. Shared, DB-backed rate limits for anonymous callers (per salted IP hash).
-- 2. rename_link: stop carrying its own reserved list; trust links_code_not_reserved.
-- 3. Realtime: stop publishing DELETEs (they reach every subscriber, RLS or not).

-- ============================================================================
-- rate_limits: fixed windows keyed by an opaque bucket ("<scope>:<hmac(ip)>").
-- No raw IPs are ever stored; the app hashes them with a server-side salt.
-- ============================================================================
create table public.rate_limits (
  bucket       text        not null check (char_length(bucket) <= 200),
  window_start timestamptz not null,
  hits         integer     not null default 0,
  primary key (bucket, window_start)
);

alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

-- Records one hit and says whether it is still within the limit.
-- Called by the server with the secret key only.
create or replace function public.hit_rate_limit(
  p_bucket text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_window_start timestamptz :=
    to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits integer;
begin
  insert into public.rate_limits as r (bucket, window_start, hits)
  values (p_bucket, v_window_start, 1)
  on conflict (bucket, window_start) do update set hits = r.hits + 1
  returning r.hits into v_hits;

  -- Cheap housekeeping: roughly 1 call in 100 clears windows older than a day.
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '1 day';
  end if;

  return v_hits <= p_limit;
end;
$$;

revoke execute on function public.hit_rate_limit(text, integer, integer) from public, anon, authenticated;
grant  execute on function public.hit_rate_limit(text, integer, integer) to service_role;

-- ============================================================================
-- rename_link: same behaviour, but the reserved-word rule now comes from the
-- links_code_not_reserved constraint (one list, reserve_routes migration).
-- A check violation is reported as invalid_code instead of leaking 23514.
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

  -- Same shape rule as the custom-alias field (lib/schemas.ts customAlias).
  if p_code is null or p_code !~ '^[a-z0-9][a-z0-9-]{1,30}[a-z0-9]$' then
    raise exception 'invalid_code' using errcode = '22023';
  end if;

  begin
    update public.links l
    set code = p_code
    where l.id = p_id
    returning l.* into v_link;
  exception
    -- links_code_not_reserved (or any other check) → the name isn't allowed.
    when check_violation then
      raise exception 'invalid_code' using errcode = '22023';
    -- A taken code still raises unique_violation (23505) to the caller.
  end;

  return v_link;
end;
$$;

revoke execute on function public.rename_link(uuid, text) from public, anon, authenticated;
grant  execute on function public.rename_link(uuid, text) to authenticated;

-- ============================================================================
-- Realtime: DELETE events carry the old primary key and are delivered to every
-- subscriber of the table regardless of RLS. Publish inserts and updates only;
-- clients drop deleted rows optimistically and on refetch.
-- ============================================================================
alter publication supabase_realtime set (publish = 'insert, update');
