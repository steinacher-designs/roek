-- RØK: optionale Cloud. Lokal bleibt die App ohne diese Datenbank voll nutzbar.

create sequence if not exists public.records_seq;

create table if not exists public.records (
  user_id   uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tbl       text not null check (tbl in ('settings','exercises','templates','warmups','percents','sessions','activities','tracks','plan','recurring','weekGoals','breaks','benchmarks','awards','body','locations','scans')),
  id        text not null check (length(id) between 1 and 200),
  data      jsonb,
  deleted   boolean not null default false,
  client_at bigint not null,
  seq       bigint not null default nextval('public.records_seq'),
  primary key (user_id, tbl, id)
);
create index if not exists records_pull on public.records (user_id, seq);

alter table public.records enable row level security;
create policy "eigene Daten lesen"   on public.records for select to authenticated using ((select auth.uid()) = user_id);
create policy "eigene Daten anlegen" on public.records for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "eigene Daten ändern"  on public.records for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "eigene Daten löschen" on public.records for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.records from anon;
grant select, insert, update, delete on public.records to authenticated;
grant usage on sequence public.records_seq to authenticated;

-- Schreiben im Paket. Nur die jüngere Änderung gewinnt, ältere werden verworfen.
create or replace function public.push_records(rows jsonb) returns integer
language plpgsql security invoker set search_path = '' as $$
declare n integer;
begin
  if jsonb_array_length(rows) > 500 then raise exception 'Zu viele Datensätze auf einmal'; end if;
  insert into public.records as r (user_id, tbl, id, data, deleted, client_at)
  select (select auth.uid()), x.tbl, x.id, x.data, coalesce(x.deleted, false),
         least(x.client_at, (extract(epoch from now()) * 1000)::bigint + 300000)
  from jsonb_to_recordset(rows) as x(tbl text, id text, data jsonb, deleted boolean, client_at bigint)
  on conflict (user_id, tbl, id) do update
    set data = excluded.data, deleted = excluded.deleted, client_at = excluded.client_at, seq = nextval('public.records_seq')
    where excluded.client_at > r.client_at;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.push_records(jsonb) from public, anon;
grant execute on function public.push_records(jsonb) to authenticated;

-- Zugangsdaten externer Dienste: verschlüsselt, ausschließlich für Backend-Funktionen lesbar.
create table if not exists public.external_tokens (
  user_id     uuid not null references auth.users (id) on delete cascade,
  provider    text not null check (provider in ('strava','garmin','garmin_partner')),
  external_id text,
  secret      text not null,
  expires_at  timestamptz,
  updated_at  timestamptz not null default now(),
  primary key (user_id, provider)
);
create index if not exists external_tokens_ext on public.external_tokens (provider, external_id);
create table if not exists public.oauth_states (
  state      text primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  verifier   text,
  created_at timestamptz not null default now()
);
create table if not exists public.incoming_activities (
  user_id    uuid not null references auth.users (id) on delete cascade,
  id         text not null,
  data       jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);
create table if not exists public.scan_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null default current_date,
  pages   integer not null default 0,
  primary key (user_id, day)
);
alter table public.external_tokens     enable row level security;
alter table public.oauth_states        enable row level security;
alter table public.incoming_activities enable row level security;
alter table public.scan_usage          enable row level security;
-- Bewusst keine Policies: Browser haben keinen Zugriff, nur die Service-Rolle.
revoke all on public.external_tokens, public.oauth_states, public.incoming_activities, public.scan_usage from anon, authenticated;
grant all on public.external_tokens, public.oauth_states, public.incoming_activities, public.scan_usage to service_role;

-- Seitenkontingent in einem Schritt prüfen und buchen
create or replace function public.use_scan_pages(uid uuid, n integer, max_pages integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare ok boolean;
begin
  if n < 1 or n > max_pages then return false; end if;
  insert into public.scan_usage as u (user_id, pages) values (uid, n)
  on conflict (user_id, day) do update set pages = u.pages + excluded.pages where u.pages + excluded.pages <= max_pages
  returning true into ok;
  return coalesce(ok, false);
end $$;
revoke all on function public.use_scan_pages(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.use_scan_pages(uuid, integer, integer) to service_role;
