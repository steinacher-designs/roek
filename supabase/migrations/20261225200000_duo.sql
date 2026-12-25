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
create function soc.base(u uuid, at0 timestamptz, day0 date) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('at', at0,
    'week', least(7, greatest(1, coalesce(nullif((select count(distinct r.data->>'weekday') from public.records r where r.user_id = u and r.tbl = 'recurring' and not r.deleted and not coalesce((r.data->>'rest')::boolean, false) and coalesce(r.data->>'until', '9999') >= day0::text), 0), (select soc.num(r.data->>'daysPerWeek')::int from public.records r where r.user_id = u and r.tbl = 'settings' and r.id = 'main'), 3))),
    'e1', coalesce((select jsonb_object_agg(q.ex, q.v) from (select s.ex, round(max(s.kg * case when s.reps = 1 then 1 else 1 + s.reps / 30 end), 3) as v from soc.sets(u) s where s.kg > 0 and s.reps <= 12 and s.at < at0 and s.at > at0 - interval '120 days' group by s.ex) q), '{}'),
    'max', coalesce((select jsonb_object_agg(q.ex, q.v) from (select s.ex, max(s.kg) as v from soc.sets(u) s where s.kg > 0 and s.at < at0 group by s.ex) q), '{}'))
$$;
create function soc.score(b soc.battles, u uuid) returns jsonb language plpgsql stable set search_path = '' as $$
declare bs jsonb := case when u = b.a then b.base_a else b.base_b end; gl jsonb := case when u = b.a then b.goal_a else b.goal_b end; upto timestamptz := least(now(), b.end_at); z text := coalesce((select p.tz from soc.people p where p.user_id = u), 'Europe/Vienna');
  wk int := (bs->>'week')::int; want int; have int; gap int; out jsonb := '{}'; c text; v numeric; n int; x numeric; sum numeric := 0;
begin
  if bs is null then return null; end if;
  foreach c in array b.cats loop
    if c = 'plan' then
      -- Je Woche zählt höchstens das eigene Soll, je Tag höchstens eine Einheit. Mehr Training bringt nichts.
      want := greatest(1, round(wk * b.days / 7.0)); 
      select coalesce(sum(least(q.n, wk)), 0) into have from (select floor(extract(epoch from t.at - b.start_at) / 604800) as w, count(distinct (t.at at time zone z)::date) as n from soc.units(u) t where t.at >= b.start_at and t.at < b.end_at group by 1) q;
      have := least(have, want); v := 100.0 * have / want; out := out || jsonb_build_object('plan', jsonb_build_object('p', round(v), 'have', have, 'want', want));
    elsif c = 'streak' then
      gap := ceil(7.0 / wk) + 2;
      select count(*) into n from generate_series(0, b.days - 1) i where b.start_at + make_interval(days => i) <= upto and ((i < gap and exists (select 1 from soc.units(u) t where t.at >= b.start_at and t.at < b.start_at + make_interval(days => gap))) or exists (select 1 from soc.units(u) t where t.at < b.start_at + make_interval(days => i + 1) and t.at >= greatest(b.start_at, b.start_at + make_interval(days => i + 1 - gap))));
      v := 100.0 * n / b.days; out := out || jsonb_build_object('streak', jsonb_build_object('p', round(v), 'have', n, 'want', b.days, 'gap', gap));
    elsif c = 'power' then
      select coalesce(avg(q.g), 0), count(*) into v, n from (select least(greatest(max(s.kg * case when s.reps = 1 then 1 else 1 + s.reps / 30 end) / (bs->'e1'->>s.ex)::numeric - 1, 0), 0.05) / 0.05 * 100 as g from soc.sets(u) s where s.at >= b.start_at and s.at < b.end_at and s.kg > 0 and s.reps <= 12 and bs->'e1' ? s.ex group by s.ex order by 1 desc limit 3) q;
      out := out || jsonb_build_object('power', jsonb_build_object('p', round(v), 'have', n));
    elsif c = 'records' then
      select least(3, count(distinct r.ex)) into n from soc.prs(u) r where r.at >= b.start_at and r.at < b.end_at; v := 100.0 * n / 3; out := out || jsonb_build_object('records', jsonb_build_object('p', round(v), 'have', n, 'want', 3));
    else
      if gl->>'type' = 'weight' then
        x := coalesce((bs->'max'->>(gl->>'ex'))::numeric, 0); select coalesce(max(s.kg), 0) into v from soc.sets(u) s where s.ex = gl->>'ex' and s.at >= b.start_at and s.at < b.end_at;
        v := least(100, greatest(0, 100 * (v - x) / greatest(0.01, (gl->>'target')::numeric - x)));
      else select 100.0 * least(count(*), (gl->>'target')::int) / (gl->>'target')::int into v from soc.units(u) t where t.at >= b.start_at and t.at < b.end_at; end if;
      out := out || jsonb_build_object('goal', jsonb_build_object('p', round(v)));
    end if; sum := sum + round(v);
  end loop;
  return jsonb_build_object('total', round(sum / array_length(b.cats, 1)), 'cats', out);
end $$;
/** Start und Ende eines Battles. Beendet wird, sobald beide ihre Trainings abgeglichen haben, spätestens nach zwei Tagen. */
create function soc.turn(bid uuid) returns void language plpgsql set search_path = '' as $$
declare b soc.battles; sa jsonb; sb jsonb; ta int; tb int;
begin
  select * into b from soc.battles where id = bid for update; if b.status <> 'active' then return; end if;
  if b.base_a is null and now() >= b.start_at then
    b.base_a := soc.base(b.a, b.start_at, b.start_on); b.base_b := soc.base(b.b, b.start_at, b.start_on);
    -- Kraftsteigerung braucht auf beiden Seiten Ausgangswerte, sonst zählt sie für niemanden
    if 'power' = any (b.cats) and (b.base_a->'e1' = '{}' or b.base_b->'e1' = '{}') and array_length(b.cats, 1) > 1 then b.cats := array_remove(b.cats, 'power'); b.base_a := b.base_a || '{"nopower":true}'; end if;
    update soc.battles set base_a = b.base_a, base_b = b.base_b, cats = b.cats where id = bid;
  end if;
  if now() >= b.end_at and (now() >= b.end_at + interval '48 hours' or (select count(*) from soc.people p where p.user_id in (b.a, b.b) and p.seen_at >= b.end_at) = 2) then
    sa := soc.score(b, b.a); sb := soc.score(b, b.b); ta := (sa->>'total')::int; tb := (sb->>'total')::int;
    update soc.battles set status = 'done', done_at = now(), score_a = sa, score_b = sb, winner = case when ta > tb then b.a when tb > ta then b.b end where id = bid;
    perform soc.tell(x, format('„%s“ ist entschieden.', b.name), '#/duo/battle/' || bid) from unnest(array[b.a, b.b]) x where x <> auth.uid();
  end if;
end $$;

/* ---------- FOR YOU.: Bedingungen ---------- */
/** Ist die Bedingung erfüllt? Geprüft wird nur, was nach dem Hinterlegen passiert ist. Liefert Zeitpunkt und Meilenstein oder nichts. */
create function soc.met(n soc.notes) returns jsonb language plpgsql stable set search_path = '' as $$
declare t text := n.cond->>'t'; u uuid := n.to_user; r record; b soc.battles; me text; q int; x numeric;
begin
  if t = 'weight' then select s.at, s.sid, s.kg, s.name into r from soc.sets(u) s where s.ex = n.cond->>'ex' and s.at > n.created_at and s.kg >= (n.cond->>'kg')::numeric - 0.01 order by s.at limit 1; if found then return jsonb_build_object('at', r.at, 'sid', r.sid, 'kg', r.kg); end if;
  elsif t = 'reps' then select s.at, s.sid, s.reps into r from soc.sets(u) s where s.ex = n.cond->>'ex' and s.at > n.created_at and s.reps >= (n.cond->>'reps')::numeric and coalesce(s.kg, 0) >= coalesce(soc.num(n.cond->>'kg'), 0) - 0.01 order by s.at limit 1; if found then return jsonb_build_object('at', r.at, 'sid', r.sid, 'reps', r.reps); end if;
  elsif t = 'record' then select p.at, p.sid, p.kg, p.name into r from soc.prs(u) p where p.at > n.created_at and (n.cond->>'ex' is null or p.ex = n.cond->>'ex') order by p.at limit 1; if found then return jsonb_build_object('at', r.at, 'sid', r.sid, 'kg', r.kg, 'name', r.name); end if;
  elsif t = 'award' then select soc.ts(a.data->>'date') as at, a.data->>'name' as name, a.data->>'sessionId' as sid into r from public.records a where a.user_id = u and a.tbl = 'awards' and not a.deleted and a.data->>'benchmarkId' is not null and soc.ts(a.data->>'date') > n.created_at order by 1 limit 1; if found then return jsonb_build_object('at', r.at, 'sid', r.sid, 'name', r.name); end if;
  elsif t = 'goal' then select g.done_at into r from soc.goals g where g.id = (n.cond->>'goal')::uuid and g.done_at is not null; if found then return jsonb_build_object('at', r.done_at); end if;
  elsif t = 'count' then select count(*) into q from soc.units(u); if q >= (n.cond->>'n')::int then select t2.at, t2.id into r from soc.units(u) t2 where t2.fin > n.created_at order by t2.at limit 1; if found then return jsonb_build_object('at', r.at, 'sid', r.id, 'n', q); end if; end if;
  elsif t = 'next' then select t2.at, t2.id into r from soc.units(u) t2 where t2.fin > n.created_at order by t2.at limit 1; if found then return jsonb_build_object('at', r.at, 'sid', r.id); end if;
  elsif t = 'comeback' then select w.at, w.id into r from (select t2.*, lag(t2.at) over (order by t2.at) as prev from soc.units(u) t2) w where w.at > n.created_at and w.prev is not null and w.at - w.prev >= make_interval(days => (n.cond->>'days')::int) order by w.at limit 1; if found then return jsonb_build_object('at', r.at, 'sid', r.id); end if;
  elsif t = 'joint' then select l.id, max(p.done_at) as at into r from soc.lives l join soc.live_parts p on p.live = l.id where l.duo = n.duo and p.done_at is not null and p.summary is not null group by l.id having count(*) = 2 and max(p.done_at) > n.created_at order by 2 limit 1; if found then return jsonb_build_object('at', r.at); end if;
  elsif t in ('date','birthday','anniversary') then if (now() at time zone coalesce((select p.tz from soc.people p where p.user_id = u), 'Europe/Vienna'))::date >= (n.cond->>'date')::date then return jsonb_build_object('at', now()); end if;
  else
    select * into b from soc.battles where id = n.battle; me := case when u = b.a then 'a' else 'b' end;
    if t = 'half' and b.status in ('active','done') and now() >= b.start_at + (b.end_at - b.start_at) / 2 then return jsonb_build_object('at', b.start_at + (b.end_at - b.start_at) / 2); end if;
    if t = 'points' and b.base_a is not null then x := (coalesce(case when me = 'a' then b.score_a else b.score_b end, soc.score(b, u))->>'total')::numeric; if x >= (n.cond->>'n')::numeric then return jsonb_build_object('at', now(), 'n', x); end if; end if;
    if b.status = 'done' and (t = 'any' or (t = 'win' and b.winner = u) or (t = 'lose' and b.winner is not null and b.winner <> u) or (t = 'draw' and b.winner is null)) then return jsonb_build_object('at', b.done_at); end if;
  end if;
  return null;
end $$;
/** Stand für versiegelte Nachrichten mit sichtbarer Bedingung */
create function soc.progress(n soc.notes) returns jsonb language plpgsql stable set search_path = '' as $$
declare t text := n.cond->>'t'; v numeric; begin
  if t = 'weight' then select max(s.kg) into v from soc.sets(n.to_user) s where s.ex = n.cond->>'ex'; return jsonb_build_object('v', least(coalesce(v, 0), (n.cond->>'kg')::numeric), 'of', (n.cond->>'kg')::numeric);
  elsif t = 'reps' then select max(s.reps) into v from soc.sets(n.to_user) s where s.ex = n.cond->>'ex' and coalesce(s.kg, 0) >= coalesce(soc.num(n.cond->>'kg'), 0) - 0.01; return jsonb_build_object('v', least(coalesce(v, 0), (n.cond->>'reps')::numeric), 'of', (n.cond->>'reps')::numeric);
  elsif t = 'count' then select count(*) into v from soc.units(n.to_user); return jsonb_build_object('v', least(v, (n.cond->>'n')::numeric), 'of', (n.cond->>'n')::numeric); end if; return null; end $$;
create function soc.note_json(n soc.notes, me uuid) returns jsonb language sql stable set search_path = '' as $$
  -- Der Empfänger bekommt Inhalt, Medien und verborgene Bedingung erst nach der Freischaltung
  select jsonb_build_object('id', n.id, 'mine', n.from_user = me, 'other', soc.person(case when n.from_user = me then n.to_user else n.from_user end), 'duo', n.duo, 'battle', n.battle, 'battleName', (select b.name from soc.battles b where b.id = n.battle), 'vis', n.vis, 'created', n.created_at, 'unlocked', n.unlocked_at, 'opened', n.opened_at)
    || case when n.from_user = me or n.unlocked_at is not null then jsonb_build_object('kind', n.kind, 'body', n.body, 'media', n.media, 'mediaType', n.media_type, 'cond', n.cond, 'hide', n.hide_cond, 'reached', n.reached)
       when n.hide_cond then '{}'::jsonb else jsonb_build_object('cond', n.cond, 'progress', soc.progress(n)) end
$$;

/* ---------- Übersicht ---------- */
create function soc.tally(u uuid, f timestamptz, t timestamptz) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('sessions', case when soc.shares(u, 'sessions') then count(*) end, 'sec', case when soc.shares(u, 'sessions') then coalesce(sum(x.dur), 0) end, 'volume', case when soc.shares(u, 'volume') then round(coalesce(sum(x.vol), 0)) end,
    'records', case when soc.shares(u, 'records') then (select count(*) from soc.prs(u) p where p.at >= f and p.at < t) end) from soc.units(u) x where x.at >= f and x.at < t
$$;
/** Gemeinsame Trainings: von beiden abgeschlossen */
create function soc.joint(d uuid, f timestamptz, t timestamptz) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('n', count(*), 'sec', coalesce(sum(q.sec), 0), 'volume', case when bool_and(q.vok) then round(coalesce(sum(q.vol), 0)) end) from (
    select l.id, max(soc.num(p.summary->>'sec')) as sec, sum(soc.num(p.summary->>'volume')) as vol, bool_and(soc.shares(p.user_id, 'volume')) as vok from soc.lives l join soc.live_parts p on p.live = l.id where l.duo = d and l.created_at >= f and l.created_at < t and p.summary is not null group by l.id having count(*) = 2) q
$$;
create function soc.goal_part(g soc.goals, u uuid) returns numeric language sql stable set search_path = '' as $$
  select case g.kind when 'sessions' then (select count(*) from soc.units(u) x where x.at >= g.from_at and x.at < coalesce(g.to_at, 'infinity')) when 'volume' then (select round(coalesce(sum(x.vol), 0)) from soc.units(u) x where x.at >= g.from_at and x.at < coalesce(g.to_at, 'infinity')) when 'records' then (select count(*) from soc.prs(u) p where p.at >= g.from_at and p.at < coalesce(g.to_at, 'infinity')) else 0 end
$$;
create function soc.goal_sum(g soc.goals) returns numeric language sql stable set search_path = '' as $$
  select case when g.kind = 'joint' then (soc.joint(g.duo, g.from_at, coalesce(g.to_at, 'infinity'))->>'n')::numeric else (select soc.goal_part(g, d.a) + soc.goal_part(g, d.b) from soc.duos d where d.id = g.duo) end
$$;
create function soc.live_json(l soc.lives, me uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', l.id, 'name', l.name, 'host', l.host = me, 'alternate', l.alternate, 'status', l.status, 'plan', l.plan, 'created', l.created_at,
    'mine', (select jsonb_build_object('session', p.session_id, 'summary', p.summary, 'done', p.done_at) from soc.live_parts p where p.live = l.id and p.user_id = me), 'theirs', (select jsonb_build_object('data', p.data, 'summary', p.summary, 'done', p.done_at, 'at', p.updated_at) from soc.live_parts p where p.live = l.id and p.user_id <> me))
$$;
create function soc.battle_json(b soc.battles, me uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', b.id, 'name', b.name, 'days', b.days, 'startOn', b.start_on, 'start', b.start_at, 'end', b.end_at, 'cats', to_jsonb(b.cats), 'nopower', coalesce(b.base_a ? 'nopower', false), 'stake', b.stake, 'status', b.status, 'mineMade', b.a = me, 'other', soc.person(case when b.a = me then b.b else b.a end), 'goal', case when b.a = me then b.goal_a else b.goal_b end, 'otherGoal', case when b.a = me then b.goal_b else b.goal_a end,
    'my', case when b.status = 'done' then case when b.a = me then b.score_a else b.score_b end when b.status = 'active' then soc.score(b, me) end, 'their', case when b.status = 'done' then case when b.a = me then b.score_b else b.score_a end when b.status = 'active' and b.b is not null then soc.score(b, case when b.a = me then b.b else b.a end) end,
    'won', case when b.status = 'done' then case when b.winner is null then 'draw' when b.winner = me then 'win' else 'lose' end end, 'seen', case when b.a = me then b.seen_a else b.seen_b end, 'doneAt', b.done_at, 'code', case when b.a = me then (select v.code from soc.invites v where v.battle = b.id and v.claimed is null and v.expires_at > now()) end, 'rematch', b.rematch, 'week', case when b.a = me then b.base_a->'week' else b.base_b->'week' end)
$$;
create function soc.state(u uuid) returns jsonb language plpgsql stable set search_path = '' as $$
declare d soc.duos; o uuid; out jsonb; begin
  d := soc.my_duo(u); o := case when d.a = u then d.b else d.a end;
  select jsonb_build_object('me', (select jsonb_build_object('id', p.user_id, 'name', p.name, 'avatar', p.avatar, 'share', p.share, 'push', exists (select 1 from soc.push_subs s where s.user_id = u)) from soc.people p where p.user_id = u),
    'invite', (select jsonb_build_object('code', v.code, 'expires', v.expires_at, 'claimed', soc.person(v.claimed)) from soc.invites v where v.by_user = u and v.kind = 'duo' and v.expires_at > now() limit 1),
    'waiting', (select soc.person(v.by_user) from soc.invites v where v.claimed = u and v.kind = 'duo' and v.expires_at > now() limit 1),
    'blocks', (select coalesce(jsonb_agg(jsonb_build_object('id', b.other, 'name', b.name)), '[]') from soc.blocks b where b.user_id = u),
    'battles', (select coalesce(jsonb_agg(soc.battle_json(x, u) order by x.created_at desc), '[]') from soc.battles x where u in (x.a, x.b) and x.status <> 'off'),
    'notes', (select coalesce(jsonb_agg(soc.note_json(n, u) order by coalesce(n.unlocked_at, n.created_at) desc), '[]') from soc.notes n where n.from_user = u or (n.to_user = u and not n.gone_to and (n.unlocked_at is not null or n.vis = 'sealed')))) into out;
  if d.id is not null then out := out || jsonb_build_object('duo', jsonb_build_object('id', d.id, 'since', d.since, 'other', soc.person(o), 'otherShare', (select p.share from soc.people p where p.user_id = o),
    'joint', soc.joint(d.id, '-infinity', 'infinity'), 'mine', soc.tally(u, d.since, 'infinity'), 'theirs', soc.tally(o, d.since, 'infinity'),
    'milestones', case when soc.shares(o, 'records') then (select coalesce(jsonb_agg(q), '[]') from (select r.name, r.kg, r.at from soc.prs(o) r where r.at >= d.since order by r.at desc limit 6) q) end,
    'goals', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'kind', g.kind, 'target', g.target, 'title', g.title, 'from', g.from_at, 'to', g.to_at, 'done', g.done_at, 'mine', soc.goal_part(g, u), 'theirs', soc.goal_part(g, o), 'sum', soc.goal_sum(g)) order by g.created_at desc), '[]') from soc.goals g where g.duo = d.id),
    'live', (select soc.live_json(l, u) from soc.lives l where l.duo = d.id and l.status <> 'ended' order by l.created_at desc limit 1),
    'past', (select coalesce(jsonb_agg(q.j), '[]') from (select soc.live_json(l, u) - 'plan' as j from soc.lives l where l.duo = d.id and l.status = 'ended' and exists (select 1 from soc.live_parts p where p.live = l.id and p.summary is not null) order by l.created_at desc limit 12) q))); end if;
  return out; end $$;

/* ---------- Aktionen für die App ---------- */
/** Regelmäßiger Abgleich: Fortschritt prüfen, Nachrichten freischalten, Battles weiterführen */
create function public.social_tick(p jsonb default '{}') returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := soc.me(); d soc.duos; g soc.goals; n soc.notes; r jsonb; bt record; begin
  update soc.people set seen_at = now(), tz = case when exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p->>'tz') then p->>'tz' else tz end where user_id = u; if not found then return null; end if;
  d := soc.my_duo(u);
  if d.id is not null then
    update soc.lives set status = 'ended', ended_at = now() where duo = d.id and status <> 'ended' and (created_at < now() - interval '12 hours' or (status = 'invited' and created_at < now() - interval '3 hours'));
    for g in select * from soc.goals where duo = d.id and done_at is null and (to_at is null or to_at > now() - interval '3 days') loop if soc.goal_sum(g) >= g.target then update soc.goals set done_at = now() where id = g.id and done_at is null; perform soc.tell(case when d.a = u then d.b else d.a end, 'Euer gemeinsames Ziel ist erreicht.'); end if; end loop;
  end if;
  for bt in select x.id from soc.battles x where x.status = 'active' and u in (x.a, x.b) loop perform soc.turn(bt.id); end loop;
  for n in select * from soc.notes where to_user = u and unlocked_at is null and not gone_to loop
    begin r := soc.met(n); if r is not null then update soc.notes set unlocked_at = now(), reached = r where id = n.id and unlocked_at is null; end if; exception when others then raise warning 'soc.met: %', sqlerrm; end;
  end loop;
  delete from soc.invites where expires_at < now(); delete from soc.tries where at < now() - interval '1 hour'; delete from soc.notices where at < now() - interval '1 day'; delete from soc.battles where status in ('open','asked') and created_at < now() - interval '30 days';
  return soc.state(u); end $$;
create function public.social_profile(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := soc.me(); s jsonb; begin
  if length(coalesce(p->>'avatar', '')) > 140000 then raise exception 'Das Profilbild ist zu groß.'; end if;
  select coalesce(jsonb_object_agg(k, (p->'share'->>k)::boolean), '{}') into s from unnest(array['sessions','volume','records','weights']) k where p->'share' ? k;
  insert into soc.people (user_id, name, avatar, share) values (u, soc.txt(p->>'name', 40), p->'avatar', s) on conflict (user_id) do update set name = case when p ? 'name' then excluded.name else soc.people.name end, avatar = case when p ? 'avatar' then excluded.avatar else soc.people.avatar end, share = soc.people.share || excluded.share;
  return public.social_tick(p); end $$;
create function public.duo_invite() returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := soc.me(); d soc.duos; begin
  d := soc.my_duo(u); if d.id is not null then raise exception 'Du bist schon in einem Duo.'; end if; if not exists (select 1 from soc.people where user_id = u and name <> '') then raise exception 'Trag zuerst deinen Namen ein.'; end if;
  delete from soc.invites where by_user = u and kind = 'duo'; insert into soc.invites (code, kind, by_user) values (soc.new_code(), 'duo', u); return soc.state(u); end $$;
create function public.duo_uninvite() returns jsonb language plpgsql security definer set search_path = '' as $$ declare u uuid := soc.me(); begin delete from soc.invites where kind = 'duo' and (by_user = u or claimed = u); return soc.state(u); end $$;
/** Code einlösen. Damit ist die eine Seite einverstanden, verbunden wird erst nach der Bestätigung der anderen. */
create function public.social_claim(p_code text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := soc.me(); v soc.invites; d soc.duos; c text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')); begin
  if (select count(*) from soc.tries where user_id = u and at > now() - interval '1 hour') >= 20 then raise exception 'Zu viele Versuche. Bitte warte eine Stunde.'; end if;
  if not exists (select 1 from soc.people where user_id = u and name <> '') then raise exception 'Trag zuerst deinen Namen ein.'; end if;
  select * into v from soc.invites where code = c and expires_at > now() for update;
  -- Der Fehlversuch muss gezählt bleiben, deshalb kein Abbruch der Transaktion
  if v.code is null or v.by_user = u or soc.blocked(u, v.by_user) or (v.claimed is not null and v.claimed <> u) then insert into soc.tries (user_id) values (u); return jsonb_build_object('error', case when v.by_user = u then 'Das ist dein eigener Code.' else 'Dieser Code gilt nicht oder ist abgelaufen.' end); end if;
  if v.kind = 'duo' then
    d := soc.my_duo(u); if d.id is not null then raise exception 'Du bist schon in einem Duo.'; end if;
    update soc.invites set claimed = u where code = c; perform soc.tell(v.by_user, format('%s möchte sich mit dir verbinden.', soc.nm(u)));
  else update soc.invites set claimed = u where code = c; update soc.battles set b = u, status = 'asked' where id = v.battle and status = 'open'; end if;
  return soc.state(u) || jsonb_build_object('kind', v.kind, 'battle', v.battle); end $$;
create function public.duo_confirm(p_yes boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := soc.me(); v soc.invites; d soc.duos; begin
  select * into v from soc.invites where by_user = u and kind = 'duo' and claimed is not null and expires_at > now() for update; if v.code is null then raise exception 'Diese Anfrage gibt es nicht mehr.'; end if;
  if p_yes then
    perform 1 from soc.people where user_id in (u, v.claimed) order by user_id for update;
    d := soc.my_duo(u); if d.id is not null then raise exception 'Du bist schon in einem Duo.'; end if; d := soc.my_duo(v.claimed); if d.id is not null then raise exception 'Die andere Person ist schon in einem Duo.'; end if;
    insert into soc.duos (a, b) values (u, v.claimed); perform soc.tell(v.claimed, format('%s hat bestätigt. Ihr seid jetzt ein Duo.', soc.nm(u)));
  end if; delete from soc.invites where code = v.code; return soc.state(u); end $$;
/** Trennen: Laufende gemeinsame Dinge enden, nicht freigeschaltete Nachrichten werden zurückgezogen. Geöffnete bleiben im Archiv. */
create function public.duo_end(p_block boolean default false) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := soc.me(); d soc.duos; o uuid; begin
  d := soc.my_duo(u); if d.id is null then return soc.state(u); end if; o := case when d.a = u then d.b else d.a end;
  update soc.duos set ended_at = now() where id = d.id; update soc.lives set status = 'ended', ended_at = now() where duo = d.id and status <> 'ended'; delete from soc.notes where duo = d.id and unlocked_at is null;
  if p_block then perform public.social_block(o); end if; return soc.state(u); end $$;
create function public.social_block(p_user uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := soc.me(); begin
  if p_user = u or not exists (select 1 from soc.duos d where u in (d.a, d.b) and p_user in (d.a, d.b) union all select 1 from soc.battles b where u in (b.a, b.b) and p_user in (b.a, b.b) union all select 1 from soc.invites v where (v.by_user = u and v.claimed = p_user) or (v.by_user = p_user and v.claimed = u)) then raise exception 'Diese Person ist nicht mit dir verbunden.'; end if;
  insert into soc.blocks (user_id, other, name) values (u, p_user, soc.nm(p_user)) on conflict do nothing;
  update soc.duos set ended_at = now() where ended_at is null and u in (a, b) and p_user in (a, b); update soc.battles set status = 'off' where status in ('open','asked','active') and u in (a, b) and p_user in (a, b);
  delete from soc.notes where unlocked_at is null and u in (from_user, to_user) and p_user in (from_user, to_user); update soc.notes set gone_to = true where to_user = u and from_user = p_user;
  delete from soc.invites where (by_user = u and claimed = p_user) or (by_user = p_user and claimed = u); return soc.state(u); end $$;
create function public.social_unblock(p_user uuid) returns jsonb language plpgsql security definer set search_path = '' as $$ declare u uuid := soc.me(); begin delete from soc.blocks where user_id = u and other = p_user; return soc.state(u); end $$;
/** Alles Gemeinsame löschen, das Trainingskonto bleibt */
create function public.social_leave() returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := soc.me(); begin
  delete from soc.notes where from_user = u or to_user = u; delete from soc.duos where u in (a, b); delete from soc.battles where u in (a, b); delete from soc.invites where by_user = u or claimed = u; delete from soc.push_subs where user_id = u; delete from soc.people where user_id = u; end $$;

create function public.goal_save(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := soc.me(); d soc.duos; k text := p->>'kind'; sh text := case k when 'sessions' then 'sessions' when 'volume' then 'volume' when 'records' then 'records' end; o uuid; begin
  d := soc.my_duo(u); if d.id is null then raise exception 'Dafür brauchst du ein Duo.'; end if; o := case when d.a = u then d.b else d.a end;
  if sh is not null and not (soc.shares(u, sh) and soc.shares(o, sh)) then raise exception 'Dafür müsst ihr beide % freigeben.', case sh when 'sessions' then 'eure Trainings' when 'volume' then 'euer bewegtes Gewicht' else 'eure Rekorde' end; end if;
  if (select count(*) from soc.goals where duo = d.id and done_at is null) >= 10 then raise exception 'Mehr als zehn offene Ziele gehen nicht.'; end if;
  insert into soc.goals (duo, by_user, kind, target, title, from_at, to_at) values (d.id, u, k, soc.num(p->>'target'), soc.txt(p->>'title', 60), coalesce((p->>'from')::timestamptz, now()), (p->>'to')::timestamptz); return public.social_tick(); end $$;
create function public.goal_delete(p_id uuid) returns jsonb language plpgsql security definer set search_path = '' as $$ declare u uuid := soc.me(); d soc.duos; begin d := soc.my_duo(u); delete from soc.notes where unlocked_at is null and cond->>'goal' = p_id::text and duo = d.id; delete from soc.goals where id = p_id and duo = d.id; return soc.state(u); end $$;
create function public.duo_recap(p_from timestamptz, p_to timestamptz) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := soc.me(); d soc.duos; o uuid; f timestamptz; begin d := soc.my_duo(u); if d.id is null then raise exception 'Dafür brauchst du ein Duo.'; end if; o := case when d.a = u then d.b else d.a end; f := greatest(p_from, d.since);
  return jsonb_build_object('mine', soc.tally(u, f, p_to), 'theirs', soc.tally(o, f, p_to), 'joint', soc.joint(d.id, f, p_to), 'goals', (select count(*) from soc.goals g where g.duo = d.id and g.done_at >= f and g.done_at < p_to)); end $$;

/* Gemeinsames Training */
create function public.live_start(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := soc.me(); d soc.duos; o uuid; i uuid; begin d := soc.my_duo(u); if d.id is null then raise exception 'Dafür brauchst du ein Duo.'; end if; o := case when d.a = u then d.b else d.a end; if pg_column_size(p) > 60000 then raise exception 'Das Training ist zu groß.'; end if;
  update soc.lives set status = 'ended', ended_at = now() where duo = d.id and status <> 'ended';
  insert into soc.lives (duo, host, guest, name, alternate, plan) values (d.id, u, o, soc.txt(p->>'name', 60), coalesce((p->>'alternate')::boolean, false), coalesce(p->'plan', '[]')) returning id into i; insert into soc.live_parts (live, user_id, session_id) values (i, u, p->>'session');
  perform soc.tell(o, format('%s lädt dich zum gemeinsamen Training ein.', soc.nm(u))); return soc.state(u) || jsonb_build_object('live', i); end $$;
create function public.live_join(p_id uuid, p_session text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := soc.me(); begin update soc.lives set status = 'active' where id = p_id and guest = u and status in ('invited','active'); if not found then raise exception 'Diese Einladung gilt nicht mehr.'; end if;
  insert into soc.live_parts (live, user_id, session_id) values (p_id, u, p_session) on conflict (live, user_id) do update set session_id = excluded.session_id; return soc.state(u); end $$;
/** Eigenen Stand melden und den der anderen Person holen, in einem Aufruf */
create function public.live_put(p_id uuid, p_data jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := soc.me(); l soc.lives; begin select * into l from soc.lives where id = p_id and u in (host, guest); if l.id is null then return null; end if; if pg_column_size(p_data) > 20000 then raise exception 'Zu viele Daten.'; end if;
  -- Gewichte sieht die andere Person nur, wenn sie freigegeben sind. Entfernt werden sie schon hier.
  if p_data is not null and l.status <> 'ended' then update soc.live_parts set data = case when soc.shares(u, 'weights') then p_data else jsonb_set(p_data, '{ex}', coalesce((select jsonb_agg(e - 'last') from jsonb_array_elements(p_data->'ex') e), '[]')) end, updated_at = now() where live = p_id and user_id = u and done_at is null; end if;
  return soc.live_json(l, u) - 'plan'; end $$;
create function public.live_finish(p_id uuid, p_session text, p_summary jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := soc.me(); begin
  update soc.live_parts set session_id = coalesce(p_session, session_id), summary = case when p_summary is null then null else jsonb_build_object('sec', greatest(0, soc.num(p_summary->>'sec')), 'sets', soc.num(p_summary->>'sets'), 'reps', soc.num(p_summary->>'reps'), 'exercises', soc.num(p_summary->>'exercises'), 'volume', case when soc.shares(u, 'volume') then soc.num(p_summary->>'volume') end, 'records', case when soc.shares(u, 'records') then soc.num(p_summary->>'records') end) end, done_at = now(), updated_at = now() where live = p_id and user_id = u and done_at is null and exists (select 1 from soc.lives l where l.id = p_id and u in (l.host, l.guest));
  update soc.lives set status = 'ended', ended_at = now() where id = p_id and u in (host, guest) and status <> 'ended' and ((select count(*) from soc.live_parts where live = p_id and done_at is not null) = 2 or (status = 'invited')); return soc.state(u); end $$;
create function public.live_decline(p_id uuid) returns jsonb language plpgsql security definer set search_path = '' as $$ declare u uuid := soc.me(); begin update soc.lives set status = 'ended', ended_at = now() where id = p_id and status = 'invited' and u in (host, guest); return soc.state(u); end $$;

/* Battle */
create function soc.check_goal(g jsonb, u uuid) returns jsonb language plpgsql stable set search_path = '' as $$ declare x numeric; begin
  if g->>'type' = 'weight' then select max(s.kg) into x from soc.sets(u) s where s.ex = g->>'ex'; if coalesce(soc.num(g->>'target'), 0) <= coalesce(x, 0) then raise exception 'Dieses Gewicht hast du schon geschafft. Wähl ein höheres Ziel.'; end if; return jsonb_build_object('type', 'weight', 'ex', g->>'ex', 'name', soc.txt(g->>'name', 60), 'target', soc.num(g->>'target'));
  elsif g->>'type' = 'sessions' and soc.num(g->>'target') between 1 and 200 then return jsonb_build_object('type', 'sessions', 'target', floor(soc.num(g->>'target'))); end if; raise exception 'Bitte leg dein persönliches Ziel fest.'; end $$;
create function public.battle_create(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := soc.me(); d soc.duos; o uuid; i uuid; c text[]; begin
  if not exists (select 1 from soc.people where user_id = u and name <> '') then raise exception 'Trag zuerst deinen Namen ein.'; end if;
  select array_agg(k order by k) into c from unnest(array['plan','power','records','goal','streak']) k where p->'cats' ? k; if c is null then raise exception 'Wähl mindestens eine Kategorie.'; end if;
  if (p->>'startOn')::date < (now() - interval '1 day')::date or (p->>'startOn')::date > (now() + interval '60 days')::date then raise exception 'Der Beginn muss in den nächsten 60 Tagen liegen.'; end if;
  if (select count(*) from soc.battles where u in (a, b) and status in ('open','asked','active')) >= 10 then raise exception 'Mehr als zehn offene Battles gehen nicht.'; end if;
  if p->>'with' is not null then d := soc.my_duo(u); o := case when d.a = u then d.b else d.a end; if o is distinct from (p->>'with')::uuid and not exists (select 1 from soc.battles b where b.status = 'done' and u in (b.a, b.b) and (p->>'with')::uuid in (b.a, b.b)) then raise exception 'Diese Person ist nicht mit dir verbunden.'; end if; o := (p->>'with')::uuid; if soc.blocked(u, o) then raise exception 'Diese Person ist nicht erreichbar.'; end if; end if;
  insert into soc.battles (a, b, name, days, start_on, cats, stake, status, goal_a, rematch) values (u, o, coalesce(nullif(soc.txt(p->>'name', 40), ''), 'Battle'), (p->>'days')::int, (p->>'startOn')::date, c, soc.txt(p->>'stake', 120), case when o is null then 'open' else 'asked' end, case when 'goal' = any (c) then soc.check_goal(p->'goal', u) end, (p->>'rematch')::uuid) returning id into i;
  if o is null then insert into soc.invites (code, kind, by_user, battle) values (soc.new_code(), 'battle', u, i); else perform soc.tell(o, format('%s fordert dich heraus.', soc.nm(u)), '#/duo/battle/' || i); end if; return soc.state(u) || jsonb_build_object('battle', i); end $$;
/** Annehmen mit eigenem Ziel. Die Regeln stehen ab hier fest, keine Seite kann sie noch ändern. */
create function public.battle_accept(p_id uuid, p_yes boolean, p_goal jsonb default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := soc.me(); b soc.battles; z text; s timestamptz; dy date; g jsonb; begin
  select * into b from soc.battles where id = p_id for update; if b.id is null or b.status <> 'asked' or b.b <> u then raise exception 'Diese Herausforderung gibt es nicht mehr.'; end if;
  if not p_yes then update soc.battles set status = 'off' where id = p_id; delete from soc.invites where battle = p_id; return soc.state(u); end if;
  if 'goal' = any (b.cats) then g := soc.check_goal(p_goal, u); end if; select tz into z from soc.people where user_id = b.a; dy := greatest(b.start_on, (now() at time zone z)::date); s := dy::timestamp at time zone z;
  update soc.battles set goal_b = g, status = 'active', start_on = dy, start_at = s, end_at = (dy + b.days)::timestamp at time zone z where id = p_id; delete from soc.invites where battle = p_id;
  perform soc.turn(p_id); perform soc.tell(b.a, format('%s nimmt „%s“ an.', soc.nm(u), b.name), '#/duo/battle/' || p_id); return soc.state(u); end $$;
create function public.battle_cancel(p_id uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := soc.me(); b soc.battles; begin select * into b from soc.battles where id = p_id and u in (a, soc.battles.b); if b.status in ('open','asked') and b.a = u then delete from soc.battles where id = p_id; elsif b.status = 'active' then update soc.battles set status = 'off' where id = p_id; delete from soc.notes where battle = p_id and unlocked_at is null; perform soc.tell(case when b.a = u then b.b else b.a end, format('„%s“ wurde beendet.', b.name)); end if; return soc.state(u); end $$;
create function public.battle_seen(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$ declare u uuid := soc.me(); begin update soc.battles set seen_a = seen_a or a = u, seen_b = seen_b or b = u where id = p_id and u in (a, b); end $$;

/* FOR YOU. */
create function public.note_save(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := soc.me(); i uuid := (p->>'id')::uuid; old soc.notes; d soc.duos; b soc.battles; o uuid; c jsonb := p->'cond'; t text := c->>'t'; k text := p->>'kind'; dt date; begin
  select * into old from soc.notes where id = i for update;
  if old.id is not null and (old.from_user <> u or old.unlocked_at is not null) then raise exception 'Diese Nachricht lässt sich nicht mehr ändern.'; end if;
  if p->>'battle' is not null then select * into b from soc.battles where id = (p->>'battle')::uuid and u in (a, soc.battles.b) and soc.battles.b is not null and status in ('asked','active'); if b.id is null then raise exception 'Dieses Battle ist nicht mehr offen.'; end if; o := case when b.a = u then b.b else b.a end; if t not in ('win','lose','draw','any','half','points') then raise exception 'Diese Bedingung passt nicht zu einem Battle.'; end if;
  else d := soc.my_duo(u); if d.id is null then raise exception 'Dafür brauchst du ein Duo.'; end if; o := case when d.a = u then d.b else d.a end; if t is null or t not in ('weight','reps','record','award','goal','count','next','comeback','joint','date','birthday','anniversary') then raise exception 'Bitte wähl eine Bedingung.'; end if; end if;
  if (t = 'weight' and (c->>'ex' is null or coalesce(soc.num(c->>'kg'), 0) <= 0)) or (t = 'reps' and (c->>'ex' is null or coalesce(soc.num(c->>'reps'), 0) < 1)) or (t in ('count','points') and coalesce(soc.num(c->>'n'), 0) < 1) or (t = 'comeback' and coalesce(soc.num(c->>'days'), 0) < 3) or (t in ('date','birthday') and c->>'date' is null) then raise exception 'Bei der Bedingung fehlt noch eine Angabe.'; end if;
  if t = 'goal' and not exists (select 1 from soc.goals g where g.id = (c->>'goal')::uuid and g.duo = d.id and g.done_at is null) then raise exception 'Dieses Ziel gibt es nicht mehr.'; end if;
  if t = 'anniversary' then dt := (d.since at time zone 'Europe/Vienna')::date; while dt <= now()::date loop dt := (dt + interval '1 year')::date; end loop; c := c || jsonb_build_object('date', dt); end if;
  if pg_column_size(p->'body') > 20000 then raise exception 'Der Text ist zu lang.'; end if;
  if k in ('photo','audio','video') and (p->>'media' is null or p->>'media' not like u::text || '/' || i::text || '/%' or not exists (select 1 from storage.objects x where x.bucket_id = 'for-you' and x.name = p->>'media')) then raise exception 'Die Datei fehlt noch.'; end if;
  if old.id is null and (select count(*) from soc.notes where from_user = u) >= 500 then raise exception 'Mehr als 500 Nachrichten gehen nicht.'; end if;
  insert into soc.notes (id, from_user, to_user, duo, battle, kind, body, media, media_type, cond, vis, hide_cond) values (i, u, o, d.id, b.id, k, coalesce(p->'body', '{}'), case when k in ('photo','audio','video') then p->>'media' end, soc.txt(p->>'mediaType', 60), c, p->>'vis', coalesce((p->>'hide')::boolean, false))
  on conflict (id) do update set kind = excluded.kind, body = excluded.body, media = excluded.media, media_type = excluded.media_type, cond = excluded.cond, vis = excluded.vis, hide_cond = excluded.hide_cond, edited_at = now(), created_at = case when soc.notes.cond = excluded.cond then soc.notes.created_at else now() end;
  return soc.state(u); end $$;
create function public.note_open(p_id uuid) returns jsonb language plpgsql security definer set search_path = '' as $$ declare u uuid := soc.me(); begin update soc.notes set opened_at = coalesce(opened_at, now()) where id = p_id and to_user = u and unlocked_at is not null; return soc.state(u); end $$;
/** Absender: zurückziehen oder für beide löschen. Empfänger: aus dem eigenen Archiv entfernen, nur nach der Freischaltung. */
create function public.note_delete(p_id uuid) returns jsonb language plpgsql security definer set search_path = '' as $$ declare u uuid := soc.me(); begin delete from soc.notes where id = p_id and from_user = u; update soc.notes set gone_to = true where id = p_id and to_user = u and (unlocked_at is not null or vis = 'sealed'); return soc.state(u); end $$;

/* Geschützter Medienspeicher */
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('for-you', 'for-you', false, 31457280, array['image/jpeg','audio/mp4','audio/webm','audio/mpeg','audio/ogg','audio/aac','audio/x-m4a','video/mp4','video/quicktime','video/webm']) on conflict (id) do nothing;
create function public.media_room() returns boolean language sql stable security definer set search_path = '' as $$ select coalesce(sum(soc.num(o.metadata->>'size')), 0) < 209715200 from storage.objects o where o.bucket_id = 'for-you' and split_part(o.name, '/', 1) = auth.uid()::text $$;
create function public.note_media_ok(p_name text) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from soc.notes n where n.media = p_name and n.to_user = auth.uid() and n.unlocked_at is not null and not n.gone_to) $$;
create policy "for you: hochladen" on storage.objects for insert to authenticated with check (bucket_id = 'for-you' and split_part(name, '/', 1) = (select auth.uid())::text and public.media_room());
create policy "for you: lesen" on storage.objects for select to authenticated using (bucket_id = 'for-you' and (split_part(name, '/', 1) = (select auth.uid())::text or public.note_media_ok(name)));
create policy "for you: löschen" on storage.objects for delete to authenticated using (bucket_id = 'for-you' and split_part(name, '/', 1) = (select auth.uid())::text);

/* Benachrichtigungen aufs Gerät */
create function public.push_save(p jsonb) returns void language plpgsql security definer set search_path = '' as $$ declare u uuid := soc.me(); begin if p->>'endpoint' !~ '^https://' then raise exception 'Ungültige Adresse.'; end if; insert into soc.push_subs (endpoint, user_id, p256dh, auth) values (left(p->>'endpoint', 800), u, p->>'p256dh', p->>'auth') on conflict (endpoint) do update set user_id = u, p256dh = excluded.p256dh, auth = excluded.auth; end $$;
create function public.push_drop() returns void language plpgsql security definer set search_path = '' as $$ begin delete from soc.push_subs where user_id = soc.me(); end $$;
create function public.push_take() returns jsonb language sql security definer set search_path = '' as $$ with x as (delete from soc.notices returning user_id, body, url, at) select coalesce(jsonb_agg(jsonb_build_object('body', x.body, 'url', x.url, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]') from x join soc.push_subs s using (user_id) where x.at > now() - interval '1 hour' $$;
create function public.push_gone(p_endpoint text) returns void language sql security definer set search_path = '' as $$ delete from soc.push_subs where endpoint = p_endpoint $$;
create function public.push_keys(p jsonb default null) returns jsonb language plpgsql security definer set search_path = '' as $$ begin if p is not null then insert into soc.keys values ('vapid', p) on conflict do nothing; end if; return (select value from soc.keys where id = 'vapid'); end $$;

/* Rechte: Standardmäßig darf niemand etwas, danach gezielt freigeben */
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname ~ '^(social|duo|goal|live|battle|note|media|push)_' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname in ('push_take','push_gone','push_keys') then execute format('grant execute on function %s to service_role', f.sig); else execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop; end $$;
revoke all on all functions in schema soc from public, anon, authenticated;
