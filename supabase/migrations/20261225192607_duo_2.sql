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
