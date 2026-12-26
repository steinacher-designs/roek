-- RØK FUEL: eigene Tabellen im Abgleich, Freischaltung, gemeinsames Kochen im DUO.
-- Die Inhalte liegen nur in public.records und sind durch dieselben Regeln geschützt wie Trainings.
alter table public.records drop constraint records_tbl_check;
alter table public.records add constraint records_tbl_check check (tbl in ('settings','exercises','templates','warmups','percents','sessions','activities','tracks','plan','recurring','weekGoals','breaks','benchmarks','awards','body','locations','scans','foods','foodlog','fooddays','recipes','pantry','shopping','mealplans'));
insert into adm.flags (key, on_, mode) values ('fuel', true, 'all') on conflict do nothing;

create table soc.dishes (id uuid primary key default gen_random_uuid(), duo uuid not null references soc.duos (id) on delete cascade, by_user uuid not null references auth.users (id) on delete cascade, recipe text not null, name text not null, day date, portions jsonb not null default '{}', at timestamptz not null default now());
create table soc.groceries (id uuid primary key default gen_random_uuid(), duo uuid not null references soc.duos (id) on delete cascade, by_user uuid not null references auth.users (id) on delete cascade, name text not null, key text, g numeric, per text not null default 'g' check (per in ('g','ml')), aisle text not null default 'S' check (aisle in ('O','M','F','G','T','D','S')), done boolean not null default false, at timestamptz not null default now());
create index on soc.dishes (duo); create index on soc.groceries (duo); create index on soc.dishes (by_user); create index on soc.groceries (by_user);
alter table soc.dishes enable row level security; alter table soc.groceries enable row level security; revoke all on soc.dishes, soc.groceries from public, anon, authenticated;
-- Beim Trennen verschwindet das Gemeinsame
create function soc.cook_end() returns trigger language plpgsql security definer set search_path = '' as $$ begin if new.ended_at is not null and old.ended_at is null then delete from soc.dishes where duo = new.id; delete from soc.groceries where duo = new.id; end if; return new; end $$;
create trigger soc_cook_end after update on soc.duos for each row execute function soc.cook_end();
create function soc.cook_state(u uuid, d uuid) returns jsonb language sql stable set search_path = '' as $$ select jsonb_build_object(
  'dishes', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'day', x.day, 'recipe', x.recipe, 'name', x.name, 'by', case when x.by_user = u then 'me' else 'you' end, 'mine', x.portions -> u::text, 'theirs', (select p.value from jsonb_each(x.portions) p where p.key <> u::text limit 1)) order by x.day nulls last, x.at desc), '[]') from soc.dishes x where x.duo = d),
  'items', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'key', i.key, 'g', i.g, 'per', i.per, 'aisle', i.aisle, 'done', i.done, 'by', case when i.by_user = u then 'me' else 'you' end) order by i.name), '[]') from soc.groceries i where i.duo = d)) $$;
/* Gerichte, Portionen und Einkaufsliste. Übertragen wird nur, was die Person hier selbst teilt, nie Ziele oder Tagebuch. */
create function public.social_cook(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := soc.me(); d soc.duos := soc.my_duo(u); a text := coalesce(p->>'a', 'get'); x jsonb; n numeric; k text; nm text; g0 numeric; begin
  if d.id is null then raise exception 'Du bist gerade mit niemandem verbunden.'; end if;
  if a = 'dish' then
    if (select count(*) from soc.dishes where duo = d.id) >= 40 then raise exception 'Bitte entfernt zuerst ein paar ältere Gerichte.'; end if;
    if p->>'recipe' !~ '^[a-z0-9-]{2,60}$' or soc.txt(p->>'name', 80) = '' then raise exception 'Das Gericht ist ungültig.'; end if;
    n := soc.num(p->>'portion'); insert into soc.dishes (duo, by_user, recipe, name, day, portions) values (d.id, u, p->>'recipe', soc.txt(p->>'name', 80), case when p->>'day' ~ '^\d{4}-\d\d-\d\d$' then (p->>'day')::date end, case when n between 0.25 and 6 then jsonb_build_object(u::text, n) else '{}' end);
  elsif a = 'portion' then n := soc.num(p->>'portion'); if n is null or n not between 0.25 and 6 then raise exception 'Die Portion ist ungültig.'; end if; update soc.dishes set portions = portions || jsonb_build_object(u::text, n) where id = (p->>'id')::uuid and duo = d.id;
  elsif a = 'dishdel' then delete from soc.dishes where id = (p->>'id')::uuid and duo = d.id;
  elsif a = 'item' then
    if jsonb_typeof(p->'items') is distinct from 'array' or jsonb_array_length(p->'items') > 120 then raise exception 'Zu viele Einträge auf einmal.'; end if;
    for x in select * from jsonb_array_elements(p->'items') loop nm := soc.txt(x->>'name', 80); if nm = '' then continue; end if; k := nullif(soc.txt(x->>'key', 40), ''); g0 := least(greatest(soc.num(x->>'g'), 0), 100000);
      update soc.groceries set g = case when g is null or g0 is null then coalesce(g, g0) else g + g0 end where duo = d.id and not done and per = coalesce(nullif(x->>'per', ''), 'g') and (key = k or (k is null and key is null and lower(name) = lower(nm)));
      if not found then if (select count(*) from soc.groceries where duo = d.id) >= 250 then raise exception 'Die gemeinsame Liste ist voll. Bitte entfernt zuerst Erledigtes.'; end if;
        insert into soc.groceries (duo, by_user, name, key, g, per, aisle) values (d.id, u, nm, k, g0, case when x->>'per' = 'ml' then 'ml' else 'g' end, case when x->>'aisle' in ('O','M','F','G','T','D','S') then x->>'aisle' else 'S' end); end if; end loop;
  elsif a = 'tick' then update soc.groceries set done = coalesce((p->>'done')::boolean, true) where id = (p->>'id')::uuid and duo = d.id;
  elsif a = 'itemdel' then delete from soc.groceries where id = (p->>'id')::uuid and duo = d.id;
  elsif a = 'clear' then delete from soc.groceries where duo = d.id and done;
  elsif a <> 'get' then raise exception 'Unbekannte Aktion.'; end if;
  return soc.cook_state(u, d.id); end $$;
revoke all on function public.social_cook(jsonb) from public, anon; grant execute on function public.social_cook(jsonb) to authenticated;
revoke all on all functions in schema soc from public, anon, authenticated;
