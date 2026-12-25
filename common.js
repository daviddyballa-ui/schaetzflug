import { URL_DB, KEY } from './config.js';
import { RealtimeClient } from './vendor.js';
import { t, number } from './i18n.js';
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const num = (n, year) => (year ? String(n) : number(n));
export const withUnit = (n, q) => num(n, q.year) + (q.u ? ' ' + q.u : '');
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const FINISH = { exakt: 'Punktlandung', landung: 'Im Landeanflug', kurs: 'Auf Kurs', abseits: 'Vom Kurs ab', verflogen: 'Verflogen' };
export function diffText(r, q) {
  if (!r.diff) return t`genau richtig`;
  const d = num(Math.abs(r.diff), q.year);
  if (q.year) return r.diff > 0 ? (d === '1' ? t`${d} Jahr zu spät` : t`${d} Jahre zu spät`) : d === '1' ? t`${d} Jahr zu früh` : t`${d} Jahre zu früh`;
  return r.diff > 0 ? t`${d} zu hoch` : t`${d} zu niedrig`;
}
/** Drehplan der Siegerehrung in Sekunden. Auch die Handys brauchen ihn: Sie verraten den eigenen Platz erst nach dem Film. */
export function finaleTimes(places) {
  const runners = places.filter(p => p > 1).length, first = 2.5, acts = Array.from({ length: runners }, (_, i) => ({ t: first + i * 2.7, d: 2.7 })), dark = first + runners * 2.7, boom = dark + 2.6;
  return { acts, dark, boom, end: boom + 6.2 };
}
/** Endstand mit Plätzen, dazu die Leute, die im Film und auf dem Treppchen stehen. */
export function standings(players) {
  const ps = players.toSorted((a, b) => b.score - a.score), best = ps[0]?.score || 0;
  ps.forEach((p, i) => (p.place = i && p.score === ps[i - 1].score ? ps[i - 1].place : i + 1));
  const champs = best ? ps.filter(p => p.place === 1) : [], top = champs.length > 3 ? champs.slice(0, 5) : best ? ps.slice(0, 3).filter(p => p.score) : [];
  return { ps, best, champs, top };
}
/**
 * Verbindung zum Spiel. Jede Nachricht ist ein Aufruf der Datenbank-Funktion, Änderungen kommen über Realtime.
 * Fällt Realtime aus, fragt der Client selbst nach. So übersteht das Spiel gesperrte Handys und Funklöcher.
 */
/** Ältere Handys kennen AbortSignal.timeout nicht. Ohne Grenze hinge dort nach einem Funkloch eine tote Anfrage für immer. */
function timeout(ms) {
  if (AbortSignal.timeout) return AbortSignal.timeout(ms);
  const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal;
}
export function connect({ onOpen, onMessage, onStatus }) {
  let me = null, last = null, live = false, fails = 0, chain = Promise.resolve(), poll, due, chan, client;
  async function rpc(m) {
    const r = await fetch(URL_DB + '/rest/v1/rpc/schaetzflug', { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: JSON.stringify({ m }), signal: timeout(5000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    if (fails > 1) { onStatus?.(true); }
    fails = 0;
    return r.json();
  }
  const failed = () => { if (++fails === 2) onStatus?.(false); };
  function forget() { me = last = null; clearTimeout(poll); clearTimeout(due); chan?.unsubscribe(); chan = null; live = false; }
  function listen(pin) {
    chan?.unsubscribe(); live = false;
    if (!URL_DB) return; // lokale Testdatenbank kennt kein Realtime
    client ??= new RealtimeClient(URL_DB.replace(/^http/, 'ws') + '/realtime/v1', { params: { apikey: KEY } });
    const c = chan = client.channel('schaetzflug:' + pin, { config: { private: false } });
    c.on('broadcast', { event: 'state' }, ({ payload }) => me?.pin === payload.pin && take(payload, false))
      .subscribe(s => { if (c !== chan) return; live = s === 'SUBSCRIBED'; again(live ? 0 : 1200); });
  }
  function take(s, direct) {
    if (last && last.pin === s.pin && s.v < last.v) return;
    if (!me.host) {
      if (direct) { me.guess = s.guess; me.round = s.round; }
      else if (!s.players.some(p => p.id === me.id)) { forget(); return onMessage({ t: 'kicked' }); }
      else s = { ...s, me: me.id, guess: me.round === s.round ? me.guess : null };
    }
    last = s;
    clearTimeout(due);
    // Läuft eine Uhr ab, stellt der Host das Spiel weiter. Ist er weg, springen die Handys kurz darauf ein.
    if (s.duration) due = setTimeout(ask, Math.max(60, s.duration - s.sinceMs + (s.phase === 'question' ? 450 : 40) + (me.host ? 0 : 800 + Math.random() * 600)));
    onMessage(s);
  }
  function deliver(list, sent) {
    for (const m of list) {
      if (m.t === 'created' || m.t === 'joined') {
        const fresh = me?.pin !== m.pin || me?.token !== m.token;
        if (fresh) { last = null; me = { pin: m.pin, token: m.token, id: m.id, host: m.t === 'created' }; }
        onMessage(m); if (fresh) listen(m.pin); again();
      } else if (m.t === 'state') { if (me && m.pin === me.pin) take(m, true); }
      else { if (m.t === 'kicked' || m.t === 'gone') { if (sent && me && sent.token !== me.token) continue; forget(); } onMessage(m, sent); }
    }
  }
  function again(ms = live ? 5000 : 1200) { clearTimeout(poll); if (me) poll = setTimeout(ask, ms); }
  async function ask() {
    if (!me) return;
    const m = { t: 'poll', pin: me.pin, token: me.token };
    try { const l = await rpc(m); if (me?.token === m.token) deliver(l, m); } catch { failed(); }
    again();
  }
  function send(m) {
    const full = { ...(me && m.t !== 'join' && m.t !== 'create' && m.t !== 'resumeHost' ? { pin: me.pin, token: me.token } : {}), ...(m.t === 'next' && last ? { round: last.round } : {}), ...m };
    if (m.t === 'answer' && me) { me.guess = m.guess; me.round = m.round; }
    if (m.t === 'leave') forget();
    chain = chain.then(async () => {
      for (let n = 0; ; n++) {
        try { return deliver(await rpc(full), full); } catch {
          failed();
          // Beitreten und Erstellen warten, bis das Netz wieder da ist. Alles andere gibt nach drei Versuchen auf.
          if (n >= 2 && !['join', 'create', 'resumeHost'].includes(m.t)) {
            if (m.t !== 'answer') return;
            if (me?.round === m.round) me.guess = null;
            return onMessage({ t: 'error', code: 'answer', text: '' }, full);
          }
          await new Promise(r => setTimeout(r, Math.min(4000, 500 * 2 ** n)));
        }
      }
    }).catch(console.error);
    return true;
  }
  queueMicrotask(onOpen);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) ask(); });
  addEventListener('online', () => ask());
  addEventListener('pageshow', e => e.persisted && ask());
  return { send };
}
/** Zufälliger Schlüssel. crypto.randomUUID gibt es nur auf sicheren Seiten, das lokale WLAN-Spiel braucht den zweiten Weg. */
export const uuid = () => crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16));
export const store = {
  get(k, d = null) { try { return JSON.parse(localStorage.getItem('schaetzflug.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { v == null ? localStorage.removeItem('schaetzflug.' + k) : localStorage.setItem('schaetzflug.' + k, JSON.stringify(v)); } catch {} },
};
