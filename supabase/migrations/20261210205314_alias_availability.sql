-- Which of these candidate codes are still free? Lets the create form suggest
-- alternatives when a custom alias is taken, without letting visitors read public.links.
-- (It only reveals whether a code exists, which GET /<code> already does.)
create or replace function public.available_codes(p_codes text[])
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(c.code order by c.ord), '{}')
  from unnest(p_codes[1:20]) with ordinality as c(code, ord)
  where not exists (select 1 from public.links l where l.code = c.code);
$$;

revoke execute on function public.available_codes(text[]) from public, anon, authenticated;
grant  execute on function public.available_codes(text[]) to anon, authenticated, service_role;
