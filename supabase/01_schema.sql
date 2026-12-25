-- Schätzflug: alles liegt im eigenen Schema "schaetzflug", das die API nicht nach außen gibt.
-- Einziger Zugang von außen ist die Funktion public.schaetzflug(jsonb).
create schema if not exists schaetzflug;
revoke all on schema schaetzflug from public;

create table schaetzflug.questions (
  id text primary key, ord int not null, cat text not null, q text not null, a numeric not null check (a >= 0),
  u text not null default '', i text not null default '', year boolean not null default false, active boolean not null default true,
  img text not null default '', credit text not null default '',
  de_only boolean not null default false -- nur auf Deutsch sinnvoll (Wortspiele, deutsches Fernsehen)
);
create table schaetzflug.rooms (
  pin text primary key, token uuid not null default gen_random_uuid(), club uuid,
  phase text not null default 'lobby', round int not null default 0, v bigint not null default 1,
  since timestamptz not null default clock_timestamp(), duration int not null default 0,
  settings jsonb not null default '{"rounds":7,"seconds":30,"cats":[]}', custom jsonb not null default '[]',
  seen text[] not null default '{}', list jsonb not null default '[]', results jsonb, wins jsonb not null default '[]',
  created_at timestamptz not null default now(), touched_at timestamptz not null default now()
);
create table schaetzflug.players (
  id text primary key default substr(gen_random_uuid()::text, 1, 8), pin text not null references schaetzflug.rooms on delete cascade,
  token uuid not null default gen_random_uuid(), name text not null, av jsonb not null,
  score int not null default 0, prev int not null default 0, guess numeric, ms int,
  seen_at timestamptz not null default clock_timestamp(), joined_at timestamptz not null default clock_timestamp()
);
create index players_pin on schaetzflug.players (pin);
create unique index players_name on schaetzflug.players (pin, lower(name));
create table schaetzflug.games (
  id bigint generated always as identity primary key, club uuid, finished_at timestamptz not null default now(), result jsonb not null
);
create index games_club on schaetzflug.games (club);
-- Alleine spielen: Ein Flug hat sieben feste Fragen, jede Person fliegt ihn für sich. Der Code im Link führt zu denselben Fragen.
create table schaetzflug.flights (code text primary key, list jsonb not null, created_at timestamptz not null default now());
create table schaetzflug.runs (
  id uuid primary key, flight text not null references schaetzflug.flights on delete cascade, name text not null, av jsonb not null,
  round int not null default 0, since timestamptz not null default clock_timestamp(), answers jsonb not null default '[]', score int not null default 0,
  created_at timestamptz not null default now(), finished_at timestamptz
);
create index runs_flight on schaetzflug.runs (flight);
create index runs_best on schaetzflug.runs (flight, score desc, finished_at) where finished_at is not null;
create index runs_score on schaetzflug.runs (score) where finished_at is not null;
create index flights_created on schaetzflug.flights (created_at);
alter table schaetzflug.flights enable row level security;
alter table schaetzflug.runs enable row level security;
alter table schaetzflug.questions enable row level security;
alter table schaetzflug.rooms enable row level security;
alter table schaetzflug.players enable row level security;
alter table schaetzflug.games enable row level security;

create function schaetzflug.clean(s text, n int) returns text language sql immutable set search_path = '' as $$
  select btrim(left(btrim(regexp_replace(coalesce(s, ''), '[[:cntrl:]<>[:space:]]+', ' ', 'g')), n))
$$;

create function schaetzflug.avatar(a jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_object_agg(k, case when a->>k ~ '^\d{1,2}$' and (a->>k)::int < n then (a->>k)::int else 0 end)
  from (values ('skin', 6), ('hair', 9), ('hairColor', 8), ('eyes', 8), ('face', 8), ('hat', 9), ('color', 12)) t(k, n)
$$;

-- Was alle sehen dürfen. Antwort und Tipps stehen erst ab der Auflösung drin.
create function schaetzflug.snapshot(r schaetzflug.rooms) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    't', 'state', 'v', r.v, 'pin', r.pin, 'phase', r.phase, 'round', r.round,
    'rounds', case when r.phase = 'lobby' then (r.settings->>'rounds')::int else jsonb_array_length(r.list) end,
    'sinceMs', greatest(0, round(extract(epoch from clock_timestamp() - r.since) * 1000)), 'duration', r.duration,
    'double', r.phase <> 'lobby' and r.round = jsonb_array_length(r.list) and r.round > 1,
    'q', case when r.phase = 'intro' then (r.list->(r.round - 1)) - 'a' - 'i' - 'o' - hide || jsonb_build_object('pick', (r.list->(r.round - 1)) ? 'o')
              when r.phase in ('question', 'board') then (r.list->(r.round - 1)) - 'a' - 'i' - hide
              when r.phase in ('reveal', 'final') then (r.list->(r.round - 1)) - hide end,
    'results', case when r.phase = 'reveal' then r.results end,
    'players', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'av', p.av, 'score', p.score, 'prev', p.prev,
        'on', p.seen_at > clock_timestamp() - interval '20 seconds', 'answered', p.guess is not null) order by p.joined_at, p.id)
      from schaetzflug.players p where p.pin = r.pin), '[]'),
    'settings', r.settings, 'customCount', jsonb_array_length(r.custom), 'wins', case when r.phase = 'lobby' then r.wins else '[]' end)
  -- In anderen Sprachen holt sich die Seite den Text über die Kennung.
  from (select case when coalesce(r.settings->>'lang', 'de') = 'de' then 'id' else '' end hide) h
$$;

create function schaetzflug.wins(c uuid) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', name, 'n', n) order by n desc, name), '[]') from (
    select w->>'name' name, count(*) n from schaetzflug.games g, jsonb_array_elements(g.result) w
    where g.club = c and (w->>'place')::int = 1 group by 1 order by 2 desc, 1 limit 5) t
$$;

-- Weihnachtsfragen kommen nur vom 1. bis 26. Dezember von selbst dran. In der Lobby kann man das Thema immer einschalten.
create function schaetzflug.topics(d date) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_agg(cat order by o) from (select cat, min(ord) o from schaetzflug.questions
    where active and (cat <> 'Weihnachten' or to_char(d, 'MMDD') between '1201' and '1226') group by cat) t
$$;

create function schaetzflug.apply_settings(r schaetzflug.rooms, s jsonb) returns schaetzflug.rooms language plpgsql stable set search_path = '' as $$
declare cats jsonb; allc jsonb;
begin
  select jsonb_agg(cat order by o) into allc from (select cat, min(ord) o from schaetzflug.questions where active group by cat) t;
  if s->>'rounds' in ('5', '7', '10', '15', '20') then r.settings := r.settings || jsonb_build_object('rounds', (s->>'rounds')::int); end if;
  if s->>'seconds' in ('20', '30', '45', '60') then r.settings := r.settings || jsonb_build_object('seconds', (s->>'seconds')::int); end if;
  if s->>'mode' in ('guess', 'mix', 'pick') then r.settings := r.settings || jsonb_build_object('mode', s->>'mode'); end if;
  if s->>'lang' ~ '^[a-z]{2}$' then r.settings := r.settings || jsonb_build_object('lang', s->>'lang'); end if;
  if jsonb_typeof(s->'cats') = 'array' then
    select coalesce(jsonb_agg(c), '[]') into cats from jsonb_array_elements(allc) c where s->'cats' @> jsonb_build_array(c);
    r.settings := r.settings || jsonb_build_object('cats', cats);
  end if;
  if jsonb_typeof(s->'custom') = 'array' then
    select coalesce(jsonb_agg(x), '[]') into r.custom from (
      select jsonb_build_object('id', 'own' || n, 'cat', 'Eigene Frage', 'q', schaetzflug.clean(c->>'q', 200), 'a', (c->>'a')::numeric,
        'u', schaetzflug.clean(c->>'u', 30), 'i', schaetzflug.clean(c->>'i', 240), 'year', coalesce(c->>'year', '') = 'true') x
      from jsonb_array_elements(s->'custom') with ordinality t(c, n)
      where n <= 40 and schaetzflug.clean(c->>'q', 200) <> '' and jsonb_typeof(c->'a') = 'number' and (c->>'a')::numeric between 0 and 1e15) y;
  end if;
  -- Ohne Themen und ohne eigene Fragen gäbe es nichts zu spielen.
  if jsonb_array_length(r.custom) = 0 and not exists (select 1 from schaetzflug.questions q where q.active and r.settings->'cats' ? q.cat and not (q.de_only and coalesce(r.settings->>'lang', 'de') <> 'de')) then
    r.settings := r.settings || jsonb_build_object('cats', schaetzflug.topics(current_date));
  end if;
  return r;
end $$;

-- Vier Antworten zum Antippen: die richtige und drei, die ähnlich aussehen. Wie viele darunter liegen, ist Zufall.
create function schaetzflug.choices(q jsonb) returns jsonb language plpgsql volatile set search_path = '' as $$
declare a numeric := trim_scale((q->>'a')::numeric); yr boolean := (q->>'year')::boolean; below int := floor(random() * 4); res numeric[]; v numeric; w numeric; dir int; failed int := 0; tries int := 0;
  now_y int := extract(year from now()); top numeric := case when yr then now_y when q->>'u' ~* '(%|prozent)' and a <= 100 then 100 else 1e15 end; unit numeric; gap numeric;
begin
  res := array[a]; gap := least(60, greatest(3, round((now_y - a) * 0.12)));
  unit := power(10::numeric, -scale(a));
  if scale(a) = 0 and a > 0 then
    while mod(a, unit * 10) = 0 loop unit := unit * 10; end loop;
    if unit >= 10 and a / unit < 10 then unit := unit / case when a / unit < 3 then 5 else 2 end; end if; -- 300 bekommt Nachbarn wie 250 und 400
  end if;
  while cardinality(res) < 4 loop
    dir := case when below > 0 then -1 else 1 end;
    if failed <> 0 then dir := failed; end if;
    v := case when dir < 0 then res[1] else res[cardinality(res)] end;
    w := case when yr then v + dir * greatest(1, round(gap * (0.6 + random()::numeric)))
              when scale(a) = 0 and a <= 10 then v + dir * (1 + floor(random() * 1.4)::int)
              when dir > 0 then round(v * (1.15 + 0.25 * random()::numeric) / unit) * unit
              else round(v / (1.15 + 0.25 * random()::numeric) / unit) * unit end;
    if w = v then w := v + dir * unit; end if;
    if w <= 0 or w > top then
      failed := -dir; tries := tries + 1; if tries > 9 then top := 1e18; end if; -- geht es in keine Richtung weiter, fällt die Obergrenze
      continue;
    end if;
    if dir < 0 then res := w || res; below := below - 1; else res := res || w; end if;
  end loop;
  return (select jsonb_agg(trim_scale(x) order by x) from unnest(res) x);
end $$;

-- Eigene Fragen kommen sicher dran, der Rest ist nach Themen gemischt und noch nicht gespielt.
create function schaetzflug.pick(r schaetzflug.rooms) returns schaetzflug.rooms language plpgsql volatile set search_path = '' as $$
declare n int := (r.settings->>'rounds')::int; own jsonb; need int; fresh int; foreign_lang boolean := coalesce(r.settings->>'lang', 'de') <> 'de'; rest jsonb; l jsonb; last_id text;
begin
  select coalesce(jsonb_agg(c), '[]') into own from (select c from jsonb_array_elements(r.custom) c order by random() limit n) t;
  need := n - jsonb_array_length(own);
  select count(*) into fresh from schaetzflug.questions q where q.active and not (foreign_lang and q.de_only) and r.settings->'cats' ? q.cat and q.id <> all (r.seen);
  if fresh < need then
    r.seen := array(select s from unnest(r.seen) s where s not in (select q.id from schaetzflug.questions q where r.settings->'cats' ? q.cat));
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'cat', cat, 'q', q, 'a', a, 'u', u, 'i', i, 'year', year, 'img', img, 'credit', credit)), '[]') into rest from (
    select t.* from (select q.*, row_number() over (partition by q.cat order by random()) rn, random() rnd from schaetzflug.questions q
      where q.active and not (foreign_lang and q.de_only) and r.settings->'cats' ? q.cat and q.id <> all (r.seen)) t order by rn, rnd limit need) x;
  l := own || rest;
  -- Das Finale ist nach Möglichkeit keine Jahreszahl, da liegen alle zu dicht beieinander.
  select c->>'id' into last_id from jsonb_array_elements(l) c where not (c->>'year')::boolean order by random() limit 1;
  select jsonb_agg(c order by (c->>'id' is not distinct from last_id)::int, random()) into r.list from jsonb_array_elements(l) c;
  -- Im Mix wechseln sich Schätzen und vier Antworten ab. Das Finale wird immer geschätzt.
  select jsonb_agg(case when r.settings->>'mode' = 'pick' or (r.settings->>'mode' = 'mix' and (jsonb_array_length(r.list) - o) % 2 = 1)
    then c || jsonb_build_object('o', schaetzflug.choices(c)) else c end order by o) into r.list from jsonb_array_elements(r.list) with ordinality t(c, o);
  return r;
end $$;

create function schaetzflug.enter(r schaetzflug.rooms, p text, ms int, at timestamptz default clock_timestamp()) returns schaetzflug.rooms language plpgsql set search_path = '' as $$
begin r.phase := p; r.duration := ms; r.since := at; r.v := r.v + 1; return r; end $$;

create function schaetzflug.next_round(r schaetzflug.rooms) returns schaetzflug.rooms language plpgsql set search_path = '' as $$
declare q jsonb;
begin
  r.round := r.round + 1; r.results := null; q := r.list->(r.round - 1);
  update schaetzflug.players set guess = null, ms = null, prev = score where pin = r.pin;
  if q->>'id' not like 'own%' then r.seen := r.seen || (q->>'id'); end if;
  -- Lesezeit, bevor die Uhr läuft.
  return schaetzflug.enter(r, 'intro', greatest(3600, 1800 + 60 * length(q->>'q')));
end $$;

-- Punkte: 1000 m minus Abstand in Prozent (bei Jahreszahlen 10 m je Jahr), minus 3 m je Sekunde, plus Bonus für eine Punktlandung.
create function schaetzflug.score(q jsonb, answers jsonb, dbl boolean) returns jsonb language sql immutable set search_path = '' as $$
  with a as (
    select x->>'id' id, (x->>'guess')::numeric guess, (x->>'ms')::int ms, (x->>'guess')::numeric - (q->>'a')::numeric diff,
      -- Zahlen: Es zählt das Verhältnis, doppelt so viel ist also genauso weit weg wie halb so viel.
      -- Jahre: 40 Jahre daneben gibt nichts mehr, bei alten Ereignissen ist mehr Luft (bis 200 Jahre).
      case when (q->>'year')::boolean then abs((x->>'guess')::numeric - (q->>'a')::numeric) / least(200, greatest(40, (2026 - (q->>'a')::numeric) / 2))
        else round(1 - coalesce(least((x->>'guess')::numeric, (q->>'a')::numeric) / nullif(greatest((x->>'guess')::numeric, (q->>'a')::numeric), 0), 1), 9) end e
    from jsonb_array_elements(answers) x
  ), b as (
    select a.*, rank() over (order by e) rank,
      case when diff = 0 or (not (q->>'year')::boolean and e <= 0.005) then 'exakt' when e <= 0.1 then 'landung' when e <= 0.4 then 'kurs' when e < 0.8 then 'abseits' else 'verflogen' end tier,
      round(1000 * greatest(0, 1 - e))::int climb
    from a
  ), c as (
    select b.*, least(climb, ms / 1000 * 3) slow,
      case when tier = 'exakt' then 200 else 0 end bonus
    from b
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'guess', guess, 'ms', ms, 'diff', diff, 'tier', tier, 'rank', rank, 'climb', climb, 'slow', slow, 'bonus', bonus,
    'points', (climb - slow + bonus) * case when dbl then 2 else 1 end) order by e, ms), '[]') from c
$$;

-- Vier Antworten: Nur richtig zählt. 1000 m, davon geht bis zur Hälfte für die Zeit ab.
create function schaetzflug.score_pick(q jsonb, answers jsonb, ms_max int, dbl boolean) returns jsonb language sql immutable set search_path = '' as $$
  with a as (
    select x->>'id' id, (x->>'guess')::numeric guess, (x->>'ms')::int ms, (x->>'guess')::numeric - (q->>'a')::numeric diff, (x->>'guess')::numeric = (q->>'a')::numeric ok from jsonb_array_elements(answers) x
  ), b as (
    select a.*, rank() over (order by ok desc, case when ok then ms end) rank from a
  ), c as (
    select b.*, case when ok then 1000 else 0 end climb, case when ok then round(500.0 * least(ms, ms_max) / greatest(ms_max, 1))::int else 0 end slow, 0 bonus from b
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'guess', guess, 'ms', ms, 'diff', diff, 'tier', case when ok then 'richtig' else 'falsch' end, 'rank', rank, 'climb', climb, 'slow', slow, 'bonus', bonus,
    'points', (climb - slow + bonus) * case when dbl then 2 else 1 end) order by rank, ms), '[]') from c
$$;

create function schaetzflug.reveal(r schaetzflug.rooms) returns schaetzflug.rooms language plpgsql set search_path = '' as $$
declare q jsonb := r.list->(r.round - 1); dbl boolean := r.round = jsonb_array_length(r.list) and r.round > 1; ans jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'guess', p.guess, 'ms', p.ms)), '[]') into ans from schaetzflug.players p where p.pin = r.pin and p.guess is not null;
  r.results := case when q ? 'o' then schaetzflug.score_pick(q, ans, r.duration, dbl) else schaetzflug.score(q, ans, dbl) end;
  update schaetzflug.players p set score = p.score + (x->>'points')::int from jsonb_array_elements(r.results) x where p.pin = r.pin and p.id = x->>'id';
  return schaetzflug.enter(r, 'reveal', 0);
end $$;

-- Abgelaufene Uhren weiterstellen. Das löst jeder Aufruf aus, es braucht keinen Dauerprozess.
create function schaetzflug.settle(r schaetzflug.rooms) returns schaetzflug.rooms language plpgsql set search_path = '' as $$
begin
  if r.phase = 'intro' and clock_timestamp() >= r.since + r.duration * interval '1 ms' then
    r := schaetzflug.enter(r, 'question', least((r.settings->>'seconds')::int, case when r.list->(r.round - 1) ? 'o' then 20 else 60 end) * 1000, -- Antippen geht schneller als Schätzen
      r.since + r.duration * interval '1 ms');
  end if;
  if r.phase = 'question' and (
    -- 0,4 s Luft, damit ein Tipp in letzter Sekunde noch ankommt
    clock_timestamp() >= r.since + (r.duration + 400) * interval '1 ms'
    -- oder alle haben getippt; wer sein Handy kurz gesperrt hat, bekommt seine Zeit
    or (exists (select 1 from schaetzflug.players p where p.pin = r.pin and p.guess is not null)
      and not exists (select 1 from schaetzflug.players p where p.pin = r.pin and p.guess is null and p.seen_at > r.since - interval '15 seconds')))
  then r := schaetzflug.reveal(r); end if;
  return r;
end $$;

create function schaetzflug.err(code text, txt text) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_array(jsonb_build_object('t', 'error', 'code', code, 'text', txt)) $$;

-- Alleine spielen. Der Schlüssel des Laufs (run) kommt vom Gerät, jede Nachricht darf doppelt ankommen.
create function schaetzflug.mates(c text, mine uuid) returns jsonb language sql stable set search_path = '' as $$
  with best as (select * from schaetzflug.runs where flight = c and finished_at is not null and name <> '' order by score desc, finished_at limit 20),
  t as (
    select id, name, av, score, finished_at, rank() over (order by score desc) place from best
    union all
    select u.id, u.name, u.av, u.score, u.finished_at, 1 + (select count(*) from schaetzflug.runs o where o.flight = c and o.finished_at is not null and o.name <> '' and o.score > u.score)
    from schaetzflug.runs u where u.id = mine and u.flight = c and u.finished_at is not null and u.id not in (select id from best))
  select coalesce(jsonb_agg(jsonb_build_object('name', name, 'av', av, 'score', score, 'place', place, 'me', id is not distinct from mine) order by place, finished_at), '[]') from t
$$;

-- Grober Filter für die weltweite Rangliste. Ziffern und Akzente werden vorher zu Buchstaben.
create function schaetzflug.rude(s text) returns boolean language sql immutable set search_path = '' as $$
  select regexp_replace(translate(lower(s), '013457@$!éèêáàâäíìóòôöúùûüç', 'oieastasieeeaaaaiioooouuuuc'), '[^a-z]', '', 'g')
    ~ 'nigg(er|a)|neger|hitler|siegheil|nazis?$|holocaust|fuck|fick|fotze|huren|nutte|wichs|arschl|schwuchtel|kanake|cunt|faggot|bitch|whore|slut|pussy|penis|vagina|porn|hijodep|mierda|pendejo|maricon|putain|salope|encule|connard|cazzo|stronz|vaffan|puttana|caralho|buceta|porra|viado|kkk'
$$;

create function schaetzflug.steps(o jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_agg(coalesce((o->>b::text)::int, 0) order by b) from generate_series(0, 18) b
$$;

create function schaetzflug.solo(m jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare
  -- Flug des Tages: für alle derselbe, Wechsel um Mitternacht UTC. T1 war am 25.12.2026.
  today int := (now() at time zone 'utc')::date - date '2026-12-24'; want text := case when m->>'code' = 'heute' then 'T' || today else m->>'code' end; daily boolean; dist jsonb;
  t text := m->>'t'; f schaetzflug.flights; u schaetzflug.runs; r schaetzflug.rooms; q jsonb; x jsonb; g numeric; n int; c int; dur int; ms int; dbl boolean; nm text; key uuid;
begin
  if t = 'soloInfo' then
    if want is distinct from 'T' || today and not exists (select from schaetzflug.flights where code = want) then return schaetzflug.err('flight', 'Diesen Flug gibt es nicht mehr. Starte einfach einen neuen.'); end if;
    return jsonb_build_array(jsonb_build_object('t', 'soloInfo', 'code', want, 'today', today, 'top', schaetzflug.mates(want, null)));
  end if;
  key := (m->>'run')::uuid;
  if key is null then return schaetzflug.err('bad', ''); end if;

  if t = 'soloStart' then
    select * into u from schaetzflug.runs where id = key;
    if not found then
      nm := schaetzflug.clean(m->>'name', 14); -- darf leer sein, gefragt wird erst im Flugbuch
      if schaetzflug.rude(nm) then nm := ''; end if;
      delete from schaetzflug.flights where created_at < now() - interval '90 days';
      if want is not null then
        select * into f from schaetzflug.flights where code = want;
        if not found and want = 'T' || today then
          r.settings := '{"rounds":7,"seconds":45,"cats":[],"mode":"mix","lang":"en"}'; r.custom := '[]';
          r := schaetzflug.apply_settings(r, '{"cats":[]}');
          r.seen := array(select q2->>'id' from schaetzflug.flights l, jsonb_array_elements(l.list) q2 where l.code ~ '^T[0-9]{1,6}$' and l.created_at > now() - interval '45 days');
          r := schaetzflug.pick(r);
          insert into schaetzflug.flights (code, list) values (want, r.list) on conflict do nothing;
          select * into f from schaetzflug.flights where code = want;
        end if;
        if f.code is null then return schaetzflug.err('flight', 'Diesen Flug gibt es nicht mehr. Starte einfach einen neuen.'); end if;
        if (select count(*) from schaetzflug.runs where flight = f.code) >= (case when f.code ~ '^T[0-9]{1,6}$' then 200000 else 5000 end) then return schaetzflug.err('busy', 'Gerade starten sehr viele Spiele. Versuch es in ein paar Minuten noch mal.'); end if;
      else
        if (select count(*) from schaetzflug.flights where created_at > now() - interval '1 hour') >= 2000 then return schaetzflug.err('busy', 'Gerade starten sehr viele Spiele. Versuch es in ein paar Minuten noch mal.'); end if;
        -- "en" lässt Fragen weg, die es nur auf Deutsch gibt: So kann jeder denselben Flug in seiner Sprache spielen.
        r.settings := '{"rounds":7,"seconds":45,"cats":[],"mode":"mix","lang":"en"}'; r.custom := '[]'; r.seen := '{}';
        r := schaetzflug.apply_settings(r, '{"cats":[]}');
        if jsonb_typeof(m->'seen') = 'array' then r.seen := array(select left(e, 12) from jsonb_array_elements_text(m->'seen') e limit 2000); end if;
        r := schaetzflug.pick(r);
        loop
          insert into schaetzflug.flights (code, list) values (substr(translate(encode(uuid_send(gen_random_uuid()), 'base64'), '+/=0O1lI', 'abcdefgh'), 1, 8), r.list) on conflict do nothing returning * into f;
          exit when found;
        end loop;
      end if;
      insert into schaetzflug.runs (id, flight, name, av) values (key, f.code, nm, schaetzflug.avatar(m->'av')) returning * into u;
    end if;
    return jsonb_build_array(jsonb_build_object('t', 'soloStart', 'code', u.flight));
  end if;

  select * into u from schaetzflug.runs where id = key for update;
  if not found then return schaetzflug.err('flight', 'Diesen Flug gibt es nicht mehr. Starte einfach einen neuen.'); end if;
  select * into f from schaetzflug.flights where code = u.flight;
  n := jsonb_array_length(f.list); c := jsonb_array_length(u.answers); daily := f.code ~ '^T[0-9]{1,6}$';

  if t = 'soloName' and c = n then
    nm := schaetzflug.clean(m->>'name', 14);
    if nm = '' then return schaetzflug.err('name', 'Gib noch deinen Namen ein.'); end if;
    if schaetzflug.rude(nm) then return schaetzflug.err('name', 'Nimm bitte einen anderen Namen.'); end if;
    update schaetzflug.runs set name = nm, av = schaetzflug.avatar(m->'av') where id = u.id returning * into u;
    t := 'soloBook';
  end if;

  if t = 'soloTip' and m->>'round' = u.round::text then
    q := f.list->(u.round - 1); dbl := u.round = n;
    if c < u.round then
      dur := case when q ? 'o' then 20000 else 45000 end;
      ms := least(1e8, extract(epoch from clock_timestamp() - u.since) * 1000)::int;
      if jsonb_typeof(m->'guess') = 'number' then g := round((m->>'guess')::numeric, 6); end if;
      if g not between 0 and 1e15 or ms > dur + 4000 then g := null; end if;
      if g is not null then
        x := jsonb_build_array(jsonb_build_object('id', 'me', 'guess', g, 'ms', least(dur, greatest(0, ms))));
        x := (case when q ? 'o' then schaetzflug.score_pick(q, x, dur, dbl) else schaetzflug.score(q, x, dbl) end)->0;
      end if;
      u.answers := u.answers || jsonb_build_array(coalesce(x, '{"points":0}')); u.score := u.score + coalesce((x->>'points')::int, 0);
      if u.round = n then u.finished_at := now(); end if;
      update schaetzflug.runs set answers = u.answers, score = u.score, finished_at = u.finished_at where id = u.id;
    end if;
    return jsonb_build_array(jsonb_build_object('t', 'soloTip', 'round', u.round, 'q', q, 'r', u.answers->(u.round - 1), 'score', u.score));
  end if;

  if t = 'soloNext' and c < n then
    if u.round = c then -- Ansage lesen, dann läuft die Zeit
      u.round := c + 1; q := f.list->c;
      u.since := clock_timestamp() + greatest(3000, 1500 + 55 * length(q->>'q')) * interval '1 ms';
      update schaetzflug.runs set round = u.round, since = u.since where id = u.id;
    end if;
    q := f.list->(u.round - 1);
    return jsonb_build_array(jsonb_build_object('t', 'soloNext', 'code', f.code, 'round', u.round, 'rounds', n, 'q', q - 'a' - 'i', 'double', u.round = n, 'score', u.score,
      'waitMs', greatest(0, round(extract(epoch from u.since - clock_timestamp()) * 1000)), 'sinceMs', greatest(0, round(extract(epoch from clock_timestamp() - u.since) * 1000)),
      'duration', case when q ? 'o' then 20000 else 45000 end));
  end if;

  if t in ('soloNext', 'soloBook') and c = n then
    -- Verteilung in Stufen von 500 m: beim Flug des Tages nur dieser, sonst alle Flüge
    if daily then
      select jsonb_build_object('n', sum(k) - 1, 'below', sum(b), 'steps', schaetzflug.steps(jsonb_object_agg(s, k))) into dist
      from (select least(18, score / 500) s, count(*) k, count(*) filter (where score < u.score) b from schaetzflug.runs where flight = f.code and finished_at is not null group by 1) z;
    else
      select jsonb_build_object('n', sum(k) - 1, 'below', sum(b), 'steps', schaetzflug.steps(jsonb_object_agg(s, k))) into dist
      from (select least(18, score / 500) s, count(*) k, count(*) filter (where score < u.score) b from schaetzflug.runs where finished_at is not null group by 1) z;
    end if;
    return jsonb_build_array(jsonb_build_object('t', 'soloBook', 'code', f.code, 'today', today, 'score', u.score, 'name', u.name, 'av', u.av, 'list', f.list, 'answers', u.answers, 'top', schaetzflug.mates(f.code, u.id), 'all', dist));
  end if;
  return schaetzflug.err('bad', '');
end $$;

-- Ein Aufruf = eine Nachricht {t, pin, token, ...}. Antwort = Liste von Nachrichten.
create function public.schaetzflug(m jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r schaetzflug.rooms; p schaetzflug.players; t text; tok text; host boolean; clb uuid; v0 bigint; res jsonb := '[]'; st jsonb; nm text; g numeric; key uuid;
begin
  if jsonb_typeof(m) is distinct from 'object' or pg_column_size(m) > 60000 then return schaetzflug.err('bad', ''); end if;
  t := m->>'t'; tok := coalesce(m->>'token', '');

  if t like 'solo%' then return schaetzflug.solo(m); end if;

  if t = 'create' then
    delete from schaetzflug.rooms where touched_at < now() - interval '12 hours';
    delete from schaetzflug.games where finished_at < now() - interval '1 year';
    if (select count(*) from schaetzflug.rooms where created_at > now() - interval '1 hour') >= 200 then return schaetzflug.err('busy', 'Gerade starten sehr viele Spiele. Versuch es in ein paar Minuten noch mal.'); end if;
    if m->>'club' ~ '^[0-9a-f-]{36}$' then clb := (m->>'club')::uuid; end if;
    loop
      insert into schaetzflug.rooms (pin, club) values ((100000 + floor(random() * 900000))::int::text, clb) on conflict do nothing returning * into r;
      exit when found;
    end loop;
    r := schaetzflug.apply_settings(r, '{"cats":[]}');
    r := schaetzflug.apply_settings(r, coalesce(m->'settings', '{}'));
    if jsonb_typeof(m->'seen') = 'array' then r.seen := array(select left(x, 12) from jsonb_array_elements_text(m->'seen') x limit 2000); end if;
    r.wins := schaetzflug.wins(r.club);
    update schaetzflug.rooms set settings = r.settings, custom = r.custom, seen = r.seen, wins = r.wins where pin = r.pin;
    return jsonb_build_array(jsonb_build_object('t', 'created', 'pin', r.pin, 'token', r.token,
      'categories', (select jsonb_agg(cat order by o) from (select cat, min(ord) o from schaetzflug.questions where active group by cat) c)), schaetzflug.snapshot(r));
  end if;

  select * into r from schaetzflug.rooms where pin = m->>'pin' for update;
  if not found then
    if t = 'join' then return schaetzflug.err('pin', 'Diese PIN gibt es nicht. Schau noch mal auf den großen Bildschirm.'); end if;
    return '[{"t":"gone"}]';
  end if;
  v0 := r.v; host := r.token::text = tok;

  if t = 'resumeHost' then
    if not host then return '[{"t":"gone"}]'; end if;
    res := jsonb_build_array(jsonb_build_object('t', 'created', 'pin', r.pin, 'token', r.token,
      'categories', (select jsonb_agg(cat order by o) from (select cat, min(ord) o from schaetzflug.questions where active group by cat) c)));
  end if;

  if not host then
    select * into p from schaetzflug.players x where x.pin = r.pin and x.token::text = tok;
    if p.id is null then
      if t <> 'join' then return '[{"t":"kicked"}]'; end if;
      if m->>'resume' is not null then return schaetzflug.err('gone', ''); end if;
      nm := schaetzflug.clean(m->>'name', 14);
      if nm = '' then return schaetzflug.err('name', 'Gib noch deinen Namen ein.'); end if;
      -- Das Handy bringt seinen Schlüssel mit. Geht die Antwort verloren, erkennt der zweite Versuch die Person wieder.
      key := case when tok ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then tok::uuid else gen_random_uuid() end;
      select * into p from schaetzflug.players x where x.pin = r.pin and lower(x.name) = lower(nm);
      if found then
        -- Rausgeflogen und den Schlüssel verloren (privater Tab, anderer Browser): Ist das alte Handy still, gibt es den Platz samt Punkten zurück.
        if p.seen_at > clock_timestamp() - interval '12 seconds' then return schaetzflug.err('name', '„' || nm || '“ fliegt schon mit. Bist du das? Dann versuch es in ein paar Sekunden noch mal. Sonst nimm einen anderen Namen.'); end if;
        update schaetzflug.players set token = key, av = schaetzflug.avatar(m->'av'), seen_at = clock_timestamp() where id = p.id returning * into p;
      else
        if (select count(*) from schaetzflug.players x where x.pin = r.pin) >= 20 then return schaetzflug.err('pin', 'Das Flugfeld ist voll. Es passen 20 Leute rein.'); end if;
        insert into schaetzflug.players (pin, name, av, token) values (r.pin, nm, schaetzflug.avatar(m->'av'), key) returning * into p;
      end if;
      r.v := r.v + 1;
    else
      if p.seen_at < clock_timestamp() - interval '20 seconds' then r.v := r.v + 1; end if;
      update schaetzflug.players set seen_at = clock_timestamp() where id = p.id;
    end if;
    if t = 'join' then res := jsonb_build_array(jsonb_build_object('t', 'joined', 'pin', r.pin, 'token', p.token, 'id', p.id)); end if;
  end if;

  if t = 'answer' and not host then
    if jsonb_typeof(m->'guess') = 'number' then g := round((m->>'guess')::numeric, 6); end if;
    if r.phase = 'question' and p.guess is null and m->>'round' = r.round::text and g between 0 and 1e15 then
      update schaetzflug.players set guess = g, ms = least(r.duration, greatest(0, extract(epoch from clock_timestamp() - r.since) * 1000)) where id = p.id;
      r.v := r.v + 1;
    elsif p.guess is null then res := res || schaetzflug.err('answer', 'Dein Tipp kam leider nicht mehr an.');
    end if;
  elsif t = 'avatar' and not host then
    update schaetzflug.players set av = schaetzflug.avatar(m->'av') where id = p.id; r.v := r.v + 1;
  elsif t = 'leave' and not host then
    delete from schaetzflug.players where id = p.id; r.v := r.v + 1;
  elsif t = 'settings' and host and r.phase = 'lobby' then
    r := schaetzflug.apply_settings(r, coalesce(m->'settings', '{}')); r.v := r.v + 1;
  elsif t = 'kick' and host and r.phase = 'lobby' then
    delete from schaetzflug.players x where x.pin = r.pin and x.id = m->>'id'; r.v := r.v + 1;
  end if;

  r := schaetzflug.settle(r);

  -- "from" und "round" fangen Doppelklicks und veraltete Klicks ab.
  if t = 'next' and host and m->>'from' = r.phase and m->>'round' = r.round::text and (r.phase = 'lobby' or r.since < clock_timestamp() - interval '400 ms') then
    if r.phase = 'lobby' and exists (select 1 from schaetzflug.players x where x.pin = r.pin) then
      update schaetzflug.players set score = 0, prev = 0 where pin = r.pin;
      r := schaetzflug.pick(r); r.round := 0; r := schaetzflug.next_round(r);
    elsif r.phase = 'question' then r := schaetzflug.reveal(r);
    elsif r.phase = 'reveal' and r.round < jsonb_array_length(r.list) then r := schaetzflug.enter(r, 'board', 0);
    elsif r.phase = 'reveal' or (r.phase = 'board' and m->>'end' = 'true') then
      insert into schaetzflug.games (club, result) select r.club, jsonb_agg(jsonb_build_object('name', name, 'score', score, 'place', place) order by place)
        from (select name, score, rank() over (order by score desc) place from schaetzflug.players where pin = r.pin) x having count(*) > 0 and max(score) > 0;
      r := schaetzflug.enter(r, 'final', 0);
    elsif r.phase = 'board' then r := schaetzflug.next_round(r);
    elsif r.phase = 'final' then
      update schaetzflug.players set score = 0, prev = 0, guess = null, ms = null where pin = r.pin;
      r.round := 0; r.list := '[]'; r.results := null; r.wins := schaetzflug.wins(r.club); r := schaetzflug.enter(r, 'lobby', 0);
    end if;
  end if;

  st := schaetzflug.snapshot(r);
  if r.v <> v0 then
    update schaetzflug.rooms set phase = r.phase, round = r.round, v = r.v, since = r.since, duration = r.duration, settings = r.settings, custom = r.custom,
      seen = r.seen, list = r.list, results = r.results, wins = r.wins, touched_at = now() where pin = r.pin;
    perform realtime.send(st, 'state', 'schaetzflug:' || r.pin, false);
  elsif r.touched_at < now() - interval '10 minutes' then update schaetzflug.rooms set touched_at = now() where pin = r.pin;
  end if;
  if t = 'leave' then return '[]'; end if;
  if host then st := st || jsonb_build_object('seen', case when r.phase = 'final' then to_jsonb(r.seen) end);
  else st := st || jsonb_build_object('me', p.id, 'guess', (select x.guess from schaetzflug.players x where x.id = p.id)); end if;
  return res || jsonb_build_array(st);
exception
  when unique_violation then return schaetzflug.err('name', 'Diesen Namen gibt es schon. Nimm einen anderen.');
  when invalid_text_representation or numeric_value_out_of_range or invalid_parameter_value then return schaetzflug.err('bad', '');
end $$;

revoke all on all functions in schema schaetzflug from public;
revoke all on function public.schaetzflug(jsonb) from public;
grant execute on function public.schaetzflug(jsonb) to anon, authenticated;
