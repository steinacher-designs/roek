-- RØK ADMIN, Teil 1: Tabellen, Rollen und alles, was die App selbst aufruft.
-- Das Schema adm ist für Browser unerreichbar. Die App nutzt nur die Funktionen app_*, der Admin nur die Backend-Funktion.
create schema if not exists adm; revoke all on schema adm from public, anon, authenticated;
create table adm.roles (user_id uuid primary key references auth.users (id) on delete cascade, role text not null check (role in ('owner','admin','support','viewer')), by_user uuid, at timestamptz not null default now());
create table adm.accounts (user_id uuid primary key references auth.users (id) on delete cascade, v text, seen_at timestamptz, beta boolean not null default false, ext text[]);
create table adm.audit (id bigint generated always as identity primary key, at timestamptz not null default now(), actor uuid, actor_mail text not null default '', action text not null, target text not null default '', detail jsonb not null default '{}');
create table adm.rate (k text not null, at timestamptz not null default now()); create index on adm.rate (k, at);
create table adm.conf (id text primary key, value jsonb not null);
insert into adm.conf values ('retention', '{"events":395,"errors":90,"feedback":730,"audit":730}'), ('maintenance', '{"on":false,"text":""}'), ('salt', to_jsonb(gen_random_uuid()::text)), ('content', '0');
create table adm.devices (id uuid primary key, first_at timestamptz not null default now(), last_at timestamptz not null default now(), v text, pwa boolean, dev text, os text, browser text);
create table adm.events (id uuid primary key, dev uuid not null references adm.devices (id) on delete cascade, name text not null, at timestamptz not null, ld date not null, lh smallint not null check (lh between 0 and 23), v text, p jsonb not null default '{}');
create index on adm.events (name, at); create index on adm.events (at); create index on adm.events (dev, ld);
create table adm.errors (hash text, v text, day date, kind text not null, msg text not null, place text not null default '', n int not null default 1, last_at timestamptz not null default now(), primary key (hash, v, day));
create table adm.feedback (
  id uuid primary key, no bigint generated always as identity, key uuid not null, user_id uuid references auth.users (id) on delete set null, kind text not null check (kind in ('bug','better','wish','general','rating')), rating smallint check (rating between 1 and 5),
  title text not null default '', body text not null default '', contact text not null default '', tech jsonb, shot text, status text not null default 'new' check (status in ('new','read','doing','planned','done','declined')), prio smallint not null default 1 check (prio between 0 and 3),
  archived boolean not null default false, merged uuid references adm.feedback (id) on delete set null, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on adm.feedback (created_at); create index on adm.feedback (merged); create index on adm.feedback (user_id);
create table adm.feedback_log (id bigint generated always as identity primary key, fb uuid not null references adm.feedback (id) on delete cascade, actor uuid, kind text not null check (kind in ('note','reply','status')), body text not null, at timestamptz not null default now()); create index on adm.feedback_log (fb);
create table adm.messages (
  id uuid primary key default gen_random_uuid(), kind text not null check (kind in ('info','update','poll','survey')), title text not null, body text not null default '', opts text[] not null default '{}', multi boolean not null default false,
  audience jsonb not null default '{"t":"all"}', banner boolean not null default true, status text not null default 'draft' check (status in ('draft','live','ended')), publish_at timestamptz, expires_at timestamptz, pushed int,
  fb uuid references adm.feedback (id) on delete cascade, by_user uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on adm.messages (status); create index on adm.messages (fb);
create table adm.votes (msg uuid references adm.messages (id) on delete cascade, voter uuid, choice int[] not null default '{}', body text not null default '', at timestamptz not null default now(), primary key (msg, voter));
create table adm.flags (key text primary key, on_ boolean not null default true, mode text not null default 'all' check (mode in ('all','accounts','beta','percent')), pct smallint not null default 100 check (pct between 0 and 100), users uuid[] not null default '{}', updated_at timestamptz not null default now());
insert into adm.flags (key, mode) values ('duo','all'),('battle','all'),('foryou','all'),('scanner','all'),('garmin','all'),('strava','all'),('recaps','all'),('signup','all'),('beta','beta');
create table adm.content (kind text check (kind in ('exercise','template','routine','move')), id text, data jsonb not null, live jsonb, live_ver int, ver int not null default 1, channel text not null default 'all' check (channel in ('all','beta')), withdrawn boolean not null default false, updated_at timestamptz not null default now(), primary key (kind, id));
create table adm.content_log (id bigint generated always as identity primary key, kind text not null, cid text not null, ver int not null, act text not null check (act in ('save','publish','withdraw')), data jsonb not null, actor uuid, at timestamptz not null default now()); create index on adm.content_log (kind, cid);
do $$ declare t record; begin for t in select tablename from pg_tables where schemaname = 'adm' loop execute format('alter table adm.%I enable row level security', t.tablename); end loop; end $$;

-- Protokoll: Einträge lassen sich nicht ändern, nur nach Ablauf der Frist entfernen
create function adm.keep() returns trigger language plpgsql set search_path = '' as $$ begin if tg_op = 'DELETE' and old.at < now() - interval '90 days' then return old; end if; raise exception 'Das Protokoll ist unveränderlich.'; end $$;
create trigger audit_keep before update or delete on adm.audit for each row execute function adm.keep();

-- Einmalig im SQL-Editor von Supabase: select adm.make_owner('mail@adresse'); Danach nur noch über die Rollenverwaltung.
create function adm.make_owner(p_mail text) returns text language plpgsql set search_path = '' as $$ declare u uuid; begin
  if exists (select 1 from adm.roles where role = 'owner') then raise exception 'Es gibt bereits einen Eigentümer.'; end if;
  select id into u from auth.users where lower(email) = lower(btrim(p_mail)); if u is null then raise exception 'Zu dieser Adresse gibt es kein RØK-Konto.'; end if;
  insert into adm.roles (user_id, role) values (u, 'owner') on conflict (user_id) do update set role = 'owner'; insert into adm.audit (actor, actor_mail, action, target) values (u, p_mail, 'owner.setup', u::text); return 'Eigentümer eingerichtet.'; end $$;
-- Handy verloren: select adm.reset_mfa('mail@adresse'); entfernt den zweiten Faktor und alle Sitzungen dieses Kontos.
create function adm.reset_mfa(p_mail text) returns text language plpgsql set search_path = '' as $$ declare u uuid; begin
  select id into u from auth.users where lower(email) = lower(btrim(p_mail)); if u is null then raise exception 'Kein Konto gefunden.'; end if;
  delete from auth.mfa_factors where user_id = u; delete from auth.sessions where user_id = u; insert into adm.audit (actor_mail, action, target) values ('SQL-Editor', 'mfa.reset', u::text); return 'Zweiter Faktor entfernt.'; end $$;

create function adm.lvl(u uuid) returns int language sql stable set search_path = '' as $$ select coalesce((select case r.role when 'owner' then 4 when 'admin' then 3 when 'support' then 2 else 1 end from adm.roles r where r.user_id = u), 0) $$;
create function adm.ip() returns text language sql stable set search_path = '' as $$ select md5((select value #>> '{}' from adm.conf where id = 'salt') || current_date || coalesce(btrim(split_part(nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-forwarded-for', ',', 1)), '')) $$;
-- Bremse: höchstens n Aufrufe je Schlüssel im Zeitraum
create function adm.brake(p_k text, p_n int, p_t interval) returns void language plpgsql set search_path = '' as $$ begin
  if (select count(*) from adm.rate r where r.k = p_k and r.at > now() - p_t) >= p_n then raise exception 'Zu viele Anfragen. Bitte versuche es später noch einmal.'; end if; insert into adm.rate (k) values (p_k); if random() < 0.02 then delete from adm.rate where at < now() - interval '1 day'; end if; end $$;
create function adm.cut(t text, n int) returns text language sql immutable set search_path = '' as $$ select left(btrim(coalesce(t, '')), n) $$;
create function adm.is_beta(u uuid) returns boolean language sql stable set search_path = '' as $$ select coalesce((select a.beta from adm.accounts a where a.user_id = u), false) $$;
-- true, false oder null. null: Prozentgruppe ohne Konto, dann entscheidet das Gerät selbst mit einer lokalen Zufallszahl.
create function adm.flag(p_key text, u uuid) returns boolean language sql stable set search_path = '' as $$
  select coalesce((select case when not f.on_ then false when f.mode = 'all' then true when f.mode = 'beta' then adm.is_beta(u) when f.mode = 'accounts' then u = any (f.users) when u is null then null else ('x' || substr(md5(p_key || u::text), 1, 7))::bit(28)::int % 100 < f.pct end from adm.flags f where f.key = p_key), case when exists (select 1 from adm.flags f where f.key = p_key) then null else true end) $$;
create function public.flag_on(p_key text, p_user uuid default null) returns boolean language sql stable security definer set search_path = '' as $$ select coalesce(adm.flag(p_key, p_user), false) $$;
-- Freischaltungen gelten auch dann, wenn jemand die App umgeht
create function adm.gate() returns trigger language plpgsql security definer set search_path = '' as $$ declare k text := tg_argv[0]; r jsonb := to_jsonb(new); u uuid := coalesce(auth.uid(), (r->>'user_id')::uuid); begin
  if k = 'invite' then k := r->>'kind'; elsif k = 'token' then k := replace(r->>'provider', '_partner', ''); end if;
  if coalesce(adm.flag(k, u), false) is false then raise exception 'Diese Funktion ist gerade nicht verfügbar.'; end if; return new; end $$;
create trigger gate before insert on soc.invites for each row execute function adm.gate('invite'); create trigger gate before insert on soc.lives for each row execute function adm.gate('duo'); create trigger gate before insert on soc.battles for each row execute function adm.gate('battle'); create trigger gate before insert on soc.notes for each row execute function adm.gate('foryou');
create trigger gate before insert on public.external_tokens for each row execute function adm.gate('token');

create function adm.live_for(m adm.messages, u uuid, p_v text, p_key uuid) returns boolean language sql stable set search_path = '' as $$
  select m.status = 'live' and coalesce(m.publish_at, '-infinity') <= now() and coalesce(m.expires_at, 'infinity') > now() and case m.audience->>'t' when 'all' then true when 'accounts' then u is not null and m.audience->'ids' ? u::text when 'beta' then adm.is_beta(u) when 'versions' then m.audience->'versions' ? p_v when 'feedback' then exists (select 1 from adm.feedback f where f.id = m.fb and (f.key = p_key or f.user_id = u)) else false end $$;
-- Ein Aufruf beim Öffnen: Freischaltungen, Wartung, Nachrichten, Stand der Inhalte. Ohne Konto wird nichts gespeichert.
create function public.app_start(p jsonb default '{}') returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := auth.uid(); v text := adm.cut(p->>'v', 20); k uuid; begin
  perform adm.brake('start:' || adm.ip(), 240, interval '1 hour'); begin k := (p->>'key')::uuid; exception when others then k := null; end;
  if u is not null and exists (select 1 from auth.users where id = u) then insert into adm.accounts (user_id, v, seen_at, ext) values (u, v, now(), null) on conflict (user_id) do update set v = excluded.v, seen_at = now(); update adm.accounts set ext = case when jsonb_typeof(p->'ext') = 'array' then (select array_agg(e) from jsonb_array_elements_text(p->'ext') e where e in ('duo','battle','foryou','photos')) end where user_id = u; end if;
  return jsonb_build_object('flags', (select jsonb_object_agg(f.key, case when adm.flag(f.key, u) is null then case when f.mode = 'percent' then to_jsonb(f.pct) else 'false'::jsonb end else to_jsonb(adm.flag(f.key, u)) end) from adm.flags f),
    'maintenance', (select case when (value->>'on')::boolean then value->>'text' end from adm.conf where id = 'maintenance'), 'content', (select value from adm.conf where id = 'content'), 'beta', adm.is_beta(u),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'kind', m.kind, 'title', m.title, 'body', m.body, 'opts', m.opts, 'multi', m.multi, 'banner', m.banner, 'at', coalesce(m.publish_at, m.updated_at), 'fb', m.fb is not null) order by coalesce(m.publish_at, m.updated_at) desc), '[]') from (select * from adm.messages x where adm.live_for(x, u, v, k) order by coalesce(x.publish_at, x.updated_at) desc limit 30) m)); end $$;
create function public.app_content() returns jsonb language plpgsql security definer set search_path = '' as $$ declare u uuid := auth.uid(); b boolean := coalesce(adm.flag('beta', u), false); begin
  return jsonb_build_object('rev', (select value from adm.conf where id = 'content'), 'items', (select coalesce(jsonb_agg(jsonb_build_object('kind', c.kind, 'id', c.id, 'data', case when not c.withdrawn then c.live end)), '[]') from adm.content c where c.live is not null and (c.channel = 'all' or b))); end $$;
create function public.app_events(p jsonb) returns int language plpgsql security definer set search_path = '' as $$
declare d uuid := (p->'dev'->>'id')::uuid; n int := 0; x jsonb := p->'dev'; begin
  if d is null or pg_column_size(p) > 200000 or jsonb_array_length(coalesce(p->'events', '[]')) > 200 or jsonb_array_length(coalesce(p->'errors', '[]')) > 20 then raise exception 'Ungültige Daten.'; end if;
  perform adm.brake('ev:' || adm.ip(), 120, interval '1 hour');
  if coalesce((p->>'stats')::boolean, false) then
    insert into adm.devices (id, v, pwa, dev, os, browser) values (d, adm.cut(x->>'v', 20), (x->>'pwa')::boolean, case when x->>'dev' in ('phone','tablet','desktop') then x->>'dev' end, case when x->>'os' in ('iOS','Android','macOS','Windows','Linux') then x->>'os' else 'andere' end, case when x->>'browser' in ('Safari','Chrome','Firefox','Edge','Samsung') then x->>'browser' else 'andere' end)
      on conflict (id) do update set last_at = now(), v = excluded.v, pwa = excluded.pwa, dev = excluded.dev, os = excluded.os, browser = excluded.browser;
    insert into adm.events (id, dev, name, at, ld, lh, v, p) select (e->>'id')::uuid, d, e->>'n', least((e->>'at')::timestamptz, now()), (e->>'ld')::date, (e->>'lh')::smallint, adm.cut(e->>'v', 20),
      jsonb_strip_nulls(jsonb_build_object('min', case when jsonb_typeof(e->'p'->'min') = 'number' then least(600, greatest(0, (e->'p'->>'min')::numeric)) end, 'sport', case when e->'p'->>'sport' in ('strength','run','ride','other') then e->'p'->>'sport' end, 'tpl', case when e->'p'->>'tpl' ~ '^(tpl|rt|c)-[a-z0-9-]{1,40}$' or e->'p'->>'tpl' = 'own' then e->'p'->>'tpl' end))
      from jsonb_array_elements(coalesce(p->'events', '[]')) e where e->>'n' in ('app_open','signup','onboarding','training_start','training_done','training_abort','template_used','scanner','duo_on','battle_start','foryou_used','recap_view','garmin_on','strava_on','feedback_sent','sync_failed') and (e->>'at')::timestamptz > now() - interval '60 days' on conflict (id) do nothing; get diagnostics n = row_count;
  end if;
  if coalesce((p->>'reports')::boolean, false) then insert into adm.errors (hash, v, day, kind, msg, place, n) select md5(q.kind || q.msg || q.place), q.v, current_date, q.kind, q.msg, q.place, sum(q.n) from (select case when e->>'kind' = 'sync' then 'sync' else 'app' end as kind, adm.cut(e->>'msg', 200) as msg, adm.cut(e->>'place', 120) as place, adm.cut(e->>'v', 20) as v, least(100, greatest(1, (e->>'c')::int)) as n from jsonb_array_elements(coalesce(p->'errors', '[]')) e) q where q.msg <> '' group by q.kind, q.msg, q.place, q.v on conflict (hash, v, day) do update set n = adm.errors.n + excluded.n, last_at = now(); end if;
  if random() < 0.02 then perform adm.clean(); end if; return n; end $$;
create function public.app_forget(p_dev uuid) returns void language sql security definer set search_path = '' as $$ delete from adm.devices where id = p_dev $$;
create function public.app_vote(p jsonb) returns void language plpgsql security definer set search_path = '' as $$ declare u uuid := auth.uid(); m adm.messages; k uuid := (p->>'voter')::uuid; c int[]; begin
  perform adm.brake('vote:' || adm.ip(), 60, interval '1 hour'); select * into m from adm.messages where id = (p->>'id')::uuid; if m.id is null or m.kind not in ('poll','survey') or not adm.live_for(m, u, p->>'v', (p->>'key')::uuid) then raise exception 'Diese Umfrage ist beendet.'; end if;
  select coalesce(array_agg(distinct x::int order by x::int), '{}') into c from jsonb_array_elements_text(coalesce(p->'choice', '[]')) x where x ~ '^\d{1,2}$' and x::int < coalesce(array_length(m.opts, 1), 0); if m.kind = 'poll' and (array_length(c, 1) is null or (not m.multi and array_length(c, 1) > 1)) then raise exception 'Bitte wähle eine Antwort.'; end if; if m.kind = 'survey' and adm.cut(p->>'body', 1000) = '' then raise exception 'Bitte schreib eine Antwort.'; end if;
  insert into adm.votes (msg, voter, choice, body) values (m.id, k, c, case when m.kind = 'survey' then adm.cut(p->>'body', 1000) else '' end) on conflict (msg, voter) do update set choice = excluded.choice, body = excluded.body, at = now(); end $$;
create function adm.clean() returns void language plpgsql set search_path = '' as $$ declare c jsonb := (select value from adm.conf where id = 'retention'); begin
  delete from adm.events where at < now() - make_interval(days => (c->>'events')::int); delete from adm.devices where last_at < now() - make_interval(days => (c->>'events')::int); delete from adm.errors where day < current_date - (c->>'errors')::int; delete from adm.audit where at < now() - make_interval(days => greatest(90, (c->>'audit')::int)); delete from adm.rate where at < now() - interval '1 day'; end $$;
-- Nur für die Backend-Funktion „feedback“
create function public.feedback_add(p jsonb, p_user uuid, p_ip text) returns bigint language plpgsql security definer set search_path = '' as $$ declare r bigint; begin
  perform adm.brake('fb:' || md5((select value #>> '{}' from adm.conf where id = 'salt') || p_ip), 5, interval '1 hour'); perform adm.brake('fb', 200, interval '1 day');
  insert into adm.feedback (id, key, user_id, kind, rating, title, body, contact, tech, shot) values ((p->>'id')::uuid, (p->>'key')::uuid, p_user, p->>'kind', case when p->>'kind' = 'rating' then (p->>'rating')::smallint end, adm.cut(p->>'title', 120), adm.cut(p->>'body', 4000), adm.cut(p->>'contact', 160), case when jsonb_typeof(p->'tech') = 'object' then (select jsonb_object_agg(k, adm.cut(p->'tech'->>k, 60)) from unnest(array['v','os','browser','dev','pwa']) k where p->'tech' ? k) end, p->>'shot') on conflict (id) do nothing returning no into r; return r; end $$;
do $$ declare f record; begin for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and (p.proname ~ '^app_' or p.proname in ('flag_on','feedback_add')) loop
  execute format('revoke all on function %s from public, anon, authenticated', f.sig); if f.proname ~ '^app_' then execute format('grant execute on function %s to anon, authenticated', f.sig); else execute format('grant execute on function %s to service_role', f.sig); end if; end loop; end $$;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('feedback', 'feedback', false, 2097152, array['image/jpeg']) on conflict (id) do nothing;
revoke all on all functions in schema adm from public, anon, authenticated;
