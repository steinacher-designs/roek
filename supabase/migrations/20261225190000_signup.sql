-- Bremse für neue Konten: nur Prüfwerte, nur für die Backend-Funktion erreichbar.
create table if not exists public.signup_log (
  id         bigint generated always as identity primary key,
  ip         text not null,
  created_at timestamptz not null default now()
);
create index if not exists signup_log_at on public.signup_log (created_at);
alter table public.signup_log enable row level security;
revoke all on public.signup_log from anon, authenticated;
grant all on public.signup_log to service_role;
