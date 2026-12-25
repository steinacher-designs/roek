-- Benachrichtigungen der Anbieter. Gespeichert werden nur Kennung und Art des Ereignisses, keine Trainingsdaten.
create table if not exists public.provider_events (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  provider   text not null check (provider in ('strava','garmin_partner')),
  kind       text not null check (kind in ('create','update','delete','revoked')),
  object_id  text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists provider_events_user on public.provider_events (user_id, provider, id);
alter table public.provider_events enable row level security;
-- Bewusst keine Policies: nur die Service-Rolle darf lesen und schreiben.
revoke all on public.provider_events from anon, authenticated;
grant all on public.provider_events to service_role;

-- Strava-Daten dürfen höchstens sieben Tage und nur auf dem Gerät des Nutzers liegen. Frühere Kopien entfernen.
delete from public.records where tbl in ('activities','tracks') and id like 'strava:%';

-- Der Scanner arbeitet ausschließlich auf dem Gerät. Zähler der früheren Online-Erkennung entfernen.
drop function if exists public.use_scan_pages(uuid, integer, integer);
drop table if exists public.scan_usage;
