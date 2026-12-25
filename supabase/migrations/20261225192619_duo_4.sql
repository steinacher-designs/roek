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
create function public.push_take() returns jsonb language sql security definer set search_path = '' as $$ with x as (delete from soc.notices where id > 0 returning user_id, body, url, at) select coalesce(jsonb_agg(jsonb_build_object('body', x.body, 'url', x.url, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]') from x join soc.push_subs s using (user_id) where x.at > now() - interval '1 hour' $$;
create function public.push_gone(p_endpoint text) returns void language sql security definer set search_path = '' as $$ delete from soc.push_subs where endpoint = p_endpoint $$;
create function public.push_keys(p jsonb default null) returns jsonb language plpgsql security definer set search_path = '' as $$ begin if p is not null then insert into soc.keys values ('vapid', p) on conflict do nothing; end if; return (select value from soc.keys where id = 'vapid'); end $$;

/* Rechte: Standardmäßig darf niemand etwas, danach gezielt freigeben */
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname ~ '^(social|duo|goal|live|battle|note|media|push)_' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname in ('push_take','push_gone','push_keys') then execute format('grant execute on function %s to service_role', f.sig); else execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop; end $$;
revoke all on all functions in schema soc from public, anon, authenticated;
