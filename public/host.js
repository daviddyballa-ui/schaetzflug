import { $, $$, esc, num, withUnit, diffText, connect, store, reduced } from './common.js';
import { headSvg, planeSvg, figureSvg, PLANES } from './art.js';
import { createSky } from './sky.js';
import { qrSvg } from './vendor.js';
import { BASE } from './config.js';
import { sound } from './sound.js';

const scene = $('#scene'), cine = $('#cine'), sky = createSky($('#sky'));
let S = null, shown = '', cats = [], cleanup = [], own = store.get('own', []), roomKey = store.get('host');
const sleep = ms => new Promise(r => later(r, ms));
const later = (f, ms) => { const t = setTimeout(f, ms); cleanup.push(() => clearTimeout(t)); return t; };
const every = (f, ms) => { const t = setInterval(f, ms); cleanup.push(() => clearInterval(t)); };
const EASE = 'cubic-bezier(.22,.8,.3,1)';

// ---------- Verbindung ----------
const net = connect({
  onOpen() { roomKey ? net.send({ t: 'resumeHost', ...roomKey }) : create(); },
  onStatus(ok) { $('#net').hidden = ok; $('#net').textContent = 'Verbindung weg. Ich versuche es weiter.'; },
  onMessage(m) {
    if (m.t === 'gone') { roomKey = null; store.set('host', null); create(); }
    if (m.t === 'created') { roomKey = { pin: m.pin, token: m.token }; store.set('host', roomKey); cats = m.categories; }
    if (m.t === 'error' && m.text) { $('#net').textContent = m.text; $('#net').hidden = false; }
    if (m.t === 'state') update(m);
  },
});
/** Kennung für „Bisher gewonnen“: gilt für diesen Browser. */
const club = store.get('club') || crypto.randomUUID(); store.set('club', club);
function create() { net.send({ t: 'create', club, seen: store.get('seen', []), settings: { rounds: 20, ...store.get('settings', {}), custom: own } }); }
const next = () => { sound.unlock(); net.send({ t: 'next', from: S.phase }); };

// ---------- Rahmen ----------
$('#mute').onclick = () => { sound.unlock(); sound.toggle(); label(); };
const label = () => ($('#mute').textContent = sound.muted ? 'Ton an' : 'Ton aus');
label();
$('#full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());
addEventListener('pointerdown', () => sound.unlock());
addEventListener('keydown', e => {
  sound.unlock();
  if ($('#own').open || e.repeat) return;
  if (e.key === 'f') return $('#full').click();
  if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('button,input')) {
    e.preventDefault();
    if (skipCine) return skipCine();
    $('[data-main]:not(:disabled):not(.wait)', scene)?.click();
  }
});

/** Schrift so groß wie möglich, ohne dass etwas aus der Karte ragt. */
function fitText(box, max, min) {
  for (let q = max; q >= min; q -= .2) { box.style.setProperty('--q', q); if (box.scrollHeight <= box.clientHeight) return; }
}

function update(s) {
  const old = S; S = s;
  const key = s.phase + s.round;
  if (key !== shown) {
    cleanup.forEach(f => f()); cleanup = []; skipCine = null; cine.hidden = true; cine.replaceChildren();
    shown = key;
    $('#hud').hidden = false;
    $('#hudPin').textContent = s.pin; $('.hud-pin').hidden = s.phase === 'lobby';
    $('#track').innerHTML = s.phase === 'lobby' ? '' : Array.from({ length: s.rounds }, (_, i) => `<li class="${i + 1 < s.round || s.phase === 'final' ? 'done' : i + 1 === s.round ? 'now' : ''}"></li>`).join('');
    sky.set(s.phase === 'lobby' ? 0 : s.phase === 'final' ? 1 : .12 + .88 * (s.round / s.rounds));
    if (s.seen) store.set('seen', s.seen);
    screens[s.phase](s);
  } else live[s.phase]?.(s, old);
}

const screens = {
  lobby(s) {
    sound.music('lobby');
    scene.innerHTML = `<div class="lobby">
      <section class="pass"><div class="head"><h1>Schätzflug</h1><p>QR-Code scannen oder PIN eingeben.</p></div><div class="perf"></div>
        <div class="joinbox"><div class="qr" role="img" aria-label="QR-Code zum Mitspielen"></div><p class="url">${esc(BASE.replace(/^https?:\/\/|\/$/g, ''))}</p><p class="pin mono">${s.pin.slice(0, 3)} ${s.pin.slice(3)}</p></div></section>
      <section class="field"><div class="fhead"><h2 id="count"></h2><p id="wins"></p></div><div class="hangar"></div>
        <div class="pass setup"><div class="opts"><div><span>Fragen</span><div class="seg" id="sr"></div></div><div><span>Zeit</span><div class="seg" id="st"></div></div></div><button class="go" data-main id="start">Abflug</button><div class="seg topics" id="sc" role="group" aria-label="Themen"></div></div></section></div>`;
    $('#start').onclick = next;
    qrSvg(`${BASE}?pin=${s.pin}`, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#14213d', light: '#0000' } }).then(svg => { if ($('.qr')) $('.qr').innerHTML = svg; });
    $('#wins').textContent = s.wins.length ? 'Bisher gewonnen: ' + s.wins.map(w => `${w.name} ${w.n}×`).join(', ') : '';
    live.lobby(s, null);
  },
  intro(s) {
    sound.music(null); sound.takeoff();
    scene.innerHTML = `<div class="intro"><p>${s.double ? '<b class="twice">Finale: Diese Frage zählt doppelt</b>' : `Frage ${s.round} von ${s.rounds}`}</p><h2>${esc(s.q.cat)}</h2><p class="iq">${esc(s.q.q)}</p></div>`;
  },
  question(s) {
    sound.music('question');
    const end = performance.now() + s.duration - s.sinceMs;
    const pilot = s.players.toSorted((a, b) => b.score - a.score)[0];
    scene.innerHTML = `<div class="ask"><div class="pass"><p class="cat">${esc(s.q.cat)}</p><h2>${esc(s.q.q)}</h2><p class="unit">${s.q.year ? 'Gesucht ist eine Jahreszahl.' : s.q.u ? `Antwort in <b>${esc(s.q.u)}</b>` : 'Gesucht ist eine Zahl.'}</p></div>
      <div class="runway"><div class="strip"><i></i>${pilot ? planeSvg(pilot.av) : ''}</div><span class="secs mono"></span></div>
      <div class="crew">${s.players.map(p => `<div class="kid" data-id="${p.id}">${headSvg(p.av)}<span>${esc(p.name)}</span></div>`).join('')}</div>
      <div class="foot"><span id="done"></span><button class="plain" id="now">Jetzt auflösen</button></div></div>`;
    $('#now').onclick = next;
    fitText($('.ask .pass'), 6.4, 2.6); document.fonts.ready.then(() => $('.ask') && fitText($('.ask .pass'), 6.4, 2.6));
    let last = null;
    const tick = () => {
      const left = Math.max(0, end - performance.now()), sec = Math.ceil(left / 1000);
      $('.strip').style.setProperty('--p', (100 - left / s.duration * 100).toFixed(2) + '%');
      if (sec === last) return;
      last = sec; $('.secs').textContent = sec; $('.secs').classList.toggle('hot', sec <= 5);
      sound.tension(1 - left / s.duration);
      if (sec <= 5 && sec > 0) sound.tick();
    };
    tick(); every(tick, 50);
    live.question(s, null);
  },
  reveal(s) { showReveal(s); },
  board(s) {
    sound.music('board');
    const ps = s.players.toSorted((a, b) => b.score - a.score || b.prev - a.prev), n = ps.length;
    scene.innerHTML = `<div class="board"><div class="air"></div><div class="bfoot"><span>${s.round + 1 === s.rounds ? 'Die nächste Frage ist das Finale und zählt doppelt.' : `Noch ${s.rounds - s.round} Fragen`}</span><button class="plain" id="stop">Spiel hier beenden</button><button class="go" data-main>Nächste Frage</button></div></div>`;
    $('[data-main]').onclick = next;
    $('#stop').onclick = () => confirm('Jetzt aufhören und gleich zur Siegerehrung?') && net.send({ t: 'next', from: 'board', end: true });
    const air = $('.air'), W = air.clientWidth, H = air.clientHeight, u = parseFloat(getComputedStyle(document.body).fontSize) / 1.5;
    const slot = Math.min(W * .94 / Math.max(n, 1), u * 22), pw = slot * .86, colH = pw * .625 + u * 4.6;
    const top = Math.max(1000, ...ps.map(p => p.score)), room = Math.max(10, H - colH - u);
    // Spät im Spiel sind alle hoch oben. Dann zählt der Ausschnitt, in dem man die Abstände noch sieht.
    const low = Math.min(...ps.map(p => p.prev)), base = low > top * .4 ? low - (top - low) * .15 : 0;
    const y = v => (v - base) / (top - base) * room;
    const step = [100, 250, 500, 1000, 2000, 2500, 5000].find(x => (top - base) / x <= 5) || 10000;
    let html = '';
    for (let v = Math.ceil(base / step) * step; v <= top; v += step) html += `<div class="lvl" style="bottom:${y(v)}px">${num(v)} m</div>`;
    air.innerHTML = html + ps.map((p, i) => `<div class="col ${p.score === ps[0].score && p.score ? 'lead' : ''}" style="width:${pw}px;left:${(W - slot * n) / 2 + slot * i + (slot - pw) / 2}px;--cf:${Math.max(12, Math.min(u * 1.7, slot / 6.5))}px">${planeSvg(p.av)}<div class="who"><span>${esc(p.name)}</span><b class="num" data-v></b></div></div>`).join('');
    const t0 = performance.now() - (s.sinceMs > 3000 || reduced ? 9999 : -500);
    if (s.sinceMs < 3000) later(() => sound.climb(), 500);
    const cols = $$('.col', air);
    const step2 = () => {
      const k = Math.max(0, Math.min(1, (performance.now() - t0) / 1900)), e = 1 - (1 - k) ** 3;
      cols.forEach((c, i) => {
        const v = ps[i].prev + (ps[i].score - ps[i].prev) * e;
        c.style.transform = `translateY(${-y(v)}px) rotate(${ps[i].score > ps[i].prev ? -7 * Math.sin(k * Math.PI) : 0}deg)`;
        $('[data-v]', c).textContent = num(Math.round(v)) + ' m';
      });
    };
    step2(); every(step2, 16);
  },
  final(s) {
    const ps = s.players.toSorted((a, b) => b.score - a.score), best = ps[0]?.score || 0, fresh = s.sinceMs < 3000 && !reduced;
    ps.forEach((p, i) => (p.place = i && p.score === ps[i - 1].score ? ps[i - 1].place : i + 1));
    const champs = best ? ps.filter(p => p.place === 1) : [], top = best ? ps.slice(0, 3).filter(p => p.score) : [];
    const title = !best ? 'Heute hebt niemand ab' : champs.length > 3 ? `${champs.length} Leute gewinnen` : `${list(champs.map(p => esc(p.name)))} ${champs.length > 1 ? 'gewinnen' : 'gewinnt'}!`;
    // Aufgestellt wird wie im Sport: Zweiter, Erster, Dritter. Gezeigt wird vom dritten Platz aufwärts.
    const order = [1, 0, 2].map(i => top[i]).filter(Boolean), at = p => (top.length - 1 - top.indexOf(p)) * 1300 + 500, done = (top.length - 1) * 1300 + 900;
    scene.innerHTML = `<div class="podium"><section class="champ"><h2>${title}</h2><div class="steps">${order.map(p => `<div class="step p${p.place}"><div class="stand">${figureSvg(p.av, p.place === 1 ? 'cheer' : '')}</div><div class="block"><b>${p.place}</b><span>${esc(p.name)}</span><em class="num">${num(p.score)} m</em></div></div>`).join('')}</div></section>
      <section class="pass rank"><h3>Rangliste</h3><ol>${ps.map(p => `<li><span class="num">${p.place}</span>${headSvg(p.av)}<span>${esc(p.name)}</span><b class="num">${num(p.score)} m</b></li>`).join('')}</ol><button class="go" data-main>Noch ein Flug</button></section></div>`;
    $('[data-main]').onclick = next;
    const ol = $('.rank ol');
    for (let f = 1.9; f >= .8; f -= .05) { ol.style.setProperty('--rf', f); if (ol.scrollHeight <= ol.clientHeight) break; }
    if (!best) return sound.nobody();
    if (!fresh) return sound.music('lobby');
    sound.music(null); sound.drumroll(done - 300);
    const hide = (el, delay, from) => el.animate([{ opacity: 0, ...from }, { opacity: 1, transform: 'none' }], { duration: 550, delay, easing: 'cubic-bezier(.2,1.3,.4,1)', fill: 'backwards' });
    $$('.step').forEach((e, i) => {
      const t = at(order[i]);
      e.animate([{ transform: 'translateY(110%)' }, { transform: 'none' }], { duration: 600, delay: t - 300, easing: EASE, fill: 'backwards' });
      hide($('.stand', e), t + 150, { transform: 'translateY(-60%)' }); hide($('.block span', e), t + 350, {}); hide($('.block em', e), t + 350, {});
      later(() => sound.join(), t + 150);
    });
    hide($('.champ h2'), done, { transform: 'scale(.6)' }); hide($('.rank'), done + 900, { transform: 'translateX(20%)' });
    later(() => { sound.finale(); confetti(document.body, 3, .3, .3); }, done);
    later(() => confetti(document.body, 2, .55, .25), done + 1100);
    later(() => sound.music('lobby'), done + 5000);
  },
};

/** Spaltenzahl suchen, bei der alle Flugzeuge so groß wie möglich ins Feld passen. */
function layoutHangar(box, n) {
  const W = box.clientWidth, H = box.clientHeight, u = Math.min(innerWidth / 100, innerHeight * .0178);
  let best = [0, 1];
  for (let c = 1; c <= 7; c++) { const rows = Math.ceil(Math.max(n, 3) / c), w = Math.min(W / c - u, (H / rows - u * 3.6) / .66); if (w > best[0]) best = [w, c]; }
  box.style.setProperty('--cols', best[1]); box.style.setProperty('--mw', Math.min(best[0], u * 21) + 'px');
}
addEventListener('resize', () => S?.phase === 'lobby' && layoutHangar($('.hangar'), S.players.length));

const live = {
  lobby(s, old) {
    const box = $('.hangar'), n = s.players.length;
    if (old && n > old.players.length) sound.join();
    $('#count').textContent = n ? `${n} ${n === 1 ? 'ist' : 'sind'} startklar` : 'Wer fliegt mit?';
    layoutHangar(box, n);
    const sig = p => p.id + p.name + JSON.stringify(p.av);
    const have = new Map($$('.mate', box).map(e => [e.dataset.id, e]));
    for (const p of s.players) {
      let e = have.get(p.id); have.delete(p.id);
      if (!e) {
        e = document.createElement('button'); e.className = 'mate'; e.dataset.id = p.id; e.type = 'button';
        e.title = `${p.name} aus dem Spiel nehmen`;
        e.onclick = () => confirm(`${p.name} aus dem Spiel nehmen?`) && net.send({ t: 'kick', id: p.id });
        box.append(e);
      }
      if (e.sig !== sig(p)) { e.sig = sig(p); e.innerHTML = `${planeSvg(p.av)}<b>${esc(p.name)}</b>`; }
      e.classList.toggle('off', !p.on);
    }
    have.forEach(e => e.remove());
    const set = patch => { const v = { ...s.settings, ...patch }; store.set('settings', v); net.send({ t: 'settings', settings: { ...v, custom: own } }); };
    const seg = (id, vals, cur, key, txt) => {
      $(id).replaceChildren(...vals.map(v => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt(v); b.setAttribute('aria-pressed', v === cur); b.onclick = () => set({ [key]: v }); return b; }));
    };
    const sSig = JSON.stringify(s.settings) + s.customCount;
    if (box.sSig !== sSig) {
      box.sSig = sSig;
      seg('#sr', [5, 7, 10, 15, 20], s.settings.rounds, 'rounds', v => v);
      seg('#st', [20, 30, 45, 60], s.settings.seconds, 'seconds', v => v + ' s');
      $('#sc').replaceChildren(...cats.map(c => {
        const b = document.createElement('button'), on = s.settings.cats.includes(c); b.type = 'button'; b.textContent = c; b.setAttribute('aria-pressed', on);
        b.onclick = () => set({ cats: on ? s.settings.cats.filter(x => x !== c) : [...s.settings.cats, c] }); return b;
      }));
      const b = document.createElement('button'); b.type = 'button'; b.textContent = s.customCount ? `Eigene Fragen: ${s.customCount}` : 'Eigene Fragen'; b.setAttribute('aria-pressed', s.customCount > 0); b.onclick = openOwn; $('#sc').append(b);
      layoutHangar(box, n);
    }
    $('#start').disabled = !n;
  },
  question(s, old) {
    for (const p of s.players) {
      const e = $(`.kid[data-id="${p.id}"]`);
      if (!e) { const d = document.createElement('div'); d.className = 'kid'; d.dataset.id = p.id; d.innerHTML = `${headSvg(p.av)}<span>${esc(p.name)}</span>`; $('.crew').append(d); continue; }
      if (p.answered && !e.classList.contains('in')) { e.classList.add('in'); if (old) sound.locked(); }
    }
    $('#done').textContent = `${s.players.filter(p => p.answered).length} von ${s.players.length} haben getippt`;
  },
};

// ---------- Auflösung: alle fliegen zu ihrer Zahl, dann zeigt sich die richtige ----------
let skipCine = null;
function domain(q, res) {
  const sc = q.year ? 100 : Math.abs(q.a) || 1;
  const near = res.map(r => r.guess).filter(g => Math.abs(g - q.a) <= sc * 1.25);
  const all = [q.a, ...near];
  let lo = Math.min(...all), hi = Math.max(...all);
  const pad = Math.max((hi - lo) * .15, sc * (q.year ? .08 : .1));
  lo -= pad; hi += pad;
  if (lo < 0) lo = 0;
  return [lo, hi];
}
async function showReveal(s) {
  sound.music(null);
  const q = s.q, byId = new Map(s.players.map(p => [p.id, p]));
  const res = s.results.filter(r => byId.has(r.id));
  // Reihenfolge wie beim Beitritt, damit die Bahn nicht verrät, wer vorne liegt.
  const lanes = s.players.map(p => res.find(r => r.id === p.id)).filter(Boolean);
  const missing = s.players.filter(p => !lanes.some(r => r.id === p.id)).map(p => esc(p.name));
  const last = s.round >= s.rounds;
  scene.innerHTML = `<div class="res"><p class="qline">${esc(q.q)}</p><div class="stage"></div><div class="axis"></div>
    <div class="pass sum wait"><div><p>Richtig ist</p><p class="big num">${num(q.a, q.year)}${q.u ? ` <small>${esc(q.u)}</small>` : ''}</p></div><div><p>${esc(q.i)}</p>${missing.length ? `<p class="none">Ohne Tipp: ${missing.join(', ')}</p>` : ''}</div><button class="go wait" data-main>${last ? 'Zur Siegerehrung' : 'Weiter'}</button></div></div>`;
  const btn = $('[data-main]', scene); btn.onclick = next;
  const stage = $('.stage'), W = stage.clientWidth, H = stage.clientHeight;
  const [lo, hi] = domain(q, res), L = W * .2, R = W * .93;
  const X = v => L + Math.max(-.04, Math.min(1.04, (v - lo) / (hi - lo))) * (R - L);
  const raw = (hi - lo) / 5, mag = 10 ** Math.floor(Math.log10(raw)), st = Math.max(q.year ? 1 : 0, [1, 2, 5, 10].find(m => m * mag >= raw) * mag);
  let ticks = '';
  for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) ticks += `<span style="left:${X(v)}px">${num(+v.toPrecision(12), q.year)}</span>`;
  $('.axis').innerHTML = ticks;
  const n = Math.max(lanes.length, 1), lh = H / n, u = innerWidth / 100;
  const pw = Math.max(46, Math.min(lh * 1.5, W * .15));
  stage.style.cssText = `--pw:${pw}px;--tf:${Math.max(12, Math.min(lh * .34, Math.min(u, innerHeight * .0178) * 1.8))}px`;
  const els = lanes.map((r, i) => {
    const p = byId.get(r.id), x = X(r.guess), far = r.guess > hi, e = document.createElement('div');
    e.className = 'lane'; e.style.top = lh * (i + .56) + 'px';
    e.innerHTML = `${planeSvg(p.av)}<span class="tag ${x > W * .62 ? 'l' : 'r'}">${esc(p.name)} <b class="num">${num(r.guess, q.year)}${far ? ' »' : ''}</b><em hidden></em></span>`;
    e.style.transform = `translateX(${x}px)`;
    stage.append(e); return { e, x, r };
  });
  const win = lanes.filter(r => r.rank === 1);
  const showBeam = anim => {
    const b = document.createElement('div'); b.className = 'beam'; b.style.left = X(q.a) + 'px'; stage.prepend(b);
    if (anim) b.animate([{ transform: 'scaleY(0)' }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.6,0,.9,.6)' });
    $('.sum').classList.remove('wait');
  };
  const showPoints = () => els.forEach(({ e, r }) => {
    const em = $('em', e); em.hidden = false; em.textContent = `${diffText(r, q)}, +${num(r.points)} m`;
    e.classList.toggle('win', r.rank === 1);
  });
  // Lange Schilder dürfen nie aus dem Bild ragen.
  const fit = () => els.forEach(({ e }) => {
    const t = $('.tag', e); const b = t.getBoundingClientRect(), s0 = stage.getBoundingClientRect();
    if (b.right > s0.right + 4 || b.left < s0.left - 4) { t.classList.toggle('l'); t.classList.toggle('r');
      const c = t.getBoundingClientRect(); if (c.left < s0.left) { t.classList.remove('l'); t.classList.add('r'); t.style.left = 'auto'; t.style.right = `${-(s0.right - e.getBoundingClientRect().left)}px`; } }
  });
  const finish = () => { showPoints(); fit(); btn.classList.remove('wait'); if (!s.sinceMs || document.activeElement === document.body) btn.focus({ preventScroll: true }); };

  if (reduced || s.sinceMs > 6000) { showBeam(false); return finish(); }
  if (!lanes.length) { sound.nobody(); showBeam(true); return finish(); }
  sound.takeoff();
  els.forEach(({ e, x }, i) => {
    e.animate([{ transform: `translateX(${-W * .15}px) rotate(-3deg)` }, { transform: `translateX(${x * .8}px) rotate(1deg)`, offset: .6 }, { transform: `translateX(${x}px)` }], { duration: 2000 + (i % 4) * 130, easing: 'cubic-bezier(.35,.1,.25,1)', fill: 'backwards' });
  });
  await sleep(1900); sound.drumroll(1200);
  await sleep(1200); showBeam(true); sound.reveal();
  await sleep(700); showPoints(); fit();
  await sleep(2300);
  await cutscene(win.map(r => ({ ...r, p: byId.get(r.id) })), q);
  finish();
}

// ---------- Cutscene: wer am nächsten dran war, fliegt durch den Ring mit der Zahl ----------
function list(names) { return names.length < 2 ? names[0] : names.slice(0, -1).join(', ') + ' und ' + names.at(-1); }
function cutscene(win, q) {
  return new Promise(done => {
    const heroes = win.slice(0, 3), n = heroes.length, exact = win[0].tier === 'exakt', W = innerWidth, H = innerHeight;
    const names = win.length > 3 ? `${win.length} Leute` : list(win.map(w => esc(w.p.name)));
    const many = win.length > 1;
    const head = exact ? `${names} ${many ? 'treffen' : 'trifft'} genau!` : `${names} ${many ? 'sind' : 'ist'} am nächsten dran`;
    const same = win.every(w => w.guess === win[0].guess);
    const sub = exact ? `${esc(withUnit(q.a, q))} ist auf den Punkt richtig` : same ? `Tipp ${num(win[0].guess, q.year)}, das ist ${diffText(win[0], q)}` : `Nur ${num(Math.abs(win[0].diff), q.year)} daneben`;
    const size = Math.min(W * .4, H * .66) * [1, .72, .58][n - 1];
    const hx = W * .62, hy = H * .43, hh = H * .52, hw = H * .17;
    const half = back => `<svg viewBox="0 0 100 300" preserveAspectRatio="none"><path d="M50 6A44 144 0 0 ${back ? 0 : 1} 50 294" fill="none" stroke="${back ? '#d99a00' : '#ffd23f'}" stroke-width="13"/><path d="M50 6A44 144 0 0 ${back ? 0 : 1} 50 294" fill="none" stroke="#fff" stroke-width="13" stroke-dasharray="26 34" opacity=".75"/></svg>`;
    // Der hintere Bogen (rechts) liegt unter dem Flugzeug, der vordere (links) darüber: so fliegt es wirklich hindurch.
    cine.innerHTML = `<div class="hoopG" style="position:absolute;inset:0"><div class="sign num" style="left:${hx}px;top:${hy - hh / 2 - H * .125}px;transform:translateX(-50%)">${num(q.a, q.year)}${q.u ? ` <small>${esc(q.u)}</small>` : ''}</div><div class="hoop" style="left:${hx - hw / 2}px;top:${hy - hh / 2}px">${half(false)}</div></div>
      ${heroes.map((h, i) => `<div class="hero" data-i="${i}" style="width:${size}px;left:0;top:${hy - size * .36 + (n > 1 ? (i - (n - 1) / 2) * size * .42 : 0)}px"><div class="bobber" style="animation-delay:${-i * .4}s"><div class="trail"></div>${planeSvg(h.p.av)}</div></div>`).join('')}
      <div class="hoopG" style="position:absolute;inset:0"><div class="hoop" style="left:${hx - hw / 2}px;top:${hy - hh / 2}px">${half(true)}</div></div>
      <div class="cap" hidden><h2>${head}</h2><p>${sub}</p></div><div class="bar t"></div><div class="bar b"></div>`;
    cine.hidden = false; scene.style.visibility = 'hidden';
    sky.set(.12 + .88 * (S.round / S.rounds), 26);
    const anims = [], A = (el, k, o) => { const a = el.animate(k, { fill: 'both', ...o }); anims.push(a); return a; };
    let over = false;
    const end = () => {
      if (over) return; over = true; skipCine = null; cine.onclick = null;
      cine.hidden = true; cine.replaceChildren(); scene.style.visibility = ''; sky.set(.12 + .88 * (S.round / S.rounds)); done();
    };
    cleanup.push(() => { over = true; scene.style.visibility = ''; });
    skipCine = end; cine.onclick = end;
    $$('.bar', cine).forEach((b, i) => A(b, [{ transform: `translateY(${i ? 100 : -100}%)` }, { transform: 'none' }], { duration: 450, easing: EASE }));
    // Vorbeiziehende Wolken geben Tempo.
    for (let i = 0; i < 6; i++) {
      const c = document.createElement('div'); c.className = 'puff'; c.style.top = `${[-8, 62, 20, 74, 5, 50][i]}vh`; c.style.opacity = i % 2 ? .5 : .22;
      i % 2 ? $('.cap', cine).before(c) : cine.prepend(c);
      A(c, [{ transform: `translateX(${W * 1.1}px)` }, { transform: `translateX(${-W * .8}px)` }], { duration: 1500 + (i % 3) * 350, delay: i * 420 });
    }
    // 1. Anflug nah an der Kamera, 2. Ring kommt ins Bild, 3. Durchflug, 4. Ehrenrunde.
    const T = 3000;
    sound.flyby(T);
    $$('.hoopG', cine).forEach(h => A(h, [{ transform: `translateX(${W * .75}px)` }, { transform: 'none' }], { duration: 1500, delay: 1000, easing: EASE }));
    const hit = hx - size * .5, off = i => (n > 1 ? -Math.abs(i - (n - 1) / 2) * size * .35 : 0);
    $$('.hero', cine).forEach((h, i) => {
      A(h, [
        { transform: `translate(${-size * 2.2}px, ${H * .22}px) scale(1.7) rotate(-9deg)`, easing: 'cubic-bezier(.2,.7,.4,1)' },
        { transform: `translate(${W * .1 + off(i)}px, ${H * .05}px) scale(1.35) rotate(-3deg)`, offset: .42, easing: 'ease-in-out' },
        { transform: `translate(${W * .13 + off(i)}px, 0px) scale(1) rotate(0deg)`, offset: .72, easing: 'cubic-bezier(.6,0,.7,.5)' },
        { transform: `translate(${hit + off(i)}px, 0px) scale(1) rotate(0deg)` },
      ], { duration: T });
      if (!exact) return A(h, [{ transform: `translate(${hit + off(i)}px, 0px)` }, { transform: `translate(${W * .5 - size / 2 + off(i) * .4}px, ${-H * .05}px)` }], { duration: 900, delay: T, easing: EASE, fill: 'forwards' });
      A(h, [ // Punktlandung: Looping
        { transform: `translate(${hit + off(i)}px, 0) rotate(0deg)` },
        { transform: `translate(${hit + W * .1}px, ${-H * .12}px) rotate(-90deg)`, offset: .25 },
        { transform: `translate(${hit}px, ${-H * .22}px) rotate(-180deg)`, offset: .5 },
        { transform: `translate(${hit - W * .1}px, ${-H * .12}px) rotate(-270deg)`, offset: .75 },
        { transform: `translate(${W * .5 - size / 2 + off(i) * .4}px, ${-H * .05}px) rotate(-360deg)` },
      ], { duration: 1500, delay: T, fill: 'forwards' });
    });
    later(() => {
      if (over) return;
      sound.fanfare(exact); confetti(cine, exact ? 3 : 1.5, hx / W, hy / H);
      $$('.hoopG', cine).forEach(h => A(h, [{ transform: 'none' }, { transform: `translateX(${-W * 1.2}px)` }], { duration: 1100, delay: 120, easing: 'cubic-bezier(.5,0,.9,.6)' }));
    }, T - 120);
    later(() => {
      if (over) return;
      const c = $('.cap', cine); c.hidden = false;
      A(c, [{ opacity: 0, transform: 'translateY(6vh)' }, { opacity: 1, transform: 'none' }], { duration: 450, easing: EASE });
      sky.set(.12 + .88 * (S.round / S.rounds), 8);
    }, T + (exact ? 900 : 350));
    later(end, T + (exact ? 5000 : 3900));
  });
}

function confetti(parent, power, ox = .5, oy = .35) {
  if (reduced) return;
  const c = document.createElement('canvas'); c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:40';
  c.width = innerWidth; c.height = innerHeight; parent.append(c);
  const g = c.getContext('2d'), cols = PLANES.map(p => p[0]), M = innerHeight / 700;
  const bits = Array.from({ length: Math.round(70 * power) }, () => { const a = Math.random() * 6.3, v = (3 + Math.random() * 10) * M; return { x: ox * c.width, y: oy * c.height, vx: Math.cos(a) * v * 1.3, vy: Math.sin(a) * v - 5 * M, r: Math.random() * 6, s: (5 + Math.random() * 7) * M, c: cols[Math.floor(Math.random() * cols.length)] }; });
  const t0 = performance.now(); let last = t0;
  const f = t => {
    const k = Math.min(3, (t - last) / 16.7); last = t;
    g.clearRect(0, 0, c.width, c.height); g.globalAlpha = Math.max(0, Math.min(1, (4200 - (t - t0)) / 900));
    for (const b of bits) { b.vx *= .985 ** k; b.vy = b.vy * .985 ** k + .16 * M * k; b.x += b.vx * k; b.y += b.vy * k; b.r += .13 * k; g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.scale(1, Math.cos(b.r * 1.7)); g.fillStyle = b.c; g.fillRect(-b.s / 2, -b.s / 3, b.s, b.s * .66); g.restore(); }
    t - t0 < 4200 && c.isConnected ? requestAnimationFrame(f) : c.remove();
  };
  requestAnimationFrame(f);
}

// ---------- Eigene Fragen ----------
function openOwn() { drawOwn(); $('#oerr').textContent = ''; $('#own').showModal(); }
function saveOwn() { store.set('own', own); net.send({ t: 'settings', settings: { custom: own } }); drawOwn(); }
function drawOwn() {
  $('#ownList').replaceChildren(...own.map((o, i) => {
    const li = document.createElement('li'), t = document.createElement('span'), b = document.createElement('button');
    t.textContent = `${o.q} (${withUnit(o.a, o)})`; b.type = 'button'; b.textContent = 'Löschen'; b.onclick = () => { own.splice(i, 1); saveOwn(); };
    li.append(t, b); return li;
  }));
}
/** Deutsche Schreibweise: 1.500 ist tausendfünfhundert, 1,5 ist eineinhalb. */
const parseDe = s => { s = s.trim().replace(/\s/g, ''); if (!/^(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/.test(s)) return NaN; return Number(s.replace(/\./g, '').replace(',', '.')); };
$('#oadd').onclick = () => {
  const q = $('#oq').value.trim(), a = parseDe($('#oa').value);
  const err = !q ? 'Schreib noch deine Frage auf.' : !Number.isFinite(a) || a > 1e15 ? 'Die Antwort muss eine Zahl sein, zum Beispiel 42 oder 1,5.' : own.length >= 40 ? 'Mehr als 40 eigene Fragen passen nicht rein.' : '';
  $('#oerr').textContent = err; if (err) return;
  own.push({ q, a, u: $('#oy').checked ? '' : $('#ou').value.trim(), year: $('#oy').checked, i: '' });
  ['#oq', '#oa', '#ou'].forEach(i => ($(i).value = '')); $('#oy').checked = false; $('#oq').focus(); saveOwn();
};
$('#ownForm').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); $('#oadd').click(); } });
