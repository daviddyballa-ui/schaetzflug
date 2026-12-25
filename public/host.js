import { $, $$, esc, num, withUnit, diffText, connect, store, reduced, uuid, standings } from './common.js';
import { headSvg, planeSvg, figureSvg, PLANES } from './art.js';
import { createSky } from './sky.js';
import { logoSvg } from './logo.js';
import { qrSvg } from './vendor.js';
import { BASE } from './config.js';
import { sound } from './sound.js';
import { playCutscene } from './cine.js?v=5';
import { playFinale } from './finale.js';
import { t, lang, setLang, firstLang, langMenu, localQ, serverText, seps } from './i18n.js';

await setLang(firstLang(store.get('lang')));

const scene = $('#scene'), cine = $('#cine'), sky = createSky($('#sky'));
let S = null, shown = '', opening = false, cats = [], cleanup = [], own = store.get('own', []), roomKey = store.get('host');
if (new URLSearchParams(location.search).has('neu')) { roomKey = null; history.replaceState(null, '', location.pathname); } // „Neues Spiel starten“ auf der Startseite
const sleep = ms => new Promise(r => later(r, ms));
const later = (f, ms) => { const t = setTimeout(f, ms); cleanup.push(() => clearTimeout(t)); return t; };
const every = (f, ms) => { const t = setInterval(f, ms); cleanup.push(() => clearInterval(t)); };
const EASE = 'cubic-bezier(.22,.8,.3,1)';

// ---------- Verbindung ----------
const net = connect({
  onOpen() { roomKey ? net.send({ t: 'resumeHost', ...roomKey }) : create(); },
  onStatus(ok) { $('#net').hidden = ok; $('#net').textContent = t`Verbindung weg. Ich versuche es weiter.`; },
  onMessage(m) {
    if (m.t === 'gone') { roomKey = null; store.set('host', null); create(); }
    if (m.t === 'created') { opening = false; roomKey = { pin: m.pin, token: m.token }; store.set('host', roomKey); cats = m.categories; newTopics(); }
    if (m.t === 'error' && m.text) { $('#net').textContent = serverText(m.text); $('#net').hidden = false; }
    if (m.t === 'state') show(m);
  },
});
/** Beim Zurückkommen gilt die Sprache der Runde. */
function show(m) {
  const l = m.settings.lang ?? 'de';
  if (l !== lang && !draft) return setLang(l).then(() => { drawLang(); shown = ''; show(m); });
  update({ ...m, q: localQ(m.q) });
}
/** Kennung für „Bisher gewonnen“: gilt für diesen Browser. */
const club = store.get('club') || uuid(); store.set('club', club);
/** Kommt ein Thema neu dazu, ist es gleich an, auch wenn hier noch eine ältere Auswahl gespeichert ist. */
function newTopics() {
  const known = store.get('topics', ['Weihnachten', 'Tiere', 'Mensch', 'Welt', 'Weltall', 'Alltag', 'Sport & Technik', 'Geschichte', 'Deutschland', 'Film & Musik']), saved = store.get('settings'), add = cats.filter(c => !known.includes(c));
  store.set('topics', cats);
  if (!add.length || !saved?.cats) return;
  const all = [...new Set([...saved.cats, ...add])]; store.set('settings', { ...saved, cats: all }); net.send({ t: 'settings', settings: { cats: all } });
}
function create() { net.send({ t: 'create', club, seen: store.get('seen', []), settings: { rounds: 20, mode: 'mix', ...store.get('settings', {}), lang, custom: own } }); }
const next = () => { sound.unlock(); net.send({ t: 'next', from: S.phase }); };

// ---------- Rahmen ----------
// Fokus abgeben, sonst schaltet Enter danach den Ton statt das Spiel weiter.
$('#mute').onclick = e => { sound.toggle(); if (e.detail) e.currentTarget.blur(); };
sound.onchange = () => {
  const b = $('#mute'), label = sound.on ? t`Ton: an` : t`Ton: aus`;
  b.innerHTML = `<svg viewBox="0 0 24 24" width="1.6em" height="1.6em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9z" fill="currentColor" stroke-linejoin="round"/>${sound.on ? '<path d="M15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>' : '<path d="M16 9.500l5 5M21 9.500l-5 5"/>'}</svg>`;
  b.title = label; b.setAttribute('aria-label', label);
};
sound.onchange();
// Jede Bedienung gibt den Ton frei, nur nicht der Ton-Knopf: Der entscheidet selbst.
const freeSound = e => { if (!e.target.closest?.('#mute')) sound.unlock(); };
/** Eigene Rückfrage statt confirm(): Das zeigen manche Browser gar nicht an, dann passiert beim Klick einfach nichts. */
function ask(text, yes) {
  const d = $('#ask');
  if (d.open) return Promise.resolve(false);
  $('#askText').textContent = text; $('#askYes').textContent = yes; d.returnValue = ''; d.showModal();
  return new Promise(ok => d.addEventListener('close', () => ok(d.returnValue === 'ja'), { once: true }));
}
function drawLang() { sound.onchange(); $('#langs').innerHTML = langMenu(); }
drawLang();
$('#langs').onchange = async e => {
  store.set('lang', e.target.value); await setLang(e.target.value); drawLang();
  if (S?.phase !== 'lobby') return;
  change({ lang }); shown = ''; update(S);
};
$('#fresh').onclick = async e => {
  e.currentTarget.blur();
  if (opening) return;
  if (S && (S.players.length || S.phase !== 'lobby') && !await ask(t`Das jetzige Spiel endet hier. Danach scannen alle den neuen QR-Code.`, t`Neue Lobby öffnen`)) return;
  opening = true; skipCine?.(); clearTimeout(draftEnd); draft = null; create();
};
$('#full').onclick = e => { if (e.detail) e.currentTarget.blur(); document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(); };
addEventListener('pointerdown', freeSound);
addEventListener('keydown', e => {
  freeSound(e);
  if ($('dialog[open]') || e.repeat) return;
  if (e.key === 'f') return $('#full').click();
  if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('button,input')) {
    e.preventDefault();
    if (skipCine) return skipCine();
    $('[data-main]:not(:disabled):not(.wait)', scene)?.click();
  }
});

/** Schrift so groß wie möglich, ohne dass etwas aus der Karte ragt. */
function fitText(box, max, min) {
  const t = $('.txt', box), fig = $('figure', box), css = getComputedStyle(box), pad = parseFloat(css.paddingTop) * 2 + (fig && css.flexDirection !== 'row' ? fig.offsetHeight + parseFloat(css.rowGap) : 0);
  for (let q = max; q >= min; q -= .2) { box.style.setProperty('--q', q); if (t.offsetHeight <= box.clientHeight - pad && t.scrollWidth <= t.clientWidth) return; }
}

let got = 0, busy = false, stale = false; // Ankunft des letzten Stands; Auflösung läuft gerade; Fenster hat sich dabei geändert
/** Nach neuer Fenstergröße alles neu ausmessen, ohne Animationen zu wiederholen. */
function rebuild() {
  if (!S || S.phase === 'intro') return;
  if (S.phase === 'lobby') return layoutHangar($('.hangar'), S.players.length);
  if (S.phase === 'question') return fitText($('.ask .pass'), 6.4, 2.6);
  if (busy) { stale = true; return; }
  shown = ''; update({ ...S, sinceMs: Math.max(9999, S.sinceMs + performance.now() - got) });
}
let resizing;
addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(rebuild, 150); });

function update(s) {
  if (S && S.pin !== s.pin) shown = ''; // neue Lobby: alles neu aufbauen, auch wenn vorher schon eine Lobby zu sehen war
  const old = S; S = s; got = performance.now();
  const key = s.phase + s.round;
  if (key !== shown) {
    cleanup.forEach(f => f()); cleanup = []; skipCine = null; busy = stale = false;
    shown = key;
    $('#hud').hidden = false; $('#langs').hidden = s.phase !== 'lobby';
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
      <section class="pass"><div class="head"><h1>${logoSvg()}</h1><p>${t`QR-Code scannen oder PIN eingeben.`}</p></div><div class="perf"></div>
        <div class="joinbox"><div class="qr" role="img" aria-label="${t`QR-Code zum Mitspielen`}"></div><p class="url">${esc(BASE.replace(/^https?:\/\/|\/$/g, ''))}</p><p class="pin mono">${s.pin.slice(0, 3)} ${s.pin.slice(3)}</p></div></section>
      <section class="field"><div class="fhead"><h2 id="count"></h2><p id="wins"></p></div><div class="hangar"></div>
        <div class="pass setup"><div class="opts"><div><span>${t`Fragen`}</span><div class="seg" id="sr"></div></div><div><span>${t`Zeit`}</span><div class="seg" id="st"></div></div><div><span>${t`Modus`}</span><div class="seg" id="sm"></div></div></div><button class="go" data-main id="start">${t`Abflug`}</button><div class="seg topics" id="sc" role="group" aria-label="${t`Themen`}"></div></div></section></div>`;
    $('#start').onclick = next;
    qrSvg(`${BASE}?pin=${s.pin}&lang=${lang}`, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#14213d', light: '#0000' } }).then(svg => { if ($('.qr')) $('.qr').innerHTML = svg; });
    $('#wins').textContent = s.wins.length ? t`Bisher gewonnen: ${s.wins.map(w => `${w.name} ${w.n}×`).join(', ')}` : '';
    live.lobby(s, null);
  },
  intro(s) {
    sound.music(null); sound.takeoff();
    scene.innerHTML = `<div class="intro"><p>${s.double ? `<b class="twice">${t`Finale: Diese Frage zählt doppelt`}</b>` : t`Frage ${s.round} von ${s.rounds}`}</p><h2>${esc(s.q.cat)}</h2><p class="iq">${esc(s.q.q)}</p>${s.q.pick ? `<p class="fast">${t`Vier Antworten: Wer schnell richtig tippt, fliegt höher.`}</p>` : ''}</div>`;
    if (s.q.img) new Image().src = s.q.img; // schon laden, damit es mit der Frage erscheint
  },
  question(s) {
    sound.music('question');
    const end = performance.now() + s.duration - s.sinceMs;
    const pilot = s.players.toSorted((a, b) => b.score - a.score)[0];
    scene.innerHTML = `<div class="ask"><div class="pass ${s.q.img ? 'pic' : ''}"><div class="txt"><p class="cat">${esc(s.q.cat)}</p><h2>${esc(s.q.q)}</h2><p class="unit">${s.q.o ? '' : s.q.year ? t`Gesucht ist eine Jahreszahl.` : s.q.u ? t`Antwort in ${`<b>${esc(s.q.u)}</b>`}` : t`Gesucht ist eine Zahl.`}</p></div>${s.q.img ? `<figure><img class="bg" src="${esc(s.q.img)}" alt=""><img src="${esc(s.q.img)}" alt=""><figcaption><a href="./bilder.html" target="_blank" tabindex="-1">${esc(s.q.credit)}</a></figcaption></figure>` : ''}</div>${s.q.o ? `<div class="tiles">${s.q.o.map((v, i) => tile(s.q, v, i)).join('')}</div>` : ''}
      <div class="runway"><div class="strip"><i></i>${pilot ? planeSvg(pilot.av) : ''}</div><span class="secs mono"></span></div>
      <div class="crew ${s.players.length > 10 ? 'many' : ''}">${s.players.map(p => `<div class="kid" data-id="${p.id}">${headSvg(p.av)}<span>${esc(p.name)}</span></div>`).join('')}</div>
      <div class="foot"><span id="done"></span><button class="plain" id="now">${t`Jetzt auflösen`}</button></div></div>`;
    $('#now').onclick = next;
    const pic = $('.ask figure img:not(.bg)'); if (pic) pic.onerror = () => { $('.ask figure')?.remove(); $('.ask .pass')?.classList.remove('pic'); fitText($('.ask .pass'), 6.4, 2.6); };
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
    scene.innerHTML = `<div class="board"><div class="air"></div><div class="bfoot"><span>${s.round + 1 === s.rounds ? t`Die nächste Frage ist das Finale und zählt doppelt.` : t`Noch ${s.rounds - s.round} Fragen`}</span><button class="plain" id="stop">${t`Spiel hier beenden`}</button><button class="go" data-main>${t`Nächste Frage`}</button></div></div>`;
    $('[data-main]').onclick = next;
    $('#stop').onclick = async () => await ask(t`Jetzt aufhören und gleich zur Siegerehrung?`, t`Zur Siegerehrung`) && net.send({ t: 'next', from: 'board', end: true });
    if (n > 10) return boardList(s, ps);
    const air = $('.air'), W = air.clientWidth, H = air.clientHeight, u = parseFloat(getComputedStyle(document.body).fontSize) / 1.5;
    const slot = Math.min(W * .94 / Math.max(n, 1), u * 22), pw = slot * .86, word = Math.max(...ps.flatMap(p => p.name.split(/[\s-]+/).map(w => w.length))), cf = Math.max(12, Math.min(u * 1.7, slot / 6.5, pw * 1.5 / word)), long = ps.some(p => p.name.length * cf * .6 > pw * .94), colH = pw * .625 + cf * 1.25 * (long ? 3 : 2) + u * 1;
    const top = Math.max(1000, ...ps.map(p => p.score)), room = Math.max(10, H - colH - u);
    // Spät im Spiel sind alle hoch oben. Dann zählt der Ausschnitt, in dem man die Abstände noch sieht.
    const low = Math.min(...ps.map(p => p.prev)), base = low > top * .4 ? low - (top - low) * .15 : 0;
    const y = v => (v - base) / (top - base) * room;
    const step = [100, 250, 500, 1000, 2000, 2500, 5000].find(x => (top - base) / x <= 5) || 10000;
    let html = '';
    for (let v = Math.ceil(base / step) * step; v <= top; v += step) html += `<div class="lvl" style="bottom:${y(v)}px">${num(v)} m</div>`;
    air.innerHTML = html + ps.map((p, i) => `<div class="col ${p.score === ps[0].score && p.score ? 'lead' : ''}" style="width:${pw}px;left:${(W - slot * n) / 2 + slot * i + (slot - pw) / 2}px;--cf:${cf}px">${planeSvg(p.av)}<div class="who"><span>${esc(p.name)}</span><b class="num" data-v></b></div></div>`).join('');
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
  async final(s) {
    const { ps, best, champs, top } = standings(s.players), fresh = s.sinceMs < 3000 && !reduced, many = ps.length > 10;
    const title = !best ? t`Heute hebt niemand ab` : champs.length > 3 ? t`${champs.length} Leute gewinnen!` : wins(champs.map(p => esc(p.name)));
    // Aufgestellt wird wie im Sport: Zweiter, Erster, Dritter.
    const order = [3, 1, 0, 2, 4].map(i => top[i]).filter(Boolean);
    scene.innerHTML = `<div class="podium ${many ? 'many' : ''}"><section class="champ"><h2>${title}</h2><div class="steps">${order.map(p => `<div class="step p${p.place}"><div class="stand">${figureSvg(p.av, p.place === 1 ? 'cheer' : '')}</div><div class="block"><b>${p.place}</b><span>${esc(p.name)}</span><em class="num">${num(p.score)} m</em></div></div>`).join('')}</div></section>
      <section class="pass rank"><h3>${t`Rangliste`}</h3><ol>${ps.map(p => `<li><span class="num">${p.place}</span>${many ? '' : headSvg(p.av)}<span class="nm">${esc(p.name)}</span><b class="num">${num(p.score)} m</b></li>`).join('')}</ol><button class="go" data-main>${t`Noch ein Flug`}</button></section></div>`;
    $('[data-main]').onclick = next;
    const ol = $('.rank ol'), champ = $('.champ'), h2 = $('h2', champ), uu = Math.min(innerWidth / 100, innerHeight * .0178);
    const fit = () => {
      for (let f = 1.9; f >= .8; f -= .05) { ol.style.setProperty('--rf', f); if (ol.scrollHeight <= ol.clientHeight && $$('.nm', ol).every(e => e.scrollWidth <= e.clientWidth)) break; }
      // Überschrift nur so groß, dass sie über den Köpfen Platz hat.
      for (let f = 4.6; f >= 2; f -= .2) { champ.style.setProperty('--hf', f); if (h2.offsetHeight <= champ.clientHeight - uu * 41) break; }
    };
    fit(); document.fonts.ready.then(() => ol.isConnected && fit());
    if (!best) return sound.nobody();
    if (!fresh) return sound.music('lobby');
    // Erst der Film, dann stehen alle auf dem Treppchen.
    sound.music(null); busy = true; scene.style.visibility = 'hidden';
    const show = playFinale({ root: cine, top: top.map(p => ({ av: p.av, name: p.name, place: p.place, points: num(p.score) })), everyone: s.players.map(p => p.av), title: champs.length > 3 ? t`${champs.length} Leute gewinnen!` : wins(champs.map(p => p.name.replace(/ /g, '\u00a0'))), sound, sky });
    skipCine = cine.onclick = show.skip;
    cleanup.push(() => { show.skip(); scene.style.visibility = ''; });
    const early = await show.finished;
    if (!champ.isConnected) return; // inzwischen ging es weiter
    skipCine = cine.onclick = null; scene.style.visibility = ''; busy = false;
    if (stale) return rebuild();
    if (early) sound.finale();
    const hide = (el, delay, from) => el.animate([{ opacity: 0, ...from }, { opacity: 1, transform: 'none' }], { duration: 550, delay, easing: 'cubic-bezier(.2,1.3,.4,1)', fill: 'backwards' });
    $$('.step').forEach((e, i) => { const t = (top.length - 1 - top.indexOf(order[i])) * 170; e.animate([{ transform: 'translateY(110%)' }, { transform: 'none' }], { duration: 600, delay: t, easing: EASE, fill: 'backwards' }); hide($('.stand', e), t + 380, { transform: 'translateY(-60%)' }); });
    hide(h2, 500, { transform: 'scale(.6)' }); hide($('.rank'), 800, { transform: 'translateX(20%)' });
    confetti(document.body, 3, .3, .3); later(() => confetti(document.body, 2, .55, .25), 1200); later(() => sound.music('lobby'), early ? 5000 : 1800);
  },
};

/** Viele Mitspieler: zwei Spalten mit großer Schrift statt winziger Flugzeuge. */
function boardList(s, ps) {
  const n = ps.length, half = Math.ceil(n / 2), place = p => ps.findIndex(x => x.score === p.score) + 1;
  $('.air').innerHTML = `<ol class="blist" style="--rows:${half}">${ps.map(p => `<li class="${place(p) === 1 && p.score ? 'lead' : ''}"><span class="num">${place(p)}</span>${headSvg(p.av)}<span class="nm">${esc(p.name)}</span><em class="num">+${num(p.score - p.prev)}</em><b class="num">${num(p.score)} m</b></li>`).join('')}</ol>`;
  if (s.sinceMs > 3000 || reduced) return;
  sound.climb();
  $$('.blist li').forEach((e, i) => e.animate([{ opacity: 0, transform: 'translateY(40%)' }, { opacity: 1, transform: 'none' }], { duration: 350, delay: (n - 1 - i) * 60, easing: EASE, fill: 'backwards' }));
}

function change(patch) {
  draft = { ...(draft ?? S.settings), ...patch }; store.set('settings', draft); net.send({ t: 'settings', settings: { ...draft, custom: own } });
  clearTimeout(draftEnd); draftEnd = setTimeout(() => { draft = null; if (S.phase === 'lobby') live.lobby(S, S); }, 2500);
}
let draft = null, draftEnd; // gerade geänderte Einstellungen, bis der Server nachgezogen hat

/** Spaltenzahl suchen, bei der alle Flugzeuge so groß wie möglich ins Feld passen. */
function layoutHangar(box, n) {
  const W = box.clientWidth, H = box.clientHeight, u = Math.min(innerWidth / 100, innerHeight * .0178);
  let best = [0, 1];
  for (let c = 1; c <= 7; c++) { const rows = Math.ceil(Math.max(n, 3) / c), w = Math.min(W / c - u, (H / rows - u * 3.6) / .66); if (w > best[0]) best = [w, c]; }
  box.style.setProperty('--cols', best[1]); box.style.setProperty('--mw', Math.min(best[0], u * 21) + 'px');
}

const live = {
  lobby(s, old) {
    const box = $('.hangar'), n = s.players.length;
    if (old && n > old.players.length) sound.join();
    $('#count').textContent = n ? (n === 1 ? t`${n} ist startklar` : t`${n} sind startklar`) : t`Wer fliegt mit?`;
    layoutHangar(box, n);
    const sig = p => p.id + p.name + JSON.stringify(p.av);
    const have = new Map($$('.mate', box).map(e => [e.dataset.id, e]));
    for (const p of s.players) {
      let e = have.get(p.id); have.delete(p.id);
      if (!e) {
        e = document.createElement('button'); e.className = 'mate'; e.dataset.id = p.id; e.type = 'button';
        e.title = t`${p.name} aus dem Spiel nehmen`;
        e.onclick = async () => await ask(t`${p.name} aus dem Spiel nehmen?`, t`Rausnehmen`) && net.send({ t: 'kick', id: p.id });
        box.append(e);
      }
      if (e.sig !== sig(p)) { e.sig = sig(p); e.innerHTML = `${planeSvg(p.av)}<b>${esc(p.name)}</b>`; }
      e.classList.toggle('off', !p.on);
    }
    have.forEach(e => e.remove());
    const cur = () => draft ?? S.settings, conf = cur();
    const set = patch => { change(patch); live.lobby(S, S); };
    const seg = (id, vals, cur, key, txt) => {
      $(id).replaceChildren(...vals.map(v => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt(v); b.setAttribute('aria-pressed', v === cur); b.onclick = () => set({ [key]: v }); return b; }));
    };
    const sSig = JSON.stringify([conf.rounds, conf.seconds, conf.mode, conf.cats]) + s.customCount;
    if (box.sSig !== sSig) {
      const act = document.activeElement, group = act?.closest('.seg')?.id, spot = group ? [...act.parentNode.children].indexOf(act) : -1;
      box.sSig = sSig;
      seg('#sr', [5, 7, 10, 15, 20], conf.rounds, 'rounds', v => v);
      seg('#st', [20, 30, 45, 60], conf.seconds, 'seconds', v => v + ' s');
      seg('#sm', ['mix', 'guess', 'pick'], conf.mode ?? 'guess', 'mode', v => ({ mix: t`Mix`, guess: t`Schätzen`, pick: t`4 Antworten` })[v]);
      $('#sc').replaceChildren(...cats.filter(c => lang === 'de' || c !== 'Deutschland').map(c => {
        const b = document.createElement('button'), on = conf.cats.includes(c); b.type = 'button'; b.textContent = t(c); b.setAttribute('aria-pressed', on);
        b.onclick = () => set({ cats: on ? cur().cats.filter(x => x !== c) : [...cur().cats, c] }); return b;
      }));
      const b = document.createElement('button'); b.type = 'button'; b.textContent = s.customCount ? t`Eigene Fragen: ${s.customCount}` : t`Eigene Fragen`; b.setAttribute('aria-pressed', s.customCount > 0); b.onclick = openOwn; $('#sc').append(b);
      if (group) document.getElementById(group).children[spot]?.focus({ preventScroll: true });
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
    $('#done').textContent = t`${s.players.filter(p => p.answered).length} von ${s.players.length} haben getippt`;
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
const tile = (q, v, i, extra = '') => `<div class="tile p${i}"><b>${'ABCD'[i]}</b><p style="--n:${Math.max(6, num(v, q.year).length)}"><span>${num(v, q.year)}</span>${q.u ? ` <small>${esc(q.u)}</small>` : ''}</p>${extra}</div>`;
const secs = ms => num(Math.round(ms / 100) / 10);
/** Auflösung bei vier Antworten: erst sieht man, wer was gewählt hat, dann leuchtet die richtige auf. */
async function showPicks(s) {
  sound.music(null);
  const q = s.q, byId = new Map(s.players.map(p => [p.id, p])), res = s.results.filter(r => byId.has(r.id)), right = res.filter(r => r.tier === 'richtig');
  const missing = s.players.filter(p => !res.some(r => r.id === p.id)).map(p => esc(p.name));
  const chosen = v => `<div class="who">${s.players.map(p => res.find(r => r.id === p.id)).filter(r => r?.guess === v).map(r => `<span>${headSvg(byId.get(r.id).av)}<i>${esc(byId.get(r.id).name)}${r.tier === 'richtig' ? `<em class="wait">${secs(r.ms)} s, +${num(r.points)} m</em>` : ''}</i></span>`).join('')}</div>`;
  scene.innerHTML = `<div class="res"><p class="qline">${esc(q.q)}</p><div class="tiles big">${q.o.map((v, i) => tile(q, v, i, chosen(v))).join('')}</div>
    <div class="pass sum wait"><div><p>${t`Richtig ist`}</p><p class="big num">${num(q.a, q.year)}${q.u ? ` <small>${esc(q.u)}</small>` : ''}</p></div><div><p>${esc(q.i)}</p>${missing.length ? `<p class="none">${t`Ohne Tipp: ${missing.join(', ')}`}</p>` : ''}</div><button class="go wait" data-main>${s.round >= s.rounds ? t`Zur Siegerehrung` : t`Weiter`}</button></div></div>`;
  const btn = $('[data-main]', scene); btn.onclick = next;
  // Viele auf einer Antwort: Köpfe und Namen schrumpfen, bis alle in die Kachel passen.
  // Erst etwas kleiner, dann ohne die Zeiten, dann noch kleiner.
  for (const e of $$('.tile', scene)) for (const [crowd, k] of [[0, 1], [0, .9], [0, .8], [0, .7], [1, .9], [1, .8], [1, .7], [1, .6], [1, .5], [1, .4], [1, .32]]) {
    e.classList.toggle('crowd', !!crowd); e.style.setProperty('--k', k); if (e.scrollHeight <= e.clientHeight) break;
  }
  const open = () => { $$('.tile', scene).forEach((e, i) => e.classList.add(q.o[i] === q.a ? 'right' : 'wrong')); $$('.tile em', scene).forEach(e => e.classList.remove('wait')); $('.sum').classList.remove('wait'); };
  const finish = () => { btn.classList.remove('wait'); if (!s.sinceMs || document.activeElement === document.body) btn.focus({ preventScroll: true }); };
  if (reduced || s.sinceMs > 6000) { open(); return finish(); }
  busy = true; await sleep(500); sound.drumroll(1200); await sleep(1300);
  if (!btn.isConnected) return;
  open(); right.length ? sound.reveal() : sound.nobody();
  await sleep(2600);
  if (right.length && btn.isConnected) {
    const second = right.find(r => r.rank === 2);
    await cutscene(right.filter(r => r.rank === 1).map(r => ({ ...r, p: byId.get(r.id) })), q, second && byId.get(second.id));
  }
  if (!btn.isConnected) return;
  busy = false; stale ? rebuild() : finish();
}
async function showReveal(s) {
  if (s.q.o) return showPicks(s);
  sound.music(null);
  const q = s.q, byId = new Map(s.players.map(p => [p.id, p]));
  const res = s.results.filter(r => byId.has(r.id));
  // Reihenfolge wie beim Beitritt, damit die Bahn nicht verrät, wer vorne liegt.
  const lanes = s.players.map(p => res.find(r => r.id === p.id)).filter(Boolean);
  const missing = s.players.filter(p => !lanes.some(r => r.id === p.id)).map(p => esc(p.name));
  const last = s.round >= s.rounds;
  scene.innerHTML = `<div class="res"><p class="qline">${esc(q.q)}</p><div class="stage"></div><div class="axis"></div>
    <div class="pass sum wait"><div><p>${t`Richtig ist`}</p><p class="big num">${num(q.a, q.year)}${q.u ? ` <small>${esc(q.u)}</small>` : ''}</p></div><div><p>${esc(q.i)}</p>${missing.length ? `<p class="none">${t`Ohne Tipp: ${missing.join(', ')}`}</p>` : ''}</div><button class="go wait" data-main>${last ? t`Zur Siegerehrung` : t`Weiter`}</button></div></div>`;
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
    const p = byId.get(r.id), x = X(r.guess), far = r.guess > hi, low = r.guess < lo, e = document.createElement('div');
    e.className = 'lane'; e.style.top = lh * (i + .56) + 'px';
    e.innerHTML = `${planeSvg(p.av)}<span class="tag ${x > W * .62 ? 'l' : 'r'}">${esc(p.name)} <b class="num">${low ? '« ' : ''}${num(r.guess, q.year)}${far ? ' »' : ''}</b><em hidden></em></span>`;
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
  // Schilder stehen neben dem Flugzeug, wo Platz ist. Reicht er auf keiner Seite, wird die Schrift kleiner.
  const fit = () => els.forEach(({ e, x }) => {
    const t = $('.tag', e); t.style.fontSize = '';
    const need = t.offsetWidth, right = W - x - u * 1.2, left = x - pw - u * .8;
    const side = need <= (t.classList.contains('l') ? left : right) ? t.classList.contains('l') : left > right;
    t.classList.toggle('l', side); t.classList.toggle('r', !side);
    const room = side ? left : right;
    if (need > room) t.style.fontSize = Math.max(11, parseFloat(getComputedStyle(t).fontSize) * room / need * .98) + 'px';
  });
  const finish = () => { showPoints(); fit(); btn.classList.remove('wait'); if (!s.sinceMs || document.activeElement === document.body) btn.focus({ preventScroll: true }); };

  if (reduced || s.sinceMs > 6000) { showBeam(false); return finish(); }
  if (!lanes.length) { sound.nobody(); showBeam(true); return finish(); }
  busy = true; sound.takeoff();
  els.forEach(({ e, x }, i) => {
    e.animate([{ transform: `translateX(${-W * .15}px) rotate(-3deg)` }, { transform: `translateX(${x * .8}px) rotate(1deg)`, offset: .6 }, { transform: `translateX(${x}px)` }], { duration: 2000 + (i % 4) * 130, easing: 'cubic-bezier(.35,.1,.25,1)', fill: 'backwards' });
  });
  await sleep(1900); sound.drumroll(1200);
  await sleep(1200); showBeam(true); sound.reveal();
  await sleep(700); showPoints(); fit();
  await sleep(2300);
  const second = lanes.find(r => r.rank === 2);
  await cutscene(win.map(r => ({ ...r, p: byId.get(r.id) })), q, second && byId.get(second.id));
  if (!btn.isConnected) return; // inzwischen ging es weiter
  busy = false;
  stale ? rebuild() : finish();
}

// ---------- Cutscene: wer am nächsten dran war, fliegt durch den Ring mit der Zahl ----------
function list(names) { return names.length < 2 ? names[0] : t`${names.slice(0, -1).join(', ')} und ${names.at(-1)}`; }
const wins = names => (names.length > 1 ? t`${list(names)} gewinnen!` : t`${names[0]} gewinnt!`);
// Jede Runde eine andere Szene. Der Startpunkt hängt an der PIN, damit nicht jedes Spiel gleich beginnt.
let lastKind = '';
function sceneKind(duel) {
  const pool = duel ? ['ram', 'loop', 'storm', 'turbo', 'race', 'spiral', 'stall'] : ['storm', 'dive', 'ring'];
  let i = (+S.pin + S.round) % pool.length; if (pool[i] === lastKind) i = (i + 1) % pool.length;
  return (lastKind = pool[i]);
}
async function cutscene(win, q, second) {
  const exact = win[0].tier === 'exakt', spot = win.every(w => !w.diff), many = win.length > 1;
  const names = win.length > 3 ? t`${win.length} Leute` : list(win.map(w => w.p.name.replace(/ /g, '\u00a0')));
  const same = win.every(w => w.guess === win[0].guess), rival = many ? null : second, kind = sceneKind(!!rival);
  scene.style.visibility = 'hidden';
  const show = playCutscene({
    root: cine, heroes: win.slice(0, 3).map(w => w.p.av), kind, rival: rival?.av, names: rival ? [rival.name, win[0].p.name] : [],
    answerText: num(q.a, q.year), unit: q.u || '', exact, sound, sky,
    title: q.o ? (many ? t`${names} waren am schnellsten!` : t`${names} war am schnellsten!`) : exact ? (spot ? (many ? t`${names} treffen genau!` : t`${names} trifft genau!`) : many ? t`${names} treffen fast genau!` : t`${names} trifft fast genau!`) : many ? t`${names} sind am nächsten dran` : t`${names} ist am nächsten dran`,
    subtitle: q.o ? t`Richtig nach ${secs(win[0].ms)} Sekunden` : spot ? t`${withUnit(q.a, q)} ist auf den Punkt richtig` : same ? t`Tipp ${num(win[0].guess, q.year)}, das ist ${diffText(win[0], q)}` : t`Nur ${num(Math.abs(win[0].diff), q.year)} daneben`,
    altitude: .12 + .88 * (S.round / S.rounds),
  });
  skipCine = cine.onclick = show.skip;
  cleanup.push(() => { show.skip(); scene.style.visibility = ''; });
  await show.finished;
  skipCine = cine.onclick = null; scene.style.visibility = '';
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
    const li = document.createElement('li'), txt = document.createElement('span'), b = document.createElement('button');
    txt.textContent = `${o.q} (${withUnit(o.a, o)})`; b.type = 'button'; b.textContent = t`Löschen`; b.onclick = () => { own.splice(i, 1); saveOwn(); };
    li.append(txt, b); return li;
  }));
}
/** Deutsche Schreibweise: 1.500 ist tausendfünfhundert, 1,5 ist eineinhalb. */
const parseDe = s => { s = s.trim().replace(/\s/g, ''); if (seps().dec === '.') s = s.replace(/[.,]/g, c => (c === '.' ? ',' : '.')); // 1,500.5 wird 1.500,5
  if (/^\d+\.(\d{1,2}|\d{4,})$/.test(s)) return Number(s); if (!/^(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/.test(s)) return NaN; return Number(s.replace(/\./g, '').replace(',', '.')); };
$('#oadd').onclick = () => {
  const q = $('#oq').value.trim(), raw = $('#oa').value.trim(), a = parseDe(raw), year = $('#oy').checked;
  const err = !q ? t`Schreib noch deine Frage auf.` : /^[-−–]\s*\d/.test(raw) ? t`Minuszahlen gehen leider nicht.` : !Number.isFinite(a) ? t`Die Antwort muss eine Zahl sein, zum Beispiel 42 oder 1,5.`
    : year && (a % 1 || a > 9999) ? t`Eine Jahreszahl hat höchstens vier Ziffern, zum Beispiel 1968.` : a >= 1e13 ? t`Diese Zahl ist zu lang zum Eintippen.` : Math.round(a * 1000) / 1000 !== a ? t`Mehr als drei Stellen nach dem Komma gehen nicht.` : own.length >= 40 ? t`Mehr als 40 eigene Fragen passen nicht rein.` : '';
  $('#oerr').textContent = err; if (err) return;
  own.push({ q, a, u: year ? '' : $('#ou').value.trim(), year, i: '' });
  ['#oq', '#oa', '#ou'].forEach(i => ($(i).value = '')); $('#oy').checked = false; $('#oq').focus(); saveOwn();
};
$('#ownForm').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); $('#oadd').click(); } });
