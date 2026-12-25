import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../tools/db.mjs';
import { questions } from '../questions.js';

const { db, call } = await openDb();
after(() => db.close());
const state = l => l.find(m => m.t === 'state');
const code = l => l.find(m => m.t === 'error')?.code;
const q = async (s, p) => (await db.query(s, p)).rows;
const score = async (question, answers, dbl = false) => (await q('select schaetzflug.score($1::jsonb,$2::jsonb,$3) r', [JSON.stringify({ year: false, ...question }), JSON.stringify(answers), dbl]))[0].r;
/** Uhr vorstellen: alle Zeitstempel des Raums rücken in die Vergangenheit. */
const skip = (pin, ms) => q(`update schaetzflug.rooms set since = since - $2 * interval '1 ms' where pin = $1`, [pin, ms]);

async function setup(names, settings = {}) {
  const [c, s0] = await call({ t: 'create', club: '11111111-1111-4111-8111-111111111111', settings });
  const host = (t, x = {}) => call({ t, pin: c.pin, token: c.token, ...x });
  const next = async () => { const s = state(await host('poll')); await skip(c.pin, 500); return state(await host('next', { from: s.phase, round: s.round })); };
  const ps = [];
  for (const name of names) { const j = (await call({ t: 'join', pin: c.pin, name, av: {} }))[0]; ps.push({ ...j, send: (t, x = {}) => call({ t, pin: c.pin, token: j.token, ...x }) }); }
  const toQuestion = async () => { await skip(c.pin, 20000); return state(await host('poll')); };
  return { c, s0, host, next, ps, toQuestion };
}

test('Punkte: näher bringt mehr, doppelt so viel zählt wie halb so viel', async () => {
  const r = await score({ a: 9 }, [{ id: 'a', guess: 18, ms: 2000 }, { id: 'b', guess: 9, ms: 5000 }, { id: 'c', guess: 4.5, ms: 1000 }, { id: 'd', guess: 90000, ms: 0 }]);
  assert.deepEqual(r.map(x => [x.id, x.rank, x.points]), [['b', 1, 1000 - 15 + 200], ['c', 2, 500 - 3], ['a', 2, 500 - 6], ['d', 4, 0]]);
});
test('Punkte: kein Rangbonus, Finale doppelt, Jahre strenger, je neuer, fast genau zählt als Punktlandung', async () => {
  assert.equal((await score({ a: 9 }, [{ id: 'a', guess: 9, ms: 0 }]))[0].points, 1200);
  assert.equal((await score({ a: 9 }, [{ id: 'a', guess: 9, ms: 0 }], true))[0].points, 2400);
  assert.equal((await score({ a: 1977, year: true }, [{ id: 'a', guess: 1967, ms: 0 }]))[0].climb, 750);
  assert.equal((await score({ a: 1900, year: true }, [{ id: 'a', guess: 1901, ms: 0 }]))[0].tier, 'landung');
  assert.equal((await score({ a: 1977, year: true }, [{ id: 'a', guess: 2020, ms: 0 }]))[0].points, 0);
  assert.equal((await score({ a: 1492, year: true }, [{ id: 'a', guess: 1592, ms: 0 }]))[0].climb, 500);
  assert.equal((await score({ a: 0 }, [{ id: 'a', guess: 0, ms: 0 }]))[0].points, 1200);
  assert.equal((await score({ a: 8849 }, [{ id: 'a', guess: 8848, ms: 0 }]))[0].tier, 'exakt');
  assert.equal((await score({ a: 0 }, [{ id: 'a', guess: 1, ms: 0 }]))[0].points, 0);
});
test('Vier Antworten: nur richtig zählt, schneller bringt mehr', async () => {
  const pick = async (ans, dbl = false) => (await q('select schaetzflug.score_pick($1::jsonb,$2::jsonb,20000,$3) r', [JSON.stringify({ a: 4 }), JSON.stringify(ans), dbl]))[0].r;
  const r = await pick([{ id: 'a', guess: 5, ms: 100 }, { id: 'b', guess: 4, ms: 8000 }, { id: 'c', guess: 4, ms: 2000 }]);
  assert.deepEqual(r.map(x => [x.id, x.rank, x.tier, x.points]), [['c', 1, 'richtig', 950], ['b', 2, 'richtig', 800], ['a', 3, 'falsch', 0]]);
  assert.equal((await pick([{ id: 'a', guess: 4, ms: 0 }], true))[0].points, 2000);
});
test('Vier Antworten: immer vier verschiedene, die richtige dabei, an wechselnder Stelle', async () => {
  const cases = [...questions, { a: 0, u: 'x' }, { a: 1, u: 'x' }, { a: 100, u: 'Prozent' }, { a: 97, u: '%' }, { a: 2025, year: true }, { a: 3, year: true }, { a: 0.001, u: 'g' }, { a: 1e15, u: 'x' }].map(x => ({ a: x.a, u: x.u ?? '', year: !!x.year }));
  const rows = await q('select x q, schaetzflug.choices(x) o from jsonb_array_elements($1::jsonb) x', [JSON.stringify(cases)]), spot = [0, 0, 0, 0];
  for (const { q: x, o } of rows) {
    assert.equal(new Set(o).size, 4, JSON.stringify([x, o])); assert.ok(o.includes(x.a), JSON.stringify([x, o]));
    assert.ok(o.every((v, i) => !i || v > o[i - 1])); if (x.year) assert.ok(o.at(-1) <= 2026); spot[o.indexOf(x.a)]++;
  }
  assert.ok(Math.min(...spot) > rows.length * .1, String(spot));
});
test('Mix: Schätzen und vier Antworten wechseln sich ab, das Finale wird geschätzt, die Ansage verrät nichts', async () => {
  const g = await setup(['Oma', 'Ben'], { rounds: 5, mode: 'mix' }); assert.equal(g.s0.settings.mode, 'mix');
  let s = await g.next(); const kinds = [];
  for (let n = 1; n <= 5; n++) {
    assert.ok(!('o' in s.q)); const pick = s.q.pick; s = await g.toQuestion(); kinds.push(!!s.q.o); assert.equal(pick, !!s.q.o); assert.ok(!('a' in s.q));
    assert.equal(s.duration, pick ? 20000 : 30000);
    const a = questions.find(x => x.q === s.q.q).a; await g.ps[0].send('answer', { round: n, guess: a });
    s = state(await g.ps[1].send('answer', { round: n, guess: pick ? s.q.o.find(x => x !== a) : a * 2 }));
    assert.equal(s.phase, 'reveal'); if (pick) assert.deepEqual(s.results.map(x => [x.tier, x.points > 0]), [['richtig', true], ['falsch', false]]);
    if (n < 5) { await g.next(); s = await g.next(); }
  }
  assert.deepEqual(kinds, [false, true, false, true, false]);
  const only = await setup(['A'], { rounds: 5, mode: 'pick' }); await only.next(); assert.ok((await only.toQuestion()).q.o);
  const old = await setup(['A'], { rounds: 5 }); await old.next(); assert.ok(!(await old.toQuestion()).q.o);
});
test('Fragen: vollständig und eindeutig', () => {
  assert.equal(new Set(questions.map(x => x.q)).size, questions.length);
  for (const x of questions) assert.ok(x.q.endsWith('?') && x.q.length < 140 && x.a > 0 && x.i && (x.year || x.u), x.q);
});

test('ganzes Spiel mit 20 Fragen: Punkte summieren sich, keine Wiederholung, nichts verrät die Antwort', async () => {
  const g = await setup(['Oma', 'Ben', 'Mia'], { rounds: 20 });
  const seen = new Set(), sum = {};
  let s = await g.next();
  for (let n = 1; n <= 20; n++) {
    assert.deepEqual([s.phase, s.round, s.rounds, s.double], ['intro', n, 20, n === 20]);
    assert.ok(s.q.q && !('a' in s.q) && !('i' in s.q));
    assert.ok(!seen.has(s.q.q)); seen.add(s.q.q);
    s = await g.toQuestion(); assert.equal(s.phase, 'question');
    const a = questions.find(x => x.q === s.q.q).a;
    const r1 = state(await g.ps[0].send('answer', { round: n, guess: a }));
    assert.equal(r1.guess, a); assert.equal(r1.results, null); assert.ok(!('a' in r1.q));
    const other = state(await g.ps[1].send('poll'));
    assert.equal(other.guess, null); assert.ok(!JSON.stringify(other.players).includes('guess'));
    await g.ps[1].send('answer', { round: n, guess: a * 1.2 });
    s = state(await g.ps[2].send('answer', { round: n, guess: a * 3 }));
    assert.equal(s.phase, 'reveal'); assert.equal(s.q.a, a);
    for (const r of s.results) sum[r.id] = (sum[r.id] || 0) + r.points;
    for (const p of s.players) assert.equal(p.score, sum[p.id]);
    s = await g.next();
    if (n < 20) { assert.equal(s.phase, 'board'); s = await g.next(); }
  }
  assert.equal(s.phase, 'final');
  s = await g.next();
  assert.equal(s.phase, 'lobby'); assert.ok(s.players.every(p => p.score === 0 && !p.answered));
  assert.deepEqual(s.wins, [{ n: 1, name: 'Oma' }]);
  const log = await q('select payload from realtime.log');
  for (const { payload: x } of log) if (!['reveal', 'final'].includes(x.phase)) assert.ok(!x.q || !('a' in x.q)), assert.equal(x.results, null);
  assert.ok(!JSON.stringify(log).includes(g.c.token));
});

test('Doppelklick überspringt nichts, Spieler können nicht steuern', async () => {
  const g = await setup(['Oma']);
  let s = state(await g.host('next', { from: 'lobby', round: 0 })); assert.equal(s.phase, 'intro');
  s = state(await g.host('next', { from: 'lobby', round: 0 })); assert.deepEqual([s.phase, s.round], ['intro', 1]);
  await g.toQuestion();
  s = state(await g.ps[0].send('next', { from: 'question', round: 1 })); assert.equal(s.phase, 'question');
  s = state(await g.ps[0].send('answer', { round: 1, guess: 5 })); assert.equal(s.phase, 'reveal');
  s = state(await g.host('next', { from: 'reveal', round: 1 })); assert.equal(s.phase, 'reveal'); // unter 0,4 s
});
test('Spiel vorzeitig beenden führt zur Siegerehrung', async () => {
  const g = await setup(['Oma'], { rounds: 20 });
  await g.next(); let s = await g.toQuestion();
  await g.ps[0].send('answer', { round: 1, guess: questions.find(x => x.q === s.q.q).a });
  s = await g.next(); assert.equal(s.phase, 'board');
  await skip(g.c.pin, 500); s = state(await g.host('next', { from: 'board', round: 1, end: true }));
  assert.equal(s.phase, 'final'); s = await g.next(); assert.equal(s.phase, 'lobby');
});
test('Uhr läuft ab, auch ohne Tipps und ohne Host', async () => {
  const g = await setup(['Oma', 'Ben']);
  await g.next(); await g.toQuestion(); await skip(g.c.pin, 60000);
  const s = state(await g.ps[0].send('poll'));
  assert.equal(s.phase, 'reveal'); assert.deepEqual(s.results, []);
  assert.equal(code(await g.ps[0].send('answer', { round: 1, guess: 5 })), 'answer');
});
test('gesperrtes Handy hält die Runde offen, längst verschwundene nicht', async () => {
  const g = await setup(['Oma', 'Ben']);
  await g.next(); await g.toQuestion();
  await q(`update schaetzflug.players set seen_at = clock_timestamp() where id = $1`, [g.ps[1].id]);
  assert.equal(state(await g.ps[0].send('answer', { round: 1, guess: 5 })).phase, 'question');
  await q(`update schaetzflug.players set seen_at = clock_timestamp() - interval '5 minutes' where id = $1`, [g.ps[1].id]);
  assert.equal(state(await g.host('poll')).phase, 'reveal');
});
test('Beitreten: falsche PIN, doppelter Name, voll, Rückkehr mit Schlüssel, Rauswurf', async () => {
  const g = await setup(['Oma']);
  assert.equal(code(await call({ t: 'join', pin: '1', name: 'x' })), 'pin');
  assert.equal(code(await call({ t: 'join', pin: g.c.pin, resume: true })), 'gone');
  assert.equal(code(await call({ t: 'join', pin: g.c.pin, name: ' oMA ' })), 'name');
  assert.equal(code(await call({ t: 'join', pin: g.c.pin, name: ' ' })), 'name');
  assert.equal(state(await call({ t: 'join', pin: g.c.pin, token: g.ps[0].token, resume: true })).me, g.ps[0].id);
  for (let i = 0; i < 19; i++) assert.ok(state(await call({ t: 'join', pin: g.c.pin, name: 'P' + i })));
  assert.equal(code(await call({ t: 'join', pin: g.c.pin, name: 'Zu viel' })), 'pin');
  await g.host('kick', { id: g.ps[0].id });
  assert.equal((await g.ps[0].send('poll'))[0].t, 'kicked');
  assert.equal((await call({ t: 'resumeHost', pin: g.c.pin, token: 'falsch' }))[0].t, 'gone');
  assert.equal((await call({ t: 'resumeHost', pin: g.c.pin, token: g.c.token }))[0].t, 'created');
});
test('eigene Fragen kommen sicher dran, auch ganz ohne Themen', async () => {
  const custom = [{ q: 'Wie alt ist Oma?', a: 81, u: 'Jahre' }, { q: 'Wann war die Hochzeit?', a: 1968, year: true }, { q: '', a: 1 }, { q: 'kaputt?', a: 'x' }];
  let g = await setup(['Oma'], { rounds: 5, custom, cats: ['Tiere'] });
  assert.equal(g.s0.customCount, 2); await g.next();
  const [{ list }] = await q('select list from schaetzflug.rooms where pin = $1', [g.c.pin]);
  assert.equal(list.length, 5); assert.equal(list.filter(x => x.cat === 'Eigene Frage').length, 2); assert.equal(list[4].year, false);
  g = await setup(['Oma'], { rounds: 5, custom, cats: [] });
  assert.equal((await g.next()).rounds, 2);
});
test('kaputte Nachrichten stören nichts', async () => {
  const g = await setup(['Oma']);
  for (const m of [null, 5, [], {}, { t: 5 }, { t: 'join', pin: { x: 1 } }, { t: 'create', settings: 'x', seen: 7, club: 'zzz' }, { t: 'create', settings: { custom: [1, null, { q: 5, a: 1e300 }] } }, { t: 'poll', pin: g.c.pin, token: { a: 1 } }, { t: 'answer', pin: g.c.pin, token: g.ps[0].token, guess: '5' }, { t: 'avatar', pin: g.c.pin, token: g.ps[0].token, av: 'x' }]) assert.ok(Array.isArray(await call(m)), JSON.stringify(m));
  assert.equal(state(await g.host('poll')).phase, 'lobby');
});
test('von außen ist nur die Spielfunktion erreichbar', async () => {
  await db.exec('set role anon');
  try {
    for (const s of ['select * from schaetzflug.questions', 'select * from schaetzflug.rooms', `select schaetzflug.wins(null)`]) await assert.rejects(db.query(s), /permission denied/);
    assert.equal((await call({ t: 'create' }))[0].t, 'created');
  } finally { await db.exec('reset role'); }
});
test('Beitritt: geht die Antwort verloren, erkennt der zweite Versuch die Person wieder', async () => {
  const { c } = await setup([]), token = '22222222-2222-4222-8222-222222222222', m = { t: 'join', pin: c.pin, name: 'Oma', av: {}, token };
  const a = await call(m), b = await call(m);
  assert.equal(a[0].token, token); assert.deepEqual(b[0], a[0]); assert.equal(state(b).players.length, 1);
  assert.equal(code(await call({ ...m, token: '33333333-3333-4333-8333-333333333333' })), 'name');
  assert.equal((await call({ ...m, name: 'Opa', token: 'quatsch' }))[0].t, 'joined');
});

test('Rausgeflogen und Schlüssel weg: Mit demselben Namen gibt es den Platz samt Punkten zurück', async () => {
  const g = await setup(['Oma', 'Ben']), neu = '44444444-4444-4444-8444-444444444444', m = { t: 'join', pin: g.c.pin, name: 'oma', av: {}, token: neu };
  await q('update schaetzflug.players set score = 777 where id = $1', [g.ps[0].id]);
  assert.equal(code(await call(m)), 'name'); // das alte Handy ist noch da
  await q(`update schaetzflug.players set seen_at = clock_timestamp() - interval '13 seconds' where id = $1`, [g.ps[0].id]);
  const l = await call(m), s = state(l);
  assert.deepEqual([l[0].id, l[0].token, s.players.length, s.players.find(p => p.id === l[0].id).score], [g.ps[0].id, neu, 2, 777]);
  assert.equal((await g.ps[0].send('poll'))[0].t, 'kicked');
});

test('Sprachen: Oberfläche vollständig, Platzhalter und Fragen passen', async () => {
  const { texts } = await import('../tools/texte.mjs'), { LANGS } = await import('../tools/langs.mjs');
  const marks = s => (s.match(/\{\d\}/g) ?? []).sort().join(), byId = new Map(questions.map(x => [x.id, x]));
  assert.ok(LANGS.includes('en'));
  for (const l of LANGS) {
    const d = await import(`../public/lang/${l}.js`);
    assert.deepEqual(texts().filter(k => !d.ui[k]), [], l + ': Texte fehlen');
    for (const [k, v] of Object.entries(d.ui)) assert.equal(marks(v), marks(k), `${l}: ${k}`);
    for (const [id, e] of Object.entries(d.questions)) {
      const o = byId.get(id);
      assert.ok(o?.active && e.q.length < 160 && /[?？؟]$/.test(e.q) && e.i && !!e.u === !!o.u, `${l} ${id}`);
    }
  }
});
test('Englische Runde: Kennung statt nur deutscher Text, keine rein deutschen Fragen', async () => {
  const { questions: en } = await import('../public/lang/en.js');
  const g = await setup(['Ann'], { lang: 'en', mode: 'mix', rounds: 20, seconds: 20 });
  assert.equal(g.s0.settings.lang, 'en');
  const list = async pin => (await q('select list from schaetzflug.rooms where pin = $1', [pin]))[0].list;
  const s = await g.next(), l = await list(g.c.pin);
  assert.equal(l.length, 20); assert.ok(en[s.q.id]); assert.equal(s.q.a, undefined); assert.equal(s.q.i, undefined);
  for (const x of l) assert.ok(en[x.id], x.q);
  const only = await setup(['Bob'], { lang: 'en', cats: ['Deutschland'] });
  await only.next(); assert.ok((await list(only.c.pin)).length > 0, 'nie ohne Fragen');
  const de = await setup(['Cem'], {}); assert.equal((await de.next()).q.id, undefined);
});

test('Alleine: sieben Fragen, nichts verraten, doppelte Nachrichten zählen einmal, Freunde bekommen dieselben Fragen', async () => {
  const id = n => `22222222-2222-4222-8222-22222222222${n}`, solo = async (t, x) => (await call({ t, ...x }))[0];
  const fly = async (run, code, good) => {
    const start = await solo('soloStart', { run, code, name: ' Oma ', av: {} }); assert.equal((await solo('soloStart', { run, name: 'x' })).code, start.code);
    const ids = []; let sum = 0;
    for (let n = 1; n <= 7; n++) {
      const a = await solo('soloNext', { run }); assert.deepEqual([a.round, a.rounds, a.double, a.score], [n, 7, n === 7, sum]); assert.ok(!('a' in a.q) && !('i' in a.q) && a.waitMs >= 2900);
      assert.equal((await solo('soloNext', { run })).round, n); ids.push(a.q.id);
      const x = questions.find(y => y.q === a.q.q);
      await q(`update schaetzflug.runs set since = clock_timestamp() where id = $1`, [run]);
      const r = await solo('soloTip', { run, round: n, guess: good ? x.a : null }); assert.equal(r.q.a, x.a); sum += r.r.points;
      assert.ok(good ? r.r.points > 900 : r.r.points === 0); assert.equal((await solo('soloTip', { run, round: n, guess: 1 })).score, sum); assert.equal(r.score, sum);
    }
    return { code: start.code, ids, book: await solo('soloNext', { run }) };
  };
  const one = await fly(id(1), undefined, true), two = await fly(id(2), one.code, false);
  assert.deepEqual(one.ids, two.ids); assert.equal(new Set(one.ids).size, 7);
  assert.equal(two.book.t, 'soloBook'); assert.deepEqual(two.book.top.map(x => [x.name, x.place, x.me]), [['Oma', 1, false], ['Oma', 2, true]]);
  assert.deepEqual([two.book.all.n, two.book.all.below], [1, 0]); assert.equal(two.book.all.steps.reduce((a, b) => a + b), 2); assert.equal(two.book.answers.length, 7);
  assert.equal((await solo('soloBook', { run: id(1) })).all.below, 1);
  assert.equal((await solo('soloInfo', { code: one.code })).top.length, 2);
  assert.equal((await solo('soloInfo', { code: 'nix' })).code, 'flight'); assert.equal((await solo('soloStart', { run: id(3), code: 'nix', name: 'A' })).code, 'flight');
  assert.equal((await solo('soloNext', { run: id(4) })).code, 'flight'); assert.equal((await solo('soloNext', {})).code, 'bad'); assert.ok((await solo('soloStart', { run: id(5), name: ' ' })).code.length === 8);
  await solo('soloStart', { run: id(6), name: 'Zu spät' }); const a = await solo('soloNext', { run: id(6) });
  await q(`update schaetzflug.runs set since = since - interval '2 minutes' where id = $1`, [id(6)]);
  assert.equal((await solo('soloTip', { run: id(6), round: 1, guess: questions.find(y => y.q === a.q.q).a })).r.points, 0);
});

test('Flug des Tages: für alle gleich, Name erst am Ende', async () => {
  const id = n => `33333333-3333-4333-8333-33333333333${n}`, solo = async (t, x) => (await call({ t, ...x }))[0], ids = [];
  const info = await solo('soloInfo', { code: 'heute' }); assert.match(info.code, /^T\d+$/); assert.equal(info.code, 'T' + info.today); assert.deepEqual(info.top, []);
  for (const n of [1, 2]) {
    assert.equal((await solo('soloStart', { run: id(n), code: n === 1 ? 'heute' : info.code, av: {} })).code, info.code);
    assert.equal((await solo('soloName', { run: id(n), name: 'Zu früh' })).code, 'bad'); const mine = [];
    for (let k = 1; k <= 7; k++) { mine.push((await solo('soloNext', { run: id(n) })).q.id); await solo('soloTip', { run: id(n), round: k, guess: null }); }
    ids.push(mine);
  }
  assert.deepEqual(ids[0], ids[1]);
  const b = await solo('soloBook', { run: id(1) }); assert.equal(b.name, ''); assert.deepEqual(b.top.map(x => x.me), [true]); assert.equal(b.all.n, 1); assert.equal(b.all.steps[0], 2); assert.equal(b.all.steps.length, 19);
  assert.deepEqual((await solo('soloInfo', { code: 'heute' })).top, []);
  assert.equal((await solo('soloName', { run: id(1), name: ' ' })).code, 'name');
  for (const name of ['F1ck dich', 'H.i.t.l.e.r', 'fück you!', 'NAZI']) assert.equal((await solo('soloName', { run: id(1), name })).code, 'name', name);
  for (const name of ['Nazim', 'Renée', 'Opa Horst', 'Nigel 7']) assert.equal((await solo('soloName', { run: id(2), name })).name, name);
  await db.query("update schaetzflug.runs set name = '' where id = $1", [id(2)]);
  const named = await solo('soloName', { run: id(1), name: ' Kyla ', av: { hat: 3 } }); assert.deepEqual([named.t, named.name, named.av.hat], ['soloBook', 'Kyla', 3]);
  assert.deepEqual((await solo('soloInfo', { code: info.code })).top.map(x => x.name), ['Kyla']);
  assert.equal((await solo('soloInfo', { code: 'T' + (info.today + 1) })).code, 'flight'); assert.equal((await solo('soloStart', { run: id(3), code: 'T' + (info.today + 1) })).code, 'flight');
});

test('Weihnachten kommt nur vom 1. bis 26. Dezember von selbst, deutsche Fragen nie in anderen Sprachen', async () => {
  const has = async d => (await q('select schaetzflug.topics($1::date) c', [d]))[0].c.includes('Weihnachten');
  assert.deepEqual([await has('2026-12-01'), await has('2026-12-26'), await has('2026-12-27'), await has('2027-07-01')], [true, true, false, false]);
  assert.equal((await q("select count(*)::int n from schaetzflug.questions where id in ('q37', 'q39', 'q186') and de_only"))[0].n, 3);
  const g = await setup(['Oma'], { cats: ['Weihnachten'] }); assert.deepEqual(g.s0.settings.cats, ['Weihnachten']);
});
