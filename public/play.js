import { $, $$, esc, num, FINISH, diffText, connect, store, uuid, standings, finaleTimes } from './common.js';
import { OPTIONS, randomAvatar, headSvg, planeSvg } from './art.js';
import { createSky } from './sky.js?v=2';
import { logoSvg } from './logo.js?v=2';
import { t, lang, setLang, firstLang, langMenu, localQ, serverText, seps } from './i18n.js';
import { call, flightStage, playStage, verdict, bookView, playBook, dare, rivals, dayOf, dayNow, nextFlight } from './solo.js?v=4';

await setLang(firstLang(store.get('lang')));

const REVEAL_WAIT = 3800; // so lange läuft die Auflösung auf dem großen Bildschirm
const app = $('#app'), sky = createSky($('#sky'));
const digits = (s, n) => String(s ?? '').replace(/\D/g, '').slice(0, n);
const metres = n => `${num(n)} m`;
/** Zahl in Festbreite: Punkt und Komma enger, Einheit m oder s in normaler Schrift. Nur für fertig formatierte Zahlen. */
const tight = text => text.replace(/[.,]/g, '<i>$&</i>').replace(/\s([ms])$/, '<span class="u">\u00a0$1</span>');

const urlPin = digits(new URLSearchParams(location.search).get('pin'), 6);
const form = { pin: urlPin, name: store.get('name', ''), error: null, note: '' };
let avatar = cleanAvatar(store.get('avatar'));
let session = store.get('session');
if (session && urlPin && session.pin !== urlPin) session = null;

const noInput = round => ({ round, raw: '', sent: null, failed: false, resend: false });
let state = null;       // letzter Stand vom Server
let since = 0;          // Beginn der Phase nach eigener Uhr
let screen = '';        // Schlüssel der gerade gebauten Ansicht
const entry = () => (form.pin.length === 6 ? 'join' : 'home'); // mit PIN gleich zum Namen, sonst auf die Startseite
let local = session ? 'connecting' : entry(); // Ansicht, solange man nicht mitspielt
let editing = null;     // Figur im Umbau (aus der Lobby)
let waitingFor = null;  // 'pin' = PIN wird geprüft, 'join' = Beitritt läuft
let input = noInput(0); // sent = abgeschickter Tipp, auch wenn der Server ihn noch nicht bestätigt hat
let seenSession = false; // auf dieser Seite schon mitgespielt
let taken = false;
let joinKey = uuid();   // bleibt über alle Versuche gleich, damit niemand doppelt beitritt
let clock, revealTimer;
let solo = null;        // läuft ein Flug alleine, steht hier alles dazu

function cleanAvatar(av) {
  const base = randomAvatar();
  if (av) for (const [k, n] of Object.entries(OPTIONS)) if (Number.isInteger(av[k]) && av[k] >= 0 && av[k] < n) base[k] = av[k];
  return base;
}
const say = text => { $('#live').textContent = text; };
const me = () => state.players.find(p => p.id === state.me);
const myGuess = () => state.guess ?? (input.round === state.round ? input.sent : null);

// ---------- Verbindung ----------
let netTimer;
const net = connect({
  onOpen() {
    if (taken) return;
    if (session) net.send({ t: 'join', pin: session.pin, token: session.token, resume: true });
    else if (waitingFor === 'pin') askPin();
    else if (waitingFor === 'join') sendJoin();
  },
  onStatus(ok, elsewhere) {
    clearTimeout(netTimer);
    if (elsewhere) { taken = true; $('#net').hidden = true; return render(); }
    if (ok) $('#net').hidden = true;
    else netTimer = setTimeout(() => { $('#net').hidden = false; }, 400);
  },
  onMessage(m, sent) { handlers[m.t]?.(m, sent); },
});

// Hilft das Warten nicht, hilft Neuladen. Vorher prüfen, ob wieder Netz da ist, sonst landet man auf einer Fehlerseite.
$('#net').onclick = async () => {
  const b = $('#net'), was = b.innerHTML; b.disabled = true; b.textContent = t`Prüfe das Netz…`;
  const ok = await Promise.race([fetch('./icon.svg?' + Date.now(), { cache: 'no-store' }).then(r => r.ok, () => false), new Promise(r => setTimeout(r, 4000, false))]);
  if (ok) return location.reload();
  b.textContent = t`Noch kein Netz. Ist das WLAN an?`;
  setTimeout(() => { b.innerHTML = was; b.disabled = false; }, 2500);
};

const handlers = {
  joined(m) {
    session = { pin: m.pin, token: m.token };
    store.set('session', session);
    seenSession = true; waitingFor = null;
    input.resend = input.sent != null; // ging der Tipp beim Abbruch verloren?
    form.pin = m.pin; form.error = null; form.note = '';
  },
  state(m) {
    if (!session || m.pin !== session.pin || taken) return;
    const l = m.settings.lang ?? 'de'; // alle in einer Runde spielen in derselben Sprache
    if (l !== lang) return setLang(l).then(() => { screen = ''; handlers.state(m); });
    m = { ...m, q: localQ(m.q) };
    state = m;
    since = Date.now() - m.sinceMs;
    if (m.phase === 'lobby') input = noInput(0); // neues Spiel, alte Tipps vergessen
    if (input.resend) {
      input.resend = false;
      if (m.phase === 'question' && m.guess == null && input.round === m.round) sendGuess();
    }
    if (editing && m.phase !== 'lobby') finishEdit(); // Spiel geht los: Figur so übernehmen, wie sie ist
    render();
  },
  error(m, sent) {
    if (m.code === 'answer') { // Tipp kam nicht an: Ziffern stehen noch da
      if (state && (!sent || sent.round === state.round)) { state.guess = null; input.sent = null; input.failed = true; render(); }
      return;
    }
    if (session) { // Wiedereinstieg hat nicht geklappt
      if (sent?.t === 'join' && sent.token !== session.token) return; // Antwort auf eine überholte Anfrage
      if (m.code === 'gone' || m.code === 'pin') dropSession(seenSession ? t`Das Spiel gibt es nicht mehr. Gib eine neue PIN ein.` : '', seenSession);
      return;
    }
    if (waitingFor === 'pin' && m.code === 'gone') { // PIN stimmt
      waitingFor = null; form.error = null; form.note = ''; local = local === 'home' ? 'join' : 'build';
      return render();
    }
    waitingFor = null;
    form.error = { code: m.code === 'name' ? 'name' : 'pin', text: serverText(m.text) };
    local = form.error.code === 'pin' ? 'home' : 'join';
    screen = '';
    render();
    const field = $(`#${form.error.code}`);
    field?.focus(); field?.select();
  },
  gone() { if (session) dropSession(t`Das Spiel gibt es nicht mehr. Gib eine neue PIN ein.`, true); },
  kicked() { dropSession(t`Du bist nicht mehr in der Runde. Du kannst wieder einsteigen.`); },
};

function dropSession(note = '', forgetPin = false) {
  session = null; state = null; editing = null; waitingFor = null; joinKey = uuid();
  store.set('session', null);
  input = noInput(0);
  if (forgetPin) form.pin = '';
  form.note = note; form.error = null; local = entry(); screen = '';
  render();
  if (note) say(note);
}
// Ein Wiedereinstieg ohne Schlüssel verrät, ob es die PIN gibt, ohne beizutreten.
const askPin = () => net.send({ t: 'join', pin: form.pin, resume: true });
const sendJoin = () => net.send({ t: 'join', pin: form.pin, name: form.name, av: avatar, token: joinKey });

// ---------- Ansicht wählen ----------
function pick() {
  if (taken) return ['taken', viewTaken];
  if (solo) return pickSolo();
  if (!state) return { home: ['home', viewHome], join: ['join', viewJoin], build: ['build', viewBuild], connecting: ['connecting', viewConnecting] }[local];
  const at = `${state.phase}:${state.round}`;
  if (state.phase === 'lobby') return editing ? ['edit', viewBuild] : ['lobby', viewLobby, updateLobby];
  if (state.phase === 'question') return myGuess() == null ? state.q.o ? [at + ':pick', viewPick] : [at + ':ask', viewAsk, showGuess] : [at + ':sent', viewSent, updateSent];
  if (state.phase === 'reveal') {
    const left = REVEAL_WAIT - (Date.now() - since);
    if (left > 0) { revealTimer = setTimeout(render, left + 20); return [at + ':wait', viewLook]; }
    return [at + ':result', viewResult];
  }
  if (state.phase === 'final') { // erst das Treppchen auf dem großen Bildschirm, dann der eigene Platz
    const { top } = standings(state.players.map(p => ({ ...p }))), left = (top.length ? finaleTimes(top.map(p => p.place)).boom * 1000 + 900 : 0) - (Date.now() - since);
    if (left > 0) { revealTimer = setTimeout(render, left + 20); return ['final:wait', viewLook]; }
  }
  return { intro: [at, viewIntro], board: [at, viewBoard, updateBoard], final: ['final', viewFinal, updateFinal] }[state.phase];
}
/** Baut nur bei einer neuen Ansicht neu auf. Sonst wird höchstens nachgetragen, was sich geändert hat. */
function render() {
  clearTimeout(revealTimer);
  const [key, view, update] = pick();
  if (key !== screen) {
    screen = key;
    clearInterval(clock);
    app.className = 'screen ' + view.name;
    app.innerHTML = view() + (EXIT.has(view) ? '<button type="button" class="quiet" data-do="out">' + t`Zur Startseite` + '</button>' : '');
    app.scrollTop = 0;
    after[view.name]?.();
  }
  update?.();
  document.body.classList.toggle('solo', !!solo);
  sky.set(!state || state.phase === 'lobby' ? 0 : state.phase === 'final' ? 1 : state.round / state.rounds);
}
// Ausgang aus einem laufenden oder abgebrochenen Spiel. Nicht beim Tippen, damit niemand aus Versehen rausfliegt.
const EXIT = new Set([viewIntro, viewSent, viewLook, viewResult, viewBoard, viewSoloWait, viewSoloResult]);
const after = {};

const head = right => `<header class="bar"><b>${t`Frage ${state.round} von ${state.rounds}`}</b>${solo ? muteButton() : ''}<span>${right ?? esc(state.q.cat)}</span></header>`;
const pass = (top, stub, cls = '') => `<div class="pass ${cls}"><div class="pass-top">${top}</div><div class="pass-stub">${stub}</div></div>`;

// ---------- Beitreten ----------
function viewConnecting() { return `<div class="card center"><p>${t`Verbinde…`}</p></div>`; }
function viewTaken() {
  return `<div class="card center"><h1>${t`Woanders offen`}</h1><p>${t`Das Spiel läuft schon in einem anderen Tab. Spiel dort weiter oder hol es hierher.`}</p>
    <button class="go wide" data-do="reload">${t`Hier weiterspielen`}</button></div>`;
}
after.viewTaken = () => say(t`Das Spiel ist in einem anderen Tab offen.`);

const problem = code => `<p class="problem" id="${code}-problem" role="alert">${form.error?.code === code ? esc(form.error.text) : ''}</p>`;
const invalid = code => (form.error?.code === code ? 'aria-invalid="true"' : '') + ` aria-describedby="${code}-problem"`;
function viewHome() {
  const open = store.get('host'), day = dayNow(), run = today();
  return `<div class="langs">${langMenu()}</div><header class="title"><h1>${logoSvg()}</h1><p>${t`Schätz die Zahl. Je näher du dran bist, desto höher fliegst du.`}</p></header>
    <div class="doors">
      <section class="card daily">
        <h2>${t`Flug des Tages #${day}`}</h2>
        ${run?.score != null ? `<p>${t`Du bist ${`<b class="num">${metres(run.score)}</b>`} hoch geflogen.`} <span class="soft">${nextFlight()}</span></p>` : `<p class="soft">${t`Sieben Fragen, heute für alle auf der Welt dieselben.`}</p>`}
        <button type="button" class="go wide sun" data-do="daily">${run ? run.score != null ? t`Ergebnis ansehen` : t`Weiterfliegen` : t`Losfliegen`}</button>
        <button type="button" class="second" data-do="solo">${t`Andere Fragen fliegen`}</button>
      </section>
      <form id="join" class="card" novalidate>
        ${form.note ? `<p class="note">${esc(form.note)}</p>` : ''}
        <h2><label for="pin">${t`Mit PIN mitspielen`}</label></h2>
        <div class="pinrow"><input id="pin" class="mono" inputmode="numeric" pattern="[0-9]*" autocomplete="off" enterkeyhint="go" placeholder="${t`Spiel-PIN`}" value="${esc(form.pin)}" ${invalid('pin')}><button class="go">${t`Los`}</button></div>${problem('pin')}
      </form>
      <section class="card">
        <h2>${t`Mit Familie und Freunden`}</h2>
        <p class="soft">${t`Öffne das hier am Fernseher oder Laptop. Alle anderen spielen mit dem Handy mit.`}</p>
        <a class="second" href="./host.html?neu">${t`Neues Spiel starten`}</a>
        ${open?.pin ? `<a class="second" href="./host.html">${t`Zurück zu Spiel ${esc(open.pin)}`}</a>` : ''}
      </section>
    </div><p class="hobby">${t`Ein kostenloses Hobbyprojekt, ohne Werbung und ohne Anmeldung.`}</p>`;
}
function viewJoin() {
  return `<form id="join" novalidate>${pass(`
      <h1>${logoSvg()}</h1>
      <p class="soft">${t`Schätz die Zahl. Wer am nächsten dran ist, fliegt am höchsten.`}</p>`, `
      ${form.note ? `<p class="note">${esc(form.note)}</p>` : ''}
      <p class="known">PIN <span class="mono">${esc(form.pin)}</span></p>
      <label for="name">${t`Dein Name`}</label>
      <input id="name" maxlength="14" autocomplete="nickname" autocapitalize="words" spellcheck="false" enterkeyhint="go" value="${esc(form.name)}" ${invalid('name')}>${problem('name')}
      <button class="go wide">${t`Weiter`}</button>`)}
    <button type="button" class="quiet" data-do="home">${t`Andere PIN eingeben`}</button></form>`;
}
after.viewJoin = () => { if (seenHome) $('#name').focus(); };
let seenHome = false;
after.viewHome = () => { seenHome = true; loadSound(); };
function fail(code, text) {
  form.error = { code, text };
  for (const c of ['pin', 'name']) {
    const field = $('#' + c), out = $(`#${c}-problem`);
    if (!field) continue;
    out.textContent = c === code ? text : '';
    c === code ? field.setAttribute('aria-invalid', 'true') : field.removeAttribute('aria-invalid');
  }
  $('#' + code)?.focus();
}
app.addEventListener('submit', e => {
  e.preventDefault();
  if (waitingFor) return;
  if (solo) return solo.view === 'book' ? soloName() : soloStart();
  if ($('#pin')) {
    form.pin = digits($('#pin').value, 6);
    if (form.pin.length !== 6) return fail('pin', t`Die PIN hat 6 Ziffern.`);
  } else {
    form.name = $('#name').value.replace(/\s+/g, ' ').trim();
    if (!form.name) return fail('name', t`Gib noch deinen Namen ein.`);
    store.set('name', form.name);
  }
  waitingFor = 'pin';
  $('#join .go').textContent = $('#pin') ? '…' : t`Prüfe PIN…`;
  askPin(); // ohne Verbindung holt onOpen das nach
});
app.addEventListener('change', async e => {
  if (!e.target.matches('.lang')) return;
  store.set('lang', e.target.value); await setLang(e.target.value); form.error = null; screen = ''; render();
});
app.addEventListener('input', e => {
  if (e.target.id === 'pin') { const v = digits(e.target.value, 6); if (v !== e.target.value) e.target.value = v; form.pin = v; }
  if (e.target.id === 'name') form.name = e.target.value;
});

// ---------- Figur ----------
const TABS = { color: 'Flugzeug', skin: 'Haut', hair: 'Haare', hairColor: 'Haarfarbe', eyes: 'Augen', face: 'Gesicht', hat: 'Hut' };
const NAMES = {
  color: ['Orange', 'Gelb', 'Grün', 'Hellblau', 'Rosa', 'Lila', 'Rot', 'Weiß', 'Türkis', 'Hellgrün', 'Blau', 'Braun'],
  hair: ['Keine Haare', 'Kurz', 'Stachelig', 'Lang', 'Halblang', 'Locken', 'Dutt', 'Zöpfe', 'Afro'],
  hairColor: ['Schwarz', 'Braun', 'Hellbraun', 'Blond', 'Rot', 'Grau', 'Weiß', 'Rosa'],
  eyes: ['Braun', 'Dunkelbraun', 'Bernstein', 'Grün', 'Türkis', 'Blau', 'Grau', 'Violett'],
  face: ['Lächeln', 'Lachen', 'Brille', 'Sonnenbrille', 'Zwinkern', 'Sommersprossen', 'Bart', 'Schnurrbart'],
  hat: ['Kein Hut', 'Weihnachtsmütze', 'Fliegerhaube', 'Krone', 'Partyhut', 'Wollmütze', 'Geweih', 'Kopfhörer', 'Blume'],
};
const DICE = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5" fill="#fff"/><g fill="#14213d"><circle cx="7.500" cy="7.500" r="2"/><circle cx="16.500" cy="7.500" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="7.500" cy="16.500" r="2"/><circle cx="16.500" cy="16.500" r="2"/></g></svg>';
let tab = 'color';
const figure = () => editing || avatar;
function viewBuild() {
  return `<header class="bar"><button class="link" data-do="back">${t`Zurück`}</button><button class="link" data-do="dice">${DICE}${t`Zufall`}</button></header>
    <h1 class="sr" tabindex="-1">${t`Bau deine Figur`}</h1>
    <div class="preview" id="preview"></div>
    <div class="card builder"><div class="tabs" role="tablist" aria-label="${t`Was willst du ändern?`}">${Object.entries(TABS).map(([k, name]) =>
      `<button role="tab" id="tab-${k}" data-tab="${k}" aria-controls="options">${t(name)}</button>`).join('')}</div>
      <div class="options" id="options" role="tabpanel"></div></div>
    <button class="go wide" data-do="fly">${editing ? t`Fertig` : t`Losfliegen`}</button>`;
}
after.viewBuild = () => { drawTab(); drawPreview(); $('h1').focus({ preventScroll: true }); };
function drawPreview() { $('#preview').innerHTML = `<div class="bob">${planeSvg(figure())}</div>`; }
function drawTab() {
  const av = figure();
  for (const b of $$('[data-tab]')) { const on = b.dataset.tab === tab; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; }
  const bald = tab === 'hairColor' && !av.hair && av.face < 6;
  const thumb = n => {
    const x = { ...av, [tab]: n };
    if (tab === 'color') return planeSvg(x);
    if (tab !== 'hat') x.hat = 0;
    if (bald) x.hair = 1;
    if (tab === 'eyes') return headSvg({ ...x, face: 0 }).replace(/viewBox="[^"]*"/, 'viewBox="-21 -17 42 32"');
    return headSvg(x).replace(/viewBox="[^"]*"/, `viewBox="${tab === 'hat' ? '-42 -66 84 100' : '-42 -49 84 86'}"`);
  };
  const hint = bald ? t`Mit einer Frisur sieht man die Farbe.` : tab === 'eyes' && av.face === 3 ? t`Ohne Sonnenbrille sieht man die Farbe.` : '';
  const box = $('#options'), count = OPTIONS[tab], cols = count > 9 || count === 8 ? 4 : 3;
  box.style.gridTemplate = `${hint ? 'auto ' : ''}repeat(${Math.ceil(count / cols)}, minmax(48px, 1fr)) / repeat(${cols}, 1fr)`;
  box.setAttribute('aria-labelledby', 'tab-' + tab);
  box.innerHTML = (hint ? `<p class="soft">${hint}</p>` : '') + Array.from({ length: count }, (_, n) =>
    `<button data-opt="${n}" aria-pressed="${av[tab] === n}" aria-label="${NAMES[tab] ? t(NAMES[tab][n]) : `${t(TABS[tab])} ${n + 1}`}">${thumb(n)}</button>`).join('');
  box.scrollTop = 0;
}
function finishEdit() {
  avatar = editing; editing = null;
  store.set('avatar', avatar);
  net.send({ t: 'avatar', av: avatar });
  me().av = avatar; // sofort zeigen, der Server bestätigt gleich
}
app.addEventListener('keydown', e => {
  if (!e.target.dataset.tab) return;
  const keys = Object.keys(TABS), step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  tab = keys[(keys.indexOf(tab) + step + keys.length) % keys.length];
  drawTab(); $('#tab-' + tab).focus();
});

const actions = {
  reload: () => location.reload(),
  back() { if (editing) editing = null; else if (solo) solo.view = solo.book ? 'book' : 'start'; else { local = 'join'; waitingFor = null; } render(); },
  home() { form.pin = ''; form.error = null; form.note = ''; waitingFor = null; local = 'home'; render(); $('#pin').focus(); },
  dice() { const r = randomAvatar(); if (editing) editing = r; else avatar = r; drawPreview(); drawTab(); },
  fly(b) {
    if (solo) { store.set('avatar', avatar); solo.view = solo.book ? 'book' : 'start'; return render(); }
    if (editing) { finishEdit(); return render(); }
    if (waitingFor) return;
    store.set('avatar', avatar);
    waitingFor = 'join'; b.textContent = t`Steige ein…`;
    sendJoin();
  },
  edit() { editing = { ...me().av }; render(); },
  leave() { net.send({ t: 'leave' }); dropSession(); },
  // Am Ende nur die Seite verlassen: So bleibt man auf dem Siegertreppchen stehen.
  other() { store.set('session', null); location.href = './'; },
  out() { if (solo) { if (confirm(dayOf(solo.code) ? t`Flug unterbrechen? Du kannst heute noch weiterfliegen, aber die Zeit für diese Frage läuft.` : t`Flug abbrechen? Dann zählt er nicht.`)) actions.soloHome(); return; } if (confirm(t`Spiel verlassen? Mit PIN und demselben Namen kommst du zurück.`)) actions.other(); },
  submit: () => submitGuess(),
  solo: () => openSolo(),
  daily() { const run = today(); soloOff(); openSolo(run?.code ?? 'heute', true); },
  soloLook() { if ($('#name')) form.name = $('#name').value; solo.view = 'build'; render(); },
  soloNext: () => soloNext(),
  soloAgain() { soloOff(); openSolo(); },
  soloHome() { soloOff(); local = 'home'; history.replaceState(null, '', location.pathname); render(); },
  dare: b => dare(solo.book, b),
  mute(b) { sound.toggle(); b.innerHTML = muteIcon(); b.setAttribute('aria-pressed', !sound.muted); b.blur(); },
};
app.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.do) return actions[b.dataset.do](b);
  if (b.dataset.tab) { tab = b.dataset.tab; return drawTab(); }
  if (b.dataset.pick) { if (canType()) { input.sent = Number(b.dataset.pick); input.failed = false; sendGuess(); render(); } return; }
  if (b.dataset.opt) {
    figure()[tab] = Number(b.dataset.opt);
    for (const o of $$('[data-opt]')) o.setAttribute('aria-pressed', o === b);
    return drawPreview();
  }
  // Tasten reagieren schon beim Antippen; der Klick zählt nur für Tastatur und Vorleser.
  if (b.dataset.key) { if (b.pressed) b.pressed = false; else type(b.dataset.key); }
});

// ---------- Lobby ----------
function viewLobby() {
  return pass(`<div id="mine" class="mine"></div><h1 id="myname"></h1><p class="soft">${t`Gleich geht’s los. Schau auf den großen Bildschirm.`}</p>
      <div class="row"><button class="second" data-do="edit">${t`Figur ändern`}</button><button class="second" data-do="leave">${t`Verlassen`}</button></div>`,
    '<h2 id="crew-title"></h2><ul class="crew" id="crew"></ul>');
}
after.viewLobby = () => say(t`Du bist dabei. Gleich geht’s los.`);
function updateLobby() {
  const p = me(), look = JSON.stringify(p.av), mine = $('#mine');
  if (mine.dataset.look !== look) { mine.dataset.look = look; mine.innerHTML = `<div class="bob">${planeSvg(p.av)}</div>`; }
  $('#myname').textContent = p.name;
  const others = state.players.filter(x => x.id !== p.id);
  $('#crew-title').textContent = others.length ? others.length === 1 ? t`Mit dir fliegt` : t`Mit dir fliegen` : t`Noch bist du allein hier`;
  $('#crew').innerHTML = others.map(x => `<li class="${x.on ? '' : 'off'}">${headSvg(x.av)}<span>${esc(x.name)}</span></li>`).join('');
}

// ---------- Frage ----------
function viewIntro() {
  const { q } = state;
  return `${head()}<div class="card center intro"><div class="mine small"><div class="bob">${planeSvg(me().av)}</div></div>
    ${state.double ? `<p class="tag">${t`Finale: doppelte Höhe`}</p>` : ''}
    ${q.q ? `<h1 class="mid">${esc(q.q)}</h1><p class="soft">${q.pick ? t`Gleich kommen vier Antworten. Wer schnell ist, fliegt höher.` : t`Lies schon mal, gleich läuft die Zeit.`}</p>` : `<h1>${esc(q.cat)}</h1>`}</div>`;
}
after.viewIntro = () => say(`${t`Frage ${state.round} von ${state.rounds}`}. ${state.double ? t`Finale: doppelte Höhe` + '. ' : ''}${state.q.q ?? state.q.cat}`);

const KEYS = ['1', '2', '3', 'del', '4', '5', '6', '7', '8', '9', '000', '0', ','];
const KEY_LABEL = { del: 'Löschen', ',': 'Komma', '000': 'Drei Nullen' };
const BACK = '<svg viewBox="0 0 28 20" width="30" height="22" aria-hidden="true"><path d="M9 2H24Q26 2 26 4V16Q26 18 24 18H9L2 10Z M13 7L19 13M19 7L13 13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/></svg>';
function viewAsk() {
  if (input.round !== state.round) input = noInput(state.round);
  const { q } = state;
  return `${head('<span id="secs" class="mono"></span>')}<div class="time"><i id="time"></i></div>
    <div class="card ask"><h1 id="q">${esc(q.q)}</h1></div>
    <div class="card guess"><output id="guess" class="mono" aria-label="${t`Dein Tipp`}"></output><span>${q.year ? t`Jahreszahl` : esc(q.u)}</span></div>
    <div class="keys ${q.year ? 'year' : ''}">${KEYS.filter(k => !q.year || (k !== ',' && k !== '000')).map(k =>
      `<button type="button" data-key="${k}" class="mono k-${k === ',' ? 'comma' : k}" ${KEY_LABEL[k] ? `aria-label="${t(KEY_LABEL[k])}"` : ''}>${k === 'del' ? BACK : k === ',' ? seps().dec : k}</button>`).join('')}</div>
    <button class="go wide" id="send" data-do="submit"></button>`;
}
// Vier Antworten: ein Tipp auf den Knopf zählt sofort.
function viewPick() {
  if (input.round !== state.round) input = noInput(state.round);
  const { q } = state;
  return `${head('<span id="secs" class="mono"></span>')}<div class="time"><i id="time"></i></div>
    <div class="card ask"><h1 id="q">${esc(q.q)}</h1></div>
    <div class="picks">${q.o.map((v, i) => `<button type="button" data-pick="${v}" class="p${i}"><b>${'ABCD'[i]}</b><span class="mono" style="--n:${widthOf(num(v, q.year))}">${tight(num(v, q.year))}</span>${q.u ? `<small>${esc(q.u)}</small>` : ''}</button>`).join('')}</div>`;
}
after.viewPick = () => {
  fitQuestion(); tick(); clock = setInterval(tick, 100);
  say(input.failed ? t`Dein Tipp kam nicht an. Tippe noch mal.` : t`Die Zeit läuft. ${state.q.q} Vier Antworten zur Wahl.`);
};
after.viewAsk = () => {
  fitQuestion(); tick();
  clock = setInterval(tick, 100);
  const { q } = state;
  say(input.failed ? t`Dein Tipp kam nicht an. Schick ihn noch mal ab.`
    : `${t`Die Zeit läuft.`} ${q.q} ${q.year ? t`Gesucht ist eine Jahreszahl.` : q.u ? t`Antwort in: ${q.u}.` : ''}`);
};
/** Lange Fragen kleiner setzen, damit alles ohne Scrollen passt. */
function fitQuestion() {
  const q = $('#q'), box = q?.parentElement;
  if (!box) return;
  for (let size = solo && innerWidth >= 900 ? 46 : 24; size >= 14; size--) {
    q.style.fontSize = size + 'px';
    if (box.scrollHeight <= box.clientHeight && app.scrollHeight <= app.clientHeight) break;
  }
}
addEventListener('resize', fitQuestion);
document.fonts?.addEventListener('loadingdone', fitQuestion);

function tick() {
  const left = Math.max(0, state.duration - (Date.now() - since)), bar = $('#time');
  bar.style.transform = `scaleX(${state.duration ? Math.min(1, left / state.duration) : 0})`;
  bar.classList.toggle('late', left < 5000);
  const secs = `${Math.ceil(left / 1000)} s`, out = $('#secs');
  if (out.dataset.s !== secs) { out.dataset.s = secs; out.innerHTML = tight(secs); if (solo && left > 0 && left < 5000) sound?.tick(); }
  if (solo && !left && canType()) soloTimeout();
}

/** "12345,5" -> "12.345,5"; Jahreszahlen ohne Punkt. */
function pretty(raw, year) {
  if (year) return raw;
  const [whole, dec] = raw.split(',');
  return whole.replace(/\B(?=(\d{3})+$)/g, seps().group) + (dec === undefined ? '' : seps().dec + dec);
}
const widthOf = text => text.length - .4 * (text.match(/[.,]/g)?.length ?? 0);
const guessValue = raw => (/^\d+(,\d*)?$/.test(raw) ? Number(raw.replace(',', '.')) : NaN);
function showGuess() {
  const text = pretty(input.raw, state.q.year), out = $('#guess'), b = $('#send');
  out.innerHTML = tight(text || '0');
  out.classList.toggle('empty', !text);
  out.style.setProperty('--n', widthOf(text || '0'));
  b.disabled = !text;
  b.textContent = input.failed ? t`Kam nicht an. Noch mal senden` : t`Tipp abgeben`;
}
const canType = () => state?.phase === 'question' && myGuess() == null && !solo?.sending;
function type(key) {
  if (!canType()) return;
  const { year } = state.q;
  let { raw } = input;
  if (key === 'del') raw = raw.slice(0, -1);
  else if (key === ',') { if (!year && !raw.includes(',')) raw = (raw || '0') + ','; }
  else for (const d of key) {
    const [whole, dec] = raw.split(',');
    if (dec !== undefined ? dec.length >= 3 : whole.length >= (year ? 4 : 13)) break;
    raw = raw === '0' ? d : raw + d; // keine führenden Nullen
  }
  input.raw = raw;
  showGuess();
}
const sendGuess = () => (solo ? soloTip(input.sent) : net.send({ t: 'answer', guess: input.sent, round: input.round }));
/** Zeigt den Tipp sofort als abgegeben. Ohne Verbindung geht er beim Wiedereinstieg noch mal raus. */
function submitGuess() {
  const guess = guessValue(input.raw);
  if (!canType() || !Number.isFinite(guess)) return;
  input.sent = guess; input.failed = false;
  sendGuess();
  render();
}
app.addEventListener('pointerdown', e => { const b = e.target.closest('[data-key]'); if (b && !e.button) { b.pressed = true; type(b.dataset.key); } });
app.addEventListener('pointercancel', e => { const b = e.target.closest('[data-key]'); if (b) b.pressed = false; });
// Tasten nehmen beim Antippen keinen Fokus, sonst würde Enter die letzte Ziffer wiederholen.
app.addEventListener('mousedown', e => { if (e.target.closest('[data-key]')) e.preventDefault(); });
addEventListener('keydown', e => {
  if (!screen.endsWith(':ask') || e.metaKey || e.ctrlKey || e.altKey) return;
  if (/^\d$/.test(e.key)) type(e.key);
  else if (e.key === ',' || e.key === '.' || e.key === 'Decimal') type(',');
  else if (e.key === 'Backspace') type('del');
  else if (e.key === 'Enter' && !e.target.closest?.('button')) submitGuess();
  else return;
  e.preventDefault();
});

const size = text => `style="--n:${widthOf(text)}"`;
const figureOf = (n, q) => `<span class="mono number" ${size(num(n, q.year))}>${tight(num(n, q.year))}</span>${q.u ? `<span class="unit">${esc(q.u)}</span>` : ''}`;
function viewSent() {
  return `${head()}<div class="card center"><p class="soft">${t`Dein Tipp`}</p><p>${figureOf(myGuess(), state.q)}</p><h1 class="mid">${t`Warte auf die anderen`}</h1><p id="done" class="soft"></p></div>`;
}
after.viewSent = () => say(t`Dein Tipp ist abgegeben. Warte auf die anderen.`);
function updateSent() {
  const done = p => p.answered || p.id === state.me, here = state.players.filter(p => p.on || done(p));
  $('#done').textContent = t`${here.filter(done).length} von ${here.length} fertig`;
}

// ---------- Auflösung ----------
function viewLook() { return `${head()}<div class="card center"><div class="mine small"><div class="bob">${planeSvg(me().av)}</div></div><h1>${t`Schau auf den großen Bildschirm`}</h1></div>`; }
after.viewLook = () => say(t`Schau auf den großen Bildschirm.`);

const secs = ms => num(Math.round(ms / 100) / 10);
const place = (n, shared) => (shared ? t`Geteilter Platz ${n}` : t`Platz ${n}`);
function viewResult() {
  const { q, results } = state, r = results.find(x => x.id === state.me);
  const answer = `<p class="soft">${t`Richtig ist`}</p><p>${figureOf(q.a, q)}</p>`;
  const info = q.i ? `<p class="info">${esc(q.i)}</p>` : '';
  if (!r) {
    return `${head()}${pass(answer, `<p><b>${t`Diesmal ohne Tipp von dir.`}</b> ${state.round < state.rounds ? t`Bei der nächsten Frage fliegst du wieder mit.` : t`Das war die letzte Frage.`}</p>${info}`)}`;
  }
  if (q.o) {
    const ok = r.tier === 'richtig';
    return `${head()}${pass(`${answer}<p class="own">${t`Dein Tipp: ${`<b>${num(r.guess, q.year)}</b>`} nach ${secs(r.ms)} Sekunden`}</p>`, `
      <div class="verdict"><h1 class="mid">${ok ? t`Richtig!` : t`Leider falsch`}</h1>${ok ? `<p>${r.rank === 1 ? t`Schneller war niemand` : t`Platz ${r.rank}`}</p>` : ''}</div>
      ${ok && r.rank === 1 ? `<p class="tag">${t`Du fliegst gerade über den großen Bildschirm`}</p>` : ''}
      <dl>${ok ? `<div><dt>${t`Richtige Antwort`}</dt><dd class="mono">${tight(`+${metres(r.climb)}`)}</dd></div>${r.slow ? `<div><dt>${t`Abzug für die Zeit`}</dt><dd class="mono">${tight(`−${metres(r.slow)}`)}</dd></div>` : ''}${state.double ? `<div><dt>${t`Im Finale doppelt`}</dt><dd class="mono">×2</dd></div>` : ''}` : ''}
      <div class="sum"><dt>${t`Zusammen`}</dt><dd class="mono">${tight(`+${metres(r.points)}`)}</dd></div></dl>${info}`)}`;
  }
  const line = (label, value) => `<div><dt>${label}</dt><dd class="mono">${tight(value)}</dd></div>`;
  return `${head()}${pass(`${answer}
      <p class="own">${t`Dein Tipp: ${`<b>${num(r.guess, q.year)}</b>`}, ${diffText(r, q)}`}</p>`, `
      <div class="verdict"><h1 class="mid">${t(FINISH[r.tier])}</h1><p>${t`${place(r.rank, results.some(x => x !== r && x.rank === r.rank))} von ${results.length}`}</p></div>
      ${r.rank === 1 ? `<p class="tag">${t`Du fliegst gerade über den großen Bildschirm`}</p>` : ''}
      <dl>${line(t`Höhe für deinen Tipp`, `+${metres(r.climb)}`)}
      ${r.slow ? line(t`Abzug für die Zeit`, `−${metres(r.slow)}`) : ''}
      ${r.bonus ? line(t`Bonus für die Punktlandung`, `+${metres(r.bonus)}`) : ''}
      ${state.double ? line(t`Im Finale doppelt`, '×2') : ''}
      <div class="sum"><dt>${t`Zusammen`}</dt><dd class="mono">${tight(`+${metres(r.points)}`)}</dd></div></dl>${info}`)}`;
}
after.viewResult = () => {
  const { q, results } = state, r = results.find(x => x.id === state.me);
  if (q.o) return say(`${t`Richtig ist`} ${num(q.a, q.year)} ${q.u}. ${!r ? t`Diesmal ohne Tipp von dir.` : r.tier === 'richtig' ? t`Du liegst richtig, plus ${num(r.points)} Meter.` : t`Du liegst falsch.`}`);
  say(`${t`Richtig ist`} ${num(q.a, q.year)} ${q.u}. ${r ? `${t`Dein Tipp: ${num(r.guess, q.year)}, ${diffText(r, q)}`}. ${t(FINISH[r.tier])}, +${metres(r.points)}.` : t`Diesmal ohne Tipp von dir.`}`);
};

// ---------- Zwischenstand und Ende ----------
function standing() {
  const p = me(), others = state.players.filter(x => x !== p);
  const above = others.filter(x => x.score > p.score).sort((a, b) => a.score - b.score);
  const below = others.filter(x => x.score < p.score).sort((a, b) => b.score - a.score);
  const shared = others.some(x => x.score === p.score);
  const gap = above.length ? t`Noch ${`<b>${metres(above[0].score - p.score)}</b>`} bis ${esc(above[0].name)}`
    : shared ? t`Ganz oben, aber nicht allein`
    : below.length ? t`Du führst mit ${`<b>${metres(p.score - below[0].score)}</b>`} vor ${esc(below[0].name)}` : '';
  return { p, n: above.length + 1, shared, gap };
}
function fill(html) { const box = $('#standing'); if (box.dataset.html !== html) { box.dataset.html = html; box.innerHTML = html; } }
function viewBoard() { return `${head(t`Zwischenstand`)}<div class="card center"><div class="mine small"><div class="bob">${planeSvg(me().av)}</div></div><div id="standing"></div></div>`; }
function updateBoard() {
  const { p, n, shared, gap } = standing();
  fill(`<h1>${place(n, shared)}</h1><p class="mono number" ${size(metres(p.score))}>${tight(metres(p.score))}</p>
    <p class="soft">${t`+${metres(p.score - p.prev)} mit der letzten Frage`}</p>${gap ? `<p class="gap">${gap}</p>` : ''}`);
}
after.viewBoard = () => { const { p, n, shared } = standing(); say(`${place(n, shared)}, ${metres(p.score)}.`); };
function viewFinal() {
  return pass(`<div class="mine"><div class="bob">${planeSvg(me().av)}</div></div><div id="standing"></div>`,
    `<p>${t`Warte auf die nächste Runde. Du bist automatisch wieder dabei.`}</p><button class="second" data-do="other">${t`Zu einem anderen Spiel`}</button>`, 'center');
}
function updateFinal() {
  const { p, n, shared } = standing();
  fill(`<h1>${t`${place(n, shared)} von ${state.players.length}`}</h1><p class="mono number" ${size(metres(p.score))}>${tight(metres(p.score))}</p><p class="soft">${t`So hoch bist du geflogen, ${esc(p.name)}.`}</p>`);
}
after.viewFinal = () => { const { p, n, shared } = standing(); say(`${t`Ende.`} ${place(n, shared)}, ${metres(p.score)}.`); };

// ---------- Alleine ----------
let sound = null;
const SPEAKER = '<path d="M3 9v6h4l5 4V5L7 9z" fill="currentColor"/>';
const muteIcon = () => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">${SPEAKER}${sound?.muted ? '<path d="M16 9.500l5 5M21 9.500l-5 5"/>' : '<path d="M15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>'}</svg>`;
const muteButton = () => `<button type="button" class="mute" data-do="mute" aria-label="${t`Ton`}" aria-pressed="${!sound?.muted}">${muteIcon()}</button>`;
const remember = () => { try { solo?.run && !solo.book ? sessionStorage.setItem('schaetzflug.solo', solo.run) : sessionStorage.removeItem('schaetzflug.solo'); } catch { /* privater Modus */ } };
const flown = () => store.get('flown', {}); // Flug-Code -> eigener Lauf, damit jeder einen Flug nur einmal fliegt
/** Heutiger Flug auf diesem Gerät: { code, run, score }, score fehlt, solange er läuft. */
const today = () => { const d = store.get('daily'); return d && dayOf(d.code) === dayNow() ? d : null; };
const loadSound = () => import('./sound.js').then(x => { sound = x.sound; }).catch(() => {});
function soloOff() { clearTimeout(solo?.timer); sound?.music(null); solo = null; state = null; screen = ''; remember(); }
/** Ohne Code: neue Fragen. Mit now geht es sofort los, sonst (Link von Freunden) erst nach der Startkarte. */
async function openSolo(code, now = !code) {
  const mine = flown()[code] ?? (today()?.code === code ? today().run : null);
  solo = { view: 'wait', code, run: mine ?? uuid() }; screen = ''; form.error = null;
  if (!sound) loadSound();
  if (mine) return soloNext(); // läuft weiter oder zeigt das Flugbuch
  if (now) return soloStart();
  render();
  const me = solo;
  try {
    const m = await call({ t: 'soloInfo', code }); if (solo !== me) return;
    if (m.t === 'error') { solo.code = undefined; form.error = { code: 'solo', text: serverText(m.text) }; } else { solo.top = m.top; solo.code = m.code; }
  } catch { /* ohne Rangliste geht es auch */ }
  solo.view = 'start'; render();
}
function pickSolo() {
  if (!state) return { start: ['solo:start', viewSoloStart], build: ['solo:build', viewBuild], wait: ['solo:wait', viewSoloWait], book: ['solo:book', viewSoloBook], lost: ['solo:lost', viewSoloLost] }[solo.view];
  const at = `${state.phase}:${state.round}`;
  if (state.phase === 'reveal') return [at + ':solo', viewSoloResult];
  if (state.phase === 'intro') return [at, viewIntro];
  return solo.sending ? [at + ':sent', viewSoloWait] : state.q.o ? [at + ':pick', viewPick] : [at + ':ask', viewAsk, showGuess];
}
function viewSoloStart() {
  const best = solo.top?.[0], day = dayOf(solo.code);
  return `<form id="join" novalidate>${pass(`<div class="mine small"><div class="bob">${planeSvg(avatar)}</div></div>
      ${day ? `<p class="soft">${t`Flug des Tages #${day}`}</p>` : ''}<h1>${best ? t`${esc(best.name)} ist ${metres(best.score)} hoch geflogen. Schaffst du mehr?` : t`Schätz die Zahl`}</h1><p class="soft">${t`Sieben Fragen. Je näher du dran bist und je schneller du tippst, desto höher fliegst du.`}</p>${solo.top ? rivals(solo.top) : ''}`, `
      ${problem('solo')}<button class="go wide">${t`Losfliegen`}</button><button type="button" class="second" data-do="soloLook">${t`Figur ändern`}</button>`)}
    <button type="button" class="quiet" data-do="soloHome">${t`Zur Startseite`}</button></form>`;
}
function viewSoloWait() { return `<div class="card center"><div class="mine small"><div class="bob">${planeSvg(avatar)}</div></div><p>${t`Verbinde…`}</p></div>`; }
function viewSoloLost() { return `<div class="card center"><h1>${t`Keine Verbindung`}</h1><p>${t`Dein Flug ist gespeichert. Prüf dein Netz und mach dann weiter.`}</p><button class="go wide" data-do="soloNext">${t`Weiterfliegen`}</button></div>`; }
async function soloStart() {
  store.set('avatar', avatar); form.error = null;
  sound?.unlock();
  const me = solo; solo.view = 'wait'; render();
  let m; try { m = await call({ t: 'soloStart', run: solo.run, code: solo.code, name: form.name, av: avatar, seen: store.get('seen', []) }); } catch { /* unten */ }
  if (solo !== me) return;
  if (!m || m.t === 'error') {
    form.error = { code: 'solo', text: m ? serverText(m.text) || t`Das hat nicht geklappt. Versuch es noch mal.` : t`Keine Verbindung` }; if (m?.code === 'flight') { solo.code = undefined; solo.top = null; }
    solo.view = 'start'; return render();
  }
  solo.code = m.code;
  if (dayOf(m.code)) { // Flug des Tages: jeder nur einmal, auch nach einer Unterbrechung
    const old = flown()[m.code] ?? (store.get('daily')?.code === m.code ? store.get('daily').run : null);
    if (old) solo.run = old; else store.set('daily', { code: m.code, run: solo.run });
  }
  remember(); soloNext();
}
/** Name für die Rangliste, erst nach dem Flug. */
async function soloName() {
  form.name = $('#name').value.replace(/\s+/g, ' ').trim();
  if (!form.name) return fail('name', t`Gib noch deinen Namen ein.`);
  if (solo.busy) return;
  store.set('name', form.name); form.error = null;
  const me = solo; solo.busy = true; $('#join .go').disabled = true;
  let m; try { m = await call({ t: 'soloName', run: solo.run, name: form.name, av: avatar }); } catch { /* unten */ }
  if (solo !== me) return;
  solo.busy = false; if ($('#join .go')) $('#join .go').disabled = false;
  if (m?.t !== 'soloBook') return fail('name', m ? serverText(m.text) || t`Das hat nicht geklappt. Versuch es noch mal.` : t`Keine Verbindung`);
  const at = app.scrollTop; showBook(m, true); app.scrollTop = at; $('.mates')?.scrollIntoView({ block: 'nearest' }); say(t`Du stehst in der Rangliste.`);
}
async function soloNext() {
  if (solo.busy) return;
  const me = solo; solo.busy = true; clearTimeout(solo.timer);
  if (!state) { solo.view = 'wait'; render(); } else { const b = $('[data-do="soloNext"]'); if (b) b.disabled = true; }
  let m; try { m = await call({ t: 'soloNext', run: solo.run }); } catch { /* unten */ }
  if (solo !== me) return;
  solo.busy = false;
  if (!m) { state = null; solo.view = 'lost'; return render(); }
  if (m.t === 'soloBook') return showBook(m);
  if (m.t !== 'soloNext') { // Flug ist weg: nicht noch einmal versuchen
    if (store.get('daily')?.run === solo.run) store.set('daily', null);
    const { [solo.code]: gone, ...rest } = flown(); store.set('flown', rest);
    soloOff(); solo = { view: 'start', run: uuid() }; form.error = { code: 'solo', text: serverText(m.text) }; return render();
  }
  solo.code = m.code;
  const q = localQ(m.q); solo.sending = false; input = noInput(m.round);
  const base = { round: m.round, rounds: m.rounds, double: m.double, q: { ...q, pick: !!q.o }, me: 'me', guess: null, settings: { lang }, players: [{ id: 'me', name: form.name, av: avatar, score: m.score, prev: m.score, on: true }] };
  const seen = store.get('seen', []); if (!seen.includes(m.q.id)) store.set('seen', [...seen, m.q.id].slice(-600));
  const start = sinceMs => { state = { ...base, phase: 'question', duration: m.duration }; since = Date.now() - sinceMs; sound?.music('question'); render(); };
  if (!m.waitMs) return start(m.sinceMs);
  state = { ...base, phase: 'intro', duration: m.waitMs }; since = Date.now(); render();
  solo.timer = setTimeout(start, m.waitMs, 0);
}
/** Zeit um: Was schon da steht, zählt noch als Tipp. */
function soloTimeout() { const g = state.q.o ? NaN : guessValue(input.raw); soloTip(Number.isFinite(g) ? g : null); render(); }
async function soloTip(guess) {
  if (solo.sending) return;
  const me = solo, { round } = state; solo.sending = true; input.sent = guess; sound?.music(null); sound?.locked();
  let m; try { m = await call({ t: 'soloTip', run: solo.run, round, guess }); } catch { /* unten */ }
  if (solo !== me || state?.round !== round) return;
  solo.sending = false;
  if (m?.t !== 'soloTip') { state = null; solo.view = 'lost'; return render(); }
  state = { ...state, phase: 'reveal', q: localQ(m.q), r: m.r, score: m.score }; render();
}
function viewSoloResult() { const { q, r, double, round, rounds, score } = state; return `${head(`<span id="total">${metres(score - r.points)}</span>`)}${flightStage(q, r, avatar)}<div class="pass late">${verdict(q, r, double, round === rounds, score)}</div>`; }
after.viewSoloResult = async () => {
  const at = screen, { q, r } = state;
  await playStage(q, r, sound);
  if (screen !== at) return;
  $('.late').classList.remove('late'); $('#total').textContent = metres(state.score); $('.pass .go').focus({ preventScroll: true });
  say(`${t`Richtig ist`} ${num(q.a, q.year)} ${q.u}. +${metres(r.points)}.`);
};
function showBook(b, quiet = false) {
  state = null; solo.view = 'book'; solo.code = b.code; solo.quiet = quiet; solo.book = { ...b, list: b.list.map(localQ) }; screen = '';
  store.set('flown', Object.fromEntries([...Object.entries(flown()).filter(([c]) => c !== b.code), [b.code, flown()[b.code] ?? solo.run]].slice(-40)));
  if (dayOf(b.code) === dayNow()) store.set('daily', { code: b.code, run: solo.run, score: b.score });
  remember(); history.replaceState(null, '', '?flug=' + b.code); render();
}
function viewSoloBook() {
  const b = solo.book, mine = b.name ? {} : { av: avatar }, fresh = today()?.score == null;
  const ask = b.name ? '' : `<form id="join" class="sign" novalidate><label for="name">${t`Trag dich in die Rangliste ein`}</label>
    <div class="pinrow"><input id="name" maxlength="14" autocomplete="nickname" autocapitalize="words" spellcheck="false" enterkeyhint="go" placeholder="${t`Dein Name`}" value="${esc(form.name)}" ${invalid('name')}><button class="go">${t`Eintragen`}</button></div>${problem('name')}
    <button type="button" class="second" data-do="soloLook">${t`Figur ändern`}</button></form>`;
  return bookView({ ...b, ...mine, top: b.top.map(p => (p.me ? { ...p, ...mine } : p)) }, ask, fresh);
}
after.viewSoloBook = () => { if (solo.quiet) return; solo.quiet = true; playBook(solo.book, sound); say(t`Du bist ${metres(solo.book.score)} hoch geflogen.`); };

const urlFlight = /^(T\d{1,6}|[\w-]{4,12})$/.exec(new URLSearchParams(location.search).get('flug') ?? '')?.[0];
let kept = null; try { kept = sessionStorage.getItem('schaetzflug.solo'); } catch { /* privater Modus */ }
if (kept && !urlPin) { solo = { view: 'wait', run: kept }; loadSound(); soloNext(); }
else if (urlFlight && !urlPin) openSolo(urlFlight);
else render();

