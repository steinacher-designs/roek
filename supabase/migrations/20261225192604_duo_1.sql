-- RØK DUO, BATTLE und FOR YOU.
-- Alle Tabellen liegen im Schema „soc“. Browser haben darauf keinen Zugriff, jede Aktion läuft über geprüfte Funktionen.
create schema if not exists soc;
revoke all on schema soc from public, anon, authenticated;

create table soc.people (
  user_id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '', avatar jsonb,
  share jsonb not null default '{}', -- sessions, volume, records, weights: nur was ausdrücklich eingeschaltet ist
  tz text not null default 'Europe/Vienna', seen_at timestamptz not null default now()
);
create table soc.blocks (user_id uuid references auth.users (id) on delete cascade, other uuid references auth.users (id) on delete cascade, name text not null default '', at timestamptz not null default now(), primary key (user_id, other));
create table soc.tries (user_id uuid references auth.users (id) on delete cascade, at timestamptz not null default now());
create table soc.battles (
  id uuid primary key default gen_random_uuid(),
  a uuid not null references auth.users (id) on delete cascade, b uuid references auth.users (id) on delete cascade,
  name text not null, days int not null check (days between 1 and 365), start_on date not null, start_at timestamptz, end_at timestamptz,
  cats text[] not null, stake text not null default '', status text not null default 'open' check (status in ('open','asked','active','done','off')),
  goal_a jsonb, goal_b jsonb, base_a jsonb, base_b jsonb, score_a jsonb, score_b jsonb, winner uuid, rematch uuid,
  created_at timestamptz not null default now(), done_at timestamptz, seen_a boolean not null default false, seen_b boolean not null default false
);
create table soc.invites (
  code text primary key, kind text not null check (kind in ('duo','battle')), by_user uuid not null references auth.users (id) on delete cascade,
  battle uuid references soc.battles (id) on delete cascade, claimed uuid references auth.users (id) on delete cascade, share jsonb,
  created_at timestamptz not null default now(), expires_at timestamptz not null default now() + interval '7 days'
);
create table soc.duos (
  id uuid primary key default gen_random_uuid(), a uuid not null references auth.users (id) on delete cascade, b uuid not null references auth.users (id) on delete cascade,
  since timestamptz not null default now(), ended_at timestamptz, check (a <> b)
);
create table soc.goals (
  id uuid primary key default gen_random_uuid(), duo uuid not null references soc.duos (id) on delete cascade, by_user uuid references auth.users (id) on delete set null,
  kind text not null check (kind in ('sessions','volume','records','joint')), target numeric not null check (target > 0), title text not null default '',
  from_at timestamptz not null, to_at timestamptz, created_at timestamptz not null default now(), done_at timestamptz
);
create table soc.lives (
  id uuid primary key default gen_random_uuid(), duo uuid not null references soc.duos (id) on delete cascade, host uuid not null references auth.users (id) on delete cascade, guest uuid not null references auth.users (id) on delete cascade,
  name text not null, alternate boolean not null default false, plan jsonb not null default '[]', status text not null default 'invited' check (status in ('invited','active','ended')), created_at timestamptz not null default now(), ended_at timestamptz
);
create table soc.live_parts (live uuid references soc.lives (id) on delete cascade, user_id uuid references auth.users (id) on delete cascade, data jsonb not null default '{}', session_id text, summary jsonb, done_at timestamptz, updated_at timestamptz not null default now(), primary key (live, user_id));
create table soc.notes (
  id uuid primary key, from_user uuid not null references auth.users (id) on delete cascade, to_user uuid not null references auth.users (id) on delete cascade,
  duo uuid references soc.duos (id) on delete cascade, battle uuid references soc.battles (id) on delete cascade,
  kind text not null check (kind in ('text','photo','audio','video','voucher')), body jsonb not null, media text, media_type text,
  cond jsonb not null, vis text not null check (vis in ('surprise','sealed')), hide_cond boolean not null default false,
  created_at timestamptz not null default now(), edited_at timestamptz, unlocked_at timestamptz, reached jsonb, opened_at timestamptz, gone_to boolean not null default false,
  check (num_nonnulls(duo, battle) = 1)
);
create table soc.push_subs (endpoint text primary key, user_id uuid not null references auth.users (id) on delete cascade, p256dh text not null, auth text not null, at timestamptz not null default now());
create table soc.notices (id bigint generated always as identity primary key, user_id uuid not null references auth.users (id) on delete cascade, body text not null, url text not null default '#/duo', at timestamptz not null default now());
create table soc.keys (id text primary key, value jsonb not null);
create index on soc.duos (a) where ended_at is null; create index on soc.duos (b) where ended_at is null; create index on soc.notes (to_user) where unlocked_at is null; create index on soc.notes (from_user); create index on soc.battles (a); create index on soc.battles (b); create index on soc.lives (duo); create index on soc.goals (duo);
do $$ declare t record; begin for t in select tablename from pg_tables where schemaname = 'soc' loop execute format('alter table soc.%I enable row level security', t.tablename); end loop; end $$;

/* ---------- Hilfen ---------- */
create function soc.me() returns uuid language plpgsql stable set search_path = '' as $$ begin if auth.uid() is null then raise exception 'Bitte melde dich an.'; end if; return auth.uid(); end $$;
create function soc.num(t text) returns numeric language sql immutable set search_path = '' as $$ select case when t ~ '^-?\d+(\.\d+)?([eE][-+]?\d+)?$' then t::numeric end $$;
create function soc.ts(t text) returns timestamptz language sql immutable set search_path = '' as $$ select to_timestamp((soc.num(t) / 1000)::double precision) $$;
create function soc.txt(t text, n int) returns text language sql immutable set search_path = '' as $$ select left(btrim(coalesce(t, '')), n) $$;
/* Einheiten und Sätze in rechenfertiger Form. Ein Auslöser hält sie bei jeder Sicherung aktuell, nur für Personen mit Duo oder Battle. */
create table soc.unit (user_id uuid not null references soc.people (user_id) on delete cascade, id text not null, at timestamptz not null, fin timestamptz not null, dur numeric not null, vol numeric not null, primary key (user_id, id));
create table soc.lift (user_id uuid not null references soc.people (user_id) on delete cascade, sid text not null, at timestamptz not null, ex text not null, name text, kg numeric, reps numeric not null);
alter table soc.unit enable row level security; alter table soc.lift enable row level security; create index on soc.unit (user_id, at); create index on soc.lift (user_id, ex, at); create index on soc.lift (user_id, sid);
create function soc.derive(r public.records) returns void language plpgsql set search_path = '' as $$
declare s timestamptz := soc.ts(r.data->>'startedAt'); d numeric := coalesce(soc.num(r.data->>'duration'), 0); begin
  delete from soc.unit where user_id = r.user_id and id = r.id; delete from soc.lift where user_id = r.user_id and sid = r.id;
  if r.deleted or s is null then return; end if;
  if r.tbl = 'activities' then if coalesce(r.data->>'source', '') <> 'strava' then insert into soc.unit values (r.user_id, r.id, s, s + make_interval(secs => d::double precision), d, 0); end if; return; end if;
  if r.data->>'status' <> 'done' or jsonb_typeof(r.data->'exercises') <> 'array' then return; end if;
  insert into soc.lift select r.user_id, r.id, coalesce(soc.ts(x->>'doneAt'), s), e->>'exerciseId', e->>'name', soc.num(x->>'weight'), soc.num(x->>'reps') from jsonb_array_elements(r.data->'exercises') e, jsonb_array_elements(e->'sets') x where (x->>'done')::boolean and x->>'type' <> 'W' and e->>'kind' in ('weight','bwplus','bw','assist') and coalesce(soc.num(x->>'reps'), 0) >= 1 and e->>'exerciseId' is not null;
  insert into soc.unit select r.user_id, r.id, s, coalesce(soc.ts(r.data->>'endedAt'), s + make_interval(secs => d::double precision)), d, coalesce(sum(case when e->>'kind' in ('weight','bwplus') then soc.num(x->>'weight') * soc.num(x->>'reps') * case when (e->>'unilateral')::boolean then 2 else 1 end end), 0) from jsonb_array_elements(r.data->'exercises') e, jsonb_array_elements(e->'sets') x where (x->>'done')::boolean and x->>'type' <> 'W' having count(*) > 0;
end $$;
create function soc.on_record() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  if exists (select 1 from soc.people p where p.user_id = new.user_id) then begin perform soc.derive(new); exception when others then raise warning 'soc.derive: %', sqlerrm; end; end if; return null; end $$;
create trigger soc_records after insert or update on public.records for each row when (new.tbl in ('sessions','activities')) execute function soc.on_record();
create function soc.on_person() returns trigger language plpgsql security definer set search_path = '' as $$ declare r public.records; begin for r in select * from public.records where user_id = new.user_id and tbl in ('sessions','activities') loop begin perform soc.derive(r); exception when others then raise warning 'soc.derive: %', sqlerrm; end; end loop; return null; end $$;
create trigger soc_people after insert on soc.people for each row execute function soc.on_person();
/** Abgeschlossene Einheiten. Zeitpunkte in der Zukunft zählen nicht. */
create function soc.units(u uuid) returns table (id text, at timestamptz, fin timestamptz, dur numeric, vol numeric) language sql stable set search_path = '' as $$ select q.id, q.at, q.fin, q.dur, q.vol from soc.unit q where q.user_id = u and q.at < now() + interval '10 minutes' $$;
create function soc.sets(u uuid) returns table (sid text, at timestamptz, ex text, name text, kg numeric, reps numeric) language sql stable set search_path = '' as $$ select q.sid, q.at, q.ex, q.name, q.kg, q.reps from soc.lift q where q.user_id = u and q.at < now() + interval '10 minutes' $$;
/** Persönliche Rekorde: höchstes Gewicht einer Übung, sobald es davor schon einen Wert gab */
create function soc.prs(u uuid) returns table (ex text, name text, at timestamptz, kg numeric, sid text) language sql stable set search_path = '' as $$
  select q.ex, q.name, q.at, q.kg, q.sid from (select p.*, max(p.kg) over (partition by p.ex order by p.at rows between unbounded preceding and 1 preceding) as prev from (select s.sid, s.ex, max(s.name) as name, min(s.at) as at, max(s.kg) as kg from soc.sets(u) s where s.kg > 0 group by s.sid, s.ex) p) q where q.prev is not null and q.kg > q.prev + 0.01
$$;
create function soc.shares(u uuid, k text) returns boolean language sql stable set search_path = '' as $$ select coalesce((select (p.share->>k)::boolean from soc.people p where p.user_id = u), false) $$;
create function soc.person(u uuid) returns jsonb language sql stable set search_path = '' as $$ select jsonb_build_object('id', p.user_id, 'name', p.name, 'avatar', p.avatar) from soc.people p where p.user_id = u $$;
create function soc.my_duo(u uuid) returns soc.duos language sql stable set search_path = '' as $$ select d.* from soc.duos d where u in (d.a, d.b) and d.ended_at is null limit 1 $$;
create function soc.blocked(x uuid, y uuid) returns boolean language sql stable set search_path = '' as $$ select exists (select 1 from soc.blocks b where (b.user_id = x and b.other = y) or (b.user_id = y and b.other = x)) $$;
create function soc.tell(u uuid, t text, l text default '#/duo') returns void language sql set search_path = '' as $$ insert into soc.notices (user_id, body, url) select u, t, l where exists (select 1 from soc.push_subs s where s.user_id = u) $$;
create function soc.nm(u uuid) returns text language sql stable set search_path = '' as $$ select coalesce(nullif((select p.name from soc.people p where p.user_id = u), ''), 'Jemand') $$;
create function soc.new_code() returns text language plpgsql set search_path = '' as $$ declare c text; b bytea; i int; al constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; begin
  loop b := decode(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'hex'); c := ''; foreach i in array array[0,1,2,3,16,17,18,19] loop c := c || substr(al, 1 + get_byte(b, i) % 32, 1); end loop; exit when not exists (select 1 from soc.invites v where v.code = c); end loop; return c; end $$;

/* ---------- Battle: Ausgangswerte und Wertung ---------- */
