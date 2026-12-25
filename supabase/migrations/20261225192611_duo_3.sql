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
