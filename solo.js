// Alleine fliegen: Verbindung, Auflösung mit Flugzeug und das Flugbuch am Ende. Den Ablauf steuert play.js.
import { $, $$, esc, num, FINISH, diffText, reduced } from './common.js';
import { headSvg, planeSvg } from './art.js';
import { t, number } from './i18n.js';
import { URL_DB, KEY, BASE } from './config.js';

const m0 = n => `${number(n)} m`;
/** Eine Nachricht an die Spielfunktion. Versucht es bei Funklöchern öfter; jede Nachricht darf doppelt ankommen. */
export async function call(m, tries = 4) {
  for (let n = 1; ; n++) {
    const c = new AbortController(), stop = setTimeout(() => c.abort(), 6000);
    try {
      const r = await fetch(URL_DB + '/rest/v1/rpc/schaetzflug', { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: JSON.stringify({ m }), signal: c.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return (await r.json())[0];
    } catch (e) { if (n >= tries) throw e; } finally { clearTimeout(stop); }
    await new Promise(r => setTimeout(r, 500 * n));
  }
}

// ---------- Auflösung ----------
const RIGHT = new Set(['exakt', 'landung', 'richtig']);
export function flightStage(q, r, av) {
  if (r.guess === undefined) return '';
  return `<div class="fly ${q.o ? 'choice' : ''}" aria-hidden="true"><div class="ground"></div>${q.o ? '' : `<div class="beam"></div><b class="aim">${num(q.a, q.year)}</b>`}<div class="jet">${planeSvg(av)}<b class="flag"></b></div></div>`;
}
/** Das Flugzeug fliegt zum eigenen Tipp, danach leuchtet die richtige Zahl auf. Liefert ein Versprechen, das am Ende erfüllt ist. */
export async function playStage(q, r, sound) {
  const box = $('.fly'); if (!box) return;
  const W = box.clientWidth, jet = $('.jet', box), flag = $('.flag', box), jw = jet.offsetWidth, text = v => num(v, q.year);
  if (q.o) {
    const ok = r.tier === 'richtig'; flag.textContent = text(r.guess);
    const end = `translate(${W * .5 - jw / 2}px, ${ok ? 26 : 92}px) rotate(${ok ? -9 : 14}deg)`; jet.style.transform = end;
    if (!reduced) await jet.animate([{ transform: `translate(${-jw * 1.3}px, 66px)` }, { transform: `translate(${W * .3 - jw / 2}px, 62px)`, offset: .55 }, { transform: end }], { duration: 1500, easing: 'cubic-bezier(.3,.6,.4,1)' }).finished.catch(() => {});
    box.classList.add(ok ? 'good' : 'bad'); ok ? sound?.reveal() : sound?.nobody();
    return;
  }
  // Ausschnitt: richtige Zahl und eigener Tipp. Liegt der Tipp sehr weit weg, bleibt das Flugzeug am Rand.
  const sc = q.year ? 100 : Math.abs(q.a) || 1, far = Math.abs(r.guess - q.a) > sc * 1.25, g = far ? q.a + Math.sign(r.guess - q.a) * sc * 1.25 : r.guess;
  const pad = Math.max(Math.abs(g - q.a) * .3, sc * .12), lo = Math.max(0, Math.min(g, q.a) - pad), hi = Math.max(g, q.a) + pad;
  const x = v => W * .08 + (v - lo) / (hi - lo) * W * .84, gx = x(g), ax = x(q.a);
  const beam = $('.beam', box), aim = $('.aim', box);
  beam.style.left = ax + 'px'; aim.style.left = Math.max(aim.offsetWidth / 2 + 6, Math.min(W - aim.offsetWidth / 2 - 6, ax)) + 'px';
  const px = Math.max(4, Math.min(W - jw - 4, gx - jw * .72)), end = `translate(${px}px, 40px)`; jet.style.transform = end;
  flag.textContent = text(r.guess);
  const over = px + jw * .5 + flag.offsetWidth / 2 - W + 6, under = -(px + jw * .5 - flag.offsetWidth / 2 - 6); // Schild im Bild halten
  if (over > 0) flag.style.marginLeft = -over + 'px'; else if (under > 0) flag.style.marginLeft = under + 'px';
  if (!reduced) {
    sound?.takeoff();
    const t0 = performance.now(), D = 1700, whole = Number.isInteger(r.guess);
    const run = jet.animate([{ transform: `translate(${-jw * 1.4}px, 84px) rotate(-8deg)` }, { transform: `translate(${(gx - jw) * .5}px, 34px) rotate(-5deg)`, offset: .5 }, { transform: end }], { duration: D, easing: 'cubic-bezier(.25,.6,.3,1)' });
    const roll = () => {
      if (!flag.isConnected) return;
      const k = Math.min(1, (performance.now() - t0) / D), e = 1 - (1 - k) ** 3;
      flag.textContent = k === 1 ? text(r.guess) : text(whole ? Math.round(lo + (r.guess - lo) * e) : r.guess);
      if (k < 1) requestAnimationFrame(roll);
    };
    roll(); await run.finished.catch(() => {});
    if (!box.isConnected) return;
  }
  box.classList.add('lit'); r.tier === 'exakt' ? sound?.fanfare(true) : RIGHT.has(r.tier) ? sound?.reveal() : r.points ? sound?.reveal() : sound?.nobody();
  if (!reduced) await new Promise(ok => setTimeout(ok, 550));
}
export function verdict(q, r, double, last, score) {
  const unit = q.u ? ` <small>${esc(q.u)}</small>` : '';
  const line = (label, value) => `<div><dt>${label}</dt><dd class="num">${value}</dd></div>`;
  const how = r.guess === undefined ? `<p class="own">${t`Die Zeit war um.`}</p>` : `<p class="own">${q.o ? t`Dein Tipp: ${`<b>${num(r.guess, q.year)}</b>`}` : t`Dein Tipp: ${`<b>${num(r.guess, q.year)}</b>`}, ${diffText(r, q)}`}</p>`;
  const word = r.guess === undefined ? t`Diesmal ohne Tipp von dir.` : q.o ? (r.tier === 'richtig' ? t`Richtig!` : t`Leider falsch`) : t(FINISH[r.tier]);
  return `<div class="pass-top"><p class="asks">${esc(q.q)}</p><p class="soft">${t`Richtig ist`}</p><p class="truth num">${num(q.a, q.year)}${unit}</p>${how}</div>
    <div class="pass-stub"><div class="verdict"><h1 class="mid">${word}</h1><p class="num plus">+${m0(r.points)}</p></div>
    ${r.points ? `<dl>${line(q.o ? t`Richtige Antwort` : t`Höhe für deinen Tipp`, `+${m0(r.climb)}`)}${r.slow ? line(t`Abzug für die Zeit`, `−${m0(r.slow)}`) : ''}${r.bonus ? line(t`Bonus für die Punktlandung`, `+${m0(r.bonus)}`) : ''}${double ? line(t`Im Finale doppelt`, '×2') : ''}<div class="sum"><dt>${t`Deine Höhe`}</dt><dd class="num">${m0(score)}</dd></div></dl>` : ''}
    ${q.i ? `<p class="info">${esc(q.i)}</p>` : ''}<button class="go wide" data-do="soloNext">${last ? t`Zum Flugbuch` : t`Nächste Frage`}</button></div>`;
}

// ---------- Flugbuch ----------
const ZONES = [[0, 'Auf der Startbahn', '#c8553d'], [1500, 'Über den Dächern', '#e08a2e'], [3000, 'In den Wolken', '#d9b21f'], [4500, 'Über den Wolken', '#3f9d6a'], [6000, 'In der Stratosphäre', '#2f7fd0'], [7500, 'Im Weltall', '#7a4bc4']];
const TOP = 9600; // sieben Punktlandungen
const TIER = { exakt: '#ffc400', landung: '#3f9d6a', kurs: '#d9b21f', abseits: '#e08a2e', verflogen: '#c8553d', richtig: '#3f9d6a', falsch: '#c8553d' };
const tierName = r => (r.tier ? (r.tier === 'richtig' ? t`Richtig!` : r.tier === 'falsch' ? t`Leider falsch` : t(FINISH[r.tier])) : t`Ohne Tipp`);
/** Zeichen je Runde: Form und Farbe sagen dasselbe, damit man es auch ohne Farben lesen kann. */
function mark(r) {
  const c = TIER[r.tier] ?? '#8a96b0', ring = `<circle cx="12" cy="12" r="8" fill="none" stroke="${c}" stroke-width="3"/>`;
  const inner = { exakt: `<path d="M12 1.500l3.100 6.700 7.300.900-5.400 5 1.400 7.200L12 17.700l-6.400 3.600L7 14.100l-5.400-5 7.300-.900z" fill="${c}" stroke="#8a6200" stroke-width="1"/>`, landung: `<circle cx="12" cy="12" r="9" fill="${c}"/>`, kurs: ring + `<path d="M12 4a8 8 0 0 1 0 16z" fill="${c}"/>`, abseits: ring, richtig: `<path d="M4 13l5.500 5.500L20 6.500" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>` };
  const cross = `<path d="M6 6L18 18M18 6L6 18" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`;
  return `<svg viewBox="0 0 24 24" width="24" height="24" role="img" aria-label="${esc(tierName(r))}">${r.tier ? inner[r.tier] ?? cross : `<path d="M5 12H19" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`}</svg>`;
}
/** Glatte Linie durch die Punkte, ohne über sie hinauszuschießen. */
const smooth = ps => ps.map(([x, y], i) => { if (!i) return `M${x} ${y}`; const [a, b] = ps[i - 1], h = (x - a) / 2; return `C${a + h} ${b} ${x - h} ${y} ${x} ${y}`; }).join('');
function scale(b) {
  const x = v => 20 + Math.min(1, v / TOP) * 600, me = x(b.score), many = b.all.n >= 20, top = Math.max(...b.all.steps);
  // Die Kurve zeigt echte Flüge. Solange es wenige sind, steht dort nur die Skala.
  const ps = many ? b.all.steps.map((n, i, a) => [x(i * 500 + 250), 118 - 88 * ((a[i - 1] ?? 0) + 2 * n + (a[i + 1] ?? 0)) / 4 / top]) : null;
  const curve = ps && smooth([[20, 118], ...ps, [620, 118]]);
  const at = Math.max(44, Math.min(596, me)), base = many ? 118 : 74;
  return `<svg class="scale" viewBox="0 0 640 ${base + 30}" role="img" aria-label="${esc(t`Du bist ${m0(b.score)} hoch geflogen.`)}"><defs><linearGradient id="zones">${ZONES.map(([from, , c], i) => `<stop offset="${from / TOP}" stop-color="${c}"/><stop offset="${(ZONES[i + 1]?.[0] ?? TOP) / TOP}" stop-color="${c}"/>`).join('')}</linearGradient></defs>
    ${curve ? `<path d="${curve}Z" fill="url(#zones)" opacity=".35"/><path d="${curve}" fill="none" stroke="#14213d" stroke-width="4"/>` : ''}
    <rect x="20" y="${base}" width="600" height="12" rx="6" fill="url(#zones)"/>
    <path d="M${me} ${many ? 40 : 38}V${base + 12}" stroke="#14213d" stroke-width="4"/><circle cx="${me}" cy="${base + 6}" r="11" fill="#fff" stroke="#14213d" stroke-width="5"/>
    <text x="${at}" y="28" text-anchor="middle" font-size="26" font-weight="700" fill="#14213d">${t`Du`}</text></svg>`;
}
function route(b) {
  const n = b.list.length, x = i => 30 + i / n * 540, high = Math.max(b.score, 2500), y = v => 186 - v / high * 132; let sum = 0;
  const ps = [[x(0) - 30, y(0)], ...b.answers.map((r, i) => [x(i + 1) - 38, y(sum += r.points)])], d = smooth(ps), [ex, ey] = ps.at(-1);
  return `<div class="route"><svg viewBox="0 0 600 210" aria-hidden="true"><path d="M0 ${y(0) + 8}H600V210H0z" fill="#ffffff1c"/><path class="trail" pathLength="1" d="${d}" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>
    ${ps.slice(1, -1).map(([a, c], i) => `<circle cx="${a}" cy="${c}" r="9" fill="${TIER[b.answers[i].tier] ?? '#8a96b0'}" stroke="#fff" stroke-width="4"/>`).join('')}</svg><div class="tip" style="left:${ex / 6}%;top:${ey / 2.1}%">${planeSvg(b.av)}</div></div>
    <ol class="marks">${b.answers.map((r, i) => `<li><span class="sr">${t`Frage ${i + 1} von ${n}`}</span>${mark(r)}<b class="num">+${number(r.points)}</b></li>`).join('')}</ol>`;
}
/** Nummer des Flugs des Tages, sonst null. Der Tag wechselt für alle um Mitternacht UTC. */
export const dayOf = code => (/^T\d+$/.test(code ?? '') ? +code.slice(1) : null);
export const dayNow = () => Math.floor(Date.now() / 864e5) - 20811; // Tag 1 = 25.12.2026
export function nextFlight() {
  const min = Math.max(1, Math.ceil((864e5 - Date.now() % 864e5) / 6e4)), h = Math.floor(min / 60);
  return h ? t`Nächster Flug in ${h} Std. ${min % 60} Min.` : t`Nächster Flug in ${min} Min.`;
}
/** Ergebnis zum Posten: in Worten, damit es jeder versteht. Verrät keine Antworten. */
function tally(b) {
  const n = (...x) => b.answers.filter(r => x.includes(r.tier)).length, hit = n('exakt', 'richtig'), near = n('landung', 'kurs'), off = b.answers.length - hit - near;
  return [hit && `🎯 ${t`${hit} × genau richtig`}`, near && `👍 ${t`${near} × nah dran`}`, off && `❌ ${t`${off} × daneben`}`].filter(Boolean);
}
const post = b => `✈️ ${t`Schätzflug`}${dayOf(b.code) ? ' #' + dayOf(b.code) : ''}: ${m0(b.score)}\n${tally(b).join('\n')}\n${t`Kommst du höher?`}`;
const SHARE = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M7.500 7.500L12 3l4.500 4.500M5 12v7.500h14V12"/></svg>';
/** nameForm: Formular für die Rangliste, solange der Flug noch keinen Namen hat. fresh: Der heutige Flug ist noch offen. */
export function bookView(b, nameForm, fresh) {
  const z = ZONES.findLastIndex(([from]) => b.score >= from), up = ZONES[z + 1], best = b.answers.reduce((a, r, i) => (r.points > (b.answers[a]?.points ?? 0) ? i : a), -1);
  const pct = Math.round(b.all.below / Math.max(1, b.all.n) * 100), me = b.top.find(x => x.me), above = me && b.top.filter(x => x.score > me.score).at(-1);
  return `<article class="card book"><p class="soft over">${dayOf(b.code) ? t`Flug des Tages #${dayOf(b.code)}` : b.name ? t`Flugbuch von ${esc(b.name)}` : t`Dein Flugbuch`}</p><h1 class="alt num" style="--n:${m0(b.score).length}"><span id="alt">${number(b.score)}</span><small>m</small></h1>
    <p><b>${t(ZONES[z][1])}</b>${up ? ` · <span class="soft">${t`noch ${m0(up[0] - b.score)} bis: ${t(up[1])}`}</span>` : ''}</p>${scale(b)}
    ${b.all.n >= 20 ? `<h2 class="beat">${dayOf(b.code) ? t`Du warst besser als ${pct} % aller Mitspieler` : t`Du warst besser als ${pct} % aller Flüge`}</h2>` : ''}
    ${best >= 0 ? `<p class="soft">${t`Beste Runde: Frage ${best + 1} mit +${m0(b.answers[best].points)}`}</p>` : ''}${route(b)}</article>
    <section class="card share"><p class="post">${esc(post(b))}</p><button class="go wide" data-do="dare">${SHARE}<span>${t`Ergebnis teilen`}</span></button>
      <a class="second" target="_blank" rel="noopener" href="https://x.com/intent/post?text=${encodeURIComponent(post(b) + '\n' + dareUrl(b.code))}">${t`Auf X posten`}</a>
      <p class="linkbox" id="linkbox" hidden><textarea readonly rows="4" aria-label="${t`Text zum Teilen`}">${esc(post(b) + '\n' + dareUrl(b.code))}</textarea></p>
      ${dayOf(b.code) && !fresh ? `<p class="soft center">${nextFlight()}</p>` : ''}</section>
    <section class="card book">${nameForm}${b.top.length > 1 ? `<section><h2>${t`Wer diesen Flug geflogen ist`}</h2>${above ? `<p class="soft">${t`Noch ${`<b>${m0(above.score - me.score + 1)}</b>`} mehr, und du wärst vor ${esc(above.name)}.`}</p>` : ''}<ol class="mates">${b.top.filter((p, i) => i < 10 || p.me).map(p => `<li class="${p.me ? 'me' : ''}"><span class="num">${p.place}</span>${headSvg(p.av)}<span class="nm">${p.name ? esc(p.name) : t`Du`}</span><b class="num">${m0(p.score)}</b></li>`).join('')}</ol></section>` : ''}
    <details><summary>${t`Alle Fragen ansehen`}</summary><ol class="asked">${b.list.map((q, i) => { const r = b.answers[i]; return `<li>${mark(r)}<div><p>${esc(q.q)}</p><p><b>${num(q.a, q.year)}${q.u ? ' ' + esc(q.u) : ''}</b> <span class="soft">${r.guess === undefined ? t`Ohne Tipp` : t`Dein Tipp: ${num(r.guess, q.year)}`}</span></p></div></li>`; }).join('')}</ol></details></section>
    ${fresh ? `<button class="go wide sun" data-do="daily">${t`Zum Flug des Tages`}</button>` : ''}
    <div class="row"><button class="second" data-do="soloAgain">${t`Neuer Flug`}</button><a class="second" href="./host.html?neu">${t`Mit allen zusammen`}</a></div><button type="button" class="quiet" data-do="soloHome">${t`Zur Startseite`}</button>`;
}
export function playBook(b, sound) {
  const alt = $('#alt'); if (reduced || !alt) return;
  sound?.climb();
  const t0 = performance.now(), roll = () => { if (!alt.isConnected) return; const k = Math.min(1, (performance.now() - t0) / 1500); alt.textContent = number(Math.round(b.score * (1 - (1 - k) ** 3))); if (k < 1) requestAnimationFrame(roll); };
  roll();
  $('.trail').animate([{ strokeDasharray: '1 1', strokeDashoffset: 1 }, { strokeDasharray: '1 1', strokeDashoffset: 0 }], { duration: 1500, easing: 'ease-out' });
  $('.route .tip').animate([{ opacity: 0, translate: '-60% 30%' }, { opacity: 1, translate: '0 0' }], { duration: 500, delay: 1200, fill: 'backwards', easing: 'ease-out' });
  $$('.route circle, .marks li').forEach((e, i) => e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, delay: 200 + (i % 7) * 170, fill: 'backwards' }));
}
const dareUrl = code => `${BASE}?flug=${code}`;
/** Teilen-Menü am Handy, sonst kopieren. Geht beides nicht, steht der Text zum Abschreiben da. */
export async function dare(b, button) {
  const text = post(b) + '\n' + dareUrl(b.code), label = $('span', button);
  if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { return await navigator.share({ text }); } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(text); label.textContent = t`Kopiert`; setTimeout(() => { label.textContent = t`Ergebnis teilen`; }, 2500); } catch { const box = $('#linkbox'); box.hidden = false; $('textarea', box).select(); }
}
export const rivals = top => (top.length ? `<ol class="mates">${top.slice(0, 5).map(p => `<li><span class="num">${p.place}</span>${headSvg(p.av)}<span class="nm">${esc(p.name)}</span><b class="num">${m0(p.score)}</b></li>`).join('')}</ol>` : '');
