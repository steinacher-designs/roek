-- RØK ADAPT: Freischaltungen, Tageswerte aus dem Garmin-Partnerprogramm, tägliche Erinnerung.
-- Berechnet wird nur auf dem Gerät. Der Server kennt weder Bereitschaft noch Vorschläge.
insert into adm.flags (key, on_, mode) values ('adapt', true, 'all'), ('adaptstrava', false, 'all') on conflict do nothing;
create table public.incoming_health (user_id uuid not null references auth.users (id) on delete cascade, key text not null check (key in ('sleep','score','hrv','rhr','stress','bb','steps')), date date not null, value numeric not null, at timestamptz not null default now(), primary key (user_id, key, date));
create table public.reminders (user_id uuid primary key references auth.users (id) on delete cascade, at time not null, tz text not null, last date);
alter table public.incoming_health enable row level security; alter table public.reminders enable row level security;
revoke all on public.incoming_health, public.reminders from anon, authenticated; grant select, insert, update, delete on public.incoming_health to service_role;

create function public.remind_set(p_time text, p_tz text) returns void language plpgsql security definer set search_path = '' as $$ declare u uuid := auth.uid(); begin
  if u is null then raise exception 'Bitte melde dich zuerst an.'; end if; if p_time is null then delete from public.reminders where user_id = u; return; end if;
  if p_time !~ '^([01]\d|2[0-3]):[0-5]\d$' or not exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz) then raise exception 'Die Uhrzeit ist ungültig.'; end if;
  insert into public.reminders (user_id, at, tz) values (u, p_time::time, p_tz) on conflict (user_id) do update set at = excluded.at, tz = excluded.tz, last = null; end $$;
revoke all on function public.remind_set(text, text) from public, anon; grant execute on function public.remind_set(text, text) to authenticated;
create function public.push_cron(p_key text) returns boolean language sql stable security definer set search_path = '' as $$ select length(p_key) > 20 and exists (select 1 from soc.keys where id = 'cron' and value #>> '{}' = p_key) $$;
revoke all on function public.push_cron(text) from public, anon, authenticated; grant execute on function public.push_cron(text) to service_role;
insert into soc.keys (id, value) values ('cron', to_jsonb(gen_random_uuid()::text || gen_random_uuid()::text)) on conflict do nothing;
-- Fällige Erinnerungen vormerken, höchstens eine je Tag und Person. Der Text enthält keine Gesundheitsdaten.
create function adm.remind() returns int language plpgsql set search_path = '' as $$ declare r record; n int := 0; l timestamp; begin
  delete from public.incoming_health where at < now() - interval '60 days';
  for r in select * from public.reminders loop l := now() at time zone r.tz;
    if l::time >= r.at and l::time < r.at + interval '30 minutes' and r.last is distinct from l::date then update public.reminders set last = l::date where user_id = r.user_id; perform soc.tell(r.user_id, 'Kurzer Check-in für heute?', '#/adapt'); n := n + 1; end if; end loop; return n; end $$;
-- Alle fünf Minuten nachsehen und nur dann die Zustellung anstoßen, wenn etwas fällig ist
create function adm.tick(p_url text) returns void language plpgsql set search_path = '' as $$ begin
  if adm.remind() > 0 then perform net.http_post(url := p_url, headers := '{"content-type":"application/json"}'::jsonb, body := jsonb_build_object('action', 'cron', 'key', (select value #>> '{}' from soc.keys where id = 'cron'))); end if; end $$;
revoke all on all functions in schema adm from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_cron; create extension if not exists pg_net;
    perform cron.schedule('roek-tick', '*/5 * * * *', $c$select adm.tick('https://enbefixlrmccsfiikbth.supabase.co/functions/v1/push')$c$);
  end if; end $$;
