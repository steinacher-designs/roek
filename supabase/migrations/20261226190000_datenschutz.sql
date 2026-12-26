-- Einwilligungen: unveränderliche Liste der Entscheidungen je Konto. Wer RØK ohne Konto nutzt, taucht hier nicht auf, dort bleibt die Entscheidung auf dem Gerät.
create table adm.consents (user_id uuid not null references auth.users (id) on delete cascade, id uuid not null, at timestamptz not null, policy text not null, how text not null check (how in ('all','min','own','old')), cats jsonb not null, got timestamptz not null default now(), primary key (user_id, id));
create index on adm.consents (user_id, at); create index on adm.consents (at);
alter table adm.consents enable row level security;
revoke all on adm.consents from public, anon, authenticated;
-- Jede Kategorie einer Entscheidung mit dem vorherigen Stand desselben Kontos. Ein Widerruf ist der Wechsel von Ja zu Nein.
create view adm.choices with (security_invoker = true) as select c.user_id, c.id, c.at, c.policy, e.key as cat, (e.value->>'on')::boolean as yes, lag((e.value->>'on')::boolean) over w as was, row_number() over (partition by c.user_id, e.key order by c.at desc, c.got desc, c.id) = 1 as now_ from adm.consents c cross join lateral jsonb_each(c.cats) e window w as (partition by c.user_id, e.key order by c.at, c.got, c.id desc);
revoke all on adm.choices from public, anon, authenticated;

-- Abgleich der eigenen Entscheidungen. Neue kommen dazu, bestehende lassen sich weder ändern noch löschen.
create function public.consent_sync(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); l jsonb := coalesce(p->'log', '[]'); begin
  if u is null or not exists (select 1 from auth.users where id = u) then raise exception 'Bitte melde dich an.' using errcode = '42501'; end if;
  perform adm.brake('consent:' || u, 120, interval '1 hour');
  if jsonb_typeof(l) <> 'array' or jsonb_array_length(l) > 500 or pg_column_size(p) > 300000 then raise exception 'Ungültige Daten.'; end if;
  insert into adm.consents (user_id, id, at, policy, how, cats)
    select u, (e->>'id')::uuid, least(to_timestamp((e->>'at')::numeric / 1000), now()), adm.cut(e->>'policy', 20), case when e->>'how' in ('all','min','own','old') then e->>'how' else 'own' end, c.v
    from jsonb_array_elements(l) e cross join lateral (select jsonb_object_agg(k.key, jsonb_build_object('on', (k.value->>'on')::boolean, 'v', least(999, greatest(1, (k.value->>'v')::int)))) as v from jsonb_each(case when jsonb_typeof(e->'cats') = 'object' then e->'cats' else '{}' end) k where k.key in ('stats','reports','training','health','food','extra') and jsonb_typeof(k.value->'on') = 'boolean') c
    where c.v is not null and (select count(*) from adm.consents x where x.user_id = u) < 2000 on conflict do nothing;
  -- Ohne Einwilligung keine Angaben zur Nutzung am Konto
  if exists (select 1 from adm.choices c where c.user_id = u and c.cat = 'extra' and c.now_ and not c.yes) then update adm.accounts set v = null, seen_at = null, ext = null where user_id = u; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'at', round(extract(epoch from c.at) * 1000), 'policy', c.policy, 'how', c.how, 'cats', c.cats) order by c.at), '[]') from adm.consents c where c.user_id = u); end $$;
revoke all on function public.consent_sync(jsonb) from public, anon; grant execute on function public.consent_sync(jsonb) to authenticated;

-- Version, letzter Besuch und Erweiterungen am Konto entstehen nur noch, wenn die App sie mit Einwilligung mitschickt
do $$ declare s text := pg_get_functiondef('public.app_start(jsonb)'::regprocedure); n text; begin
  n := replace(s, 'if u is not null and exists (select 1 from auth.users where id = u) then', 'if u is not null and jsonb_typeof(p->''ext'') = ''array'' and exists (select 1 from auth.users where id = u) and not exists (select 1 from adm.choices c where c.user_id = u and c.cat = ''extra'' and c.now_ and not c.yes) then');
  if n = s then raise exception 'app_start wurde nicht gefunden'; end if; execute n; end $$;

create or replace function adm.src(k text, f timestamptz, t timestamptz) returns table (at timestamptz, v numeric, u uuid) language plpgsql stable set search_path = '' as $$ begin
  if k = 'signups' then return query select x.created_at, 1::numeric, x.id from auth.users x where x.created_at >= f and x.created_at < t;
  elsif k = 'consents' then return query select x.at, 1::numeric, null::uuid from adm.consents x where x.at >= f and x.at < t;
  elsif k = 'withdrawn' then return query select x.at, 1::numeric, null::uuid from adm.choices x where x.was and not x.yes and x.at >= f and x.at < t;
  elsif k = 'feedback' then return query select x.created_at, 1::numeric, x.id from adm.feedback x where x.created_at >= f and x.created_at < t;
  elsif k = 'errors' then return query select x.last_at, x.n::numeric, null::uuid from adm.errors x where x.last_at >= f and x.last_at < t;
  elsif k = 'active' then return query select x.at, 1::numeric, x.dev from adm.events x where x.at >= f and x.at < t;
  else return query select x.at, (x.p->>'min')::numeric, x.dev from adm.events x where x.at >= f and x.at < t and x.name = case k when 'opens' then 'app_open' when 'start' then 'training_start' when 'abort' then 'training_abort' else 'training_done' end; end if; end $$;

-- Nur Summen. Anteile erst ab fünf Konten, damit sich von keiner Zahl auf eine Person schließen lässt.
create function adm.privacy(p jsonb) returns jsonb language plpgsql stable set search_path = '' as $$
declare z text := coalesce((select name from pg_catalog.pg_timezone_names where name = p->>'tz'), 'Europe/Vienna'); t timestamptz := least(coalesce((p->>'to')::timestamptz, now()), now()); f timestamptz := coalesce((p->>'from')::timestamptz, (select least(min(c.at), now() - interval '7 days') from adm.consents c), now() - interval '7 days'); st text := adm.step(f, t); few constant int := 5; full_ int; begin
  select count(*) into full_ from (select 1 from adm.choices c where c.now_ group by c.user_id having count(*) = 6) q;
  return jsonb_build_object('from', f, 'to', t, 'step', st, 'min', few, 'accounts', (select count(*) from auth.users), 'decided', full_, 'total', (select count(*) from adm.consents), 'withdrawn', (select count(*) from adm.choices c where c.was and not c.yes),
    'inRange', adm.total('consents', f, t), 'withdrawnInRange', adm.total('withdrawn', f, t),
    'refused', case when full_ >= few then (select count(*) from (select 1 from adm.choices c where c.now_ group by c.user_id having count(*) = 6 and not bool_or(c.yes)) q) end,
    'cats', (select coalesce(jsonb_object_agg(q.cat, case when q.n >= few then jsonb_build_array(q.y, q.n) end), '{}') from (select c.cat, count(*) as n, count(*) filter (where c.yes) as y from adm.choices c where c.now_ group by c.cat) q),
    'policies', (select coalesce(jsonb_agg(jsonb_build_array(q.policy, q.n) order by q.policy desc), '[]') from (select x.policy, count(*) as n from (select distinct on (c.user_id) c.policy from adm.consents c order by c.user_id, c.at desc) x group by 1) q),
    'consents', adm.points('consents', f, t, st, z), 'withdrawals', adm.points('withdrawn', f, t, st, z)); end $$;
do $$ declare s text := pg_get_functiondef('public.admin_call(uuid,text,jsonb)'::regprocedure); n text; m text; begin
  n := replace(s, 'when ''me'' then 1 when ''overview'' then 1', 'when ''me'' then 1 when ''privacy'' then 2 when ''overview'' then 1'); m := replace(n, 'elsif p_action = ''overview'' then return adm.overview(p);', 'elsif p_action = ''overview'' then return adm.overview(p); elsif p_action = ''privacy'' then return adm.privacy(p);');
  if n = s or m = n then raise exception 'admin_call wurde nicht gefunden'; end if; execute m; end $$;
revoke all on all functions in schema adm from public, anon, authenticated;
