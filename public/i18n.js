// Sprachen. Der deutsche Text im Code ist der Schlüssel, jede weitere Sprache liegt als Datei in ./lang.
// Neue Sprache: Datei public/lang/xx.js anlegen, hier eintragen, npm test prüft die Vollständigkeit.
export const LANGS = { en: 'English', de: 'Deutsch', es: 'Español', fr: 'Français', it: 'Italiano', pt: 'Português' };
export let lang = 'de';
let D = null, nf, dec = ',', group = '.';
const format = () => {
  nf = new Intl.NumberFormat({ de: 'de-DE', pt: 'pt-BR' }[lang] ?? lang, { maximumFractionDigits: 3, useGrouping: 'always', numberingSystem: 'latn' });
  const p = nf.formatToParts(1234567.8); dec = p.find(x => x.type === 'decimal').value; group = p.find(x => x.type === 'group')?.value ?? '';
};
format();
export const number = n => nf.format(n);
export const seps = () => ({ dec, group });
/** t`Frage ${1} von ${5}` sucht „Frage {0} von {1}“. Fehlt etwas, bleibt es deutsch. */
export function t(s, ...v) {
  const key = typeof s === 'string' ? s : s.reduce((a, x, i) => a + `{${i - 1}}` + x);
  const out = D?.ui[key];
  if (D && out === undefined) console.warn('Übersetzung fehlt:', key);
  return (out ?? key).replace(/\{(\d)\}/g, (_, i) => v[i]);
}
/** Frage vom Server in die Sprache der Runde bringen. Eigene Fragen bleiben, wie sie sind. */
export function localQ(q) {
  if (!D || !q) return q;
  const e = D.questions[q.id];
  return { ...q, cat: t(q.cat), ...(e && { q: e.q, u: e.u, ...(q.i !== undefined && { i: e.i }) }) };
}
export function serverText(text) {
  const m = /^„(.+)“ fliegt schon mit\./.exec(text);
  return !D || !text ? text : m ? t`„${m[1]}“ fliegt schon mit. Bist du das? Dann versuch es in ein paar Sekunden noch mal. Sonst nimm einen anderen Namen.` : t(text);
}
// Feste Texte aus der HTML-Datei
let fixed;
function fixedTexts() {
  if (!fixed) {
    fixed = [];
    for (const root of document.querySelectorAll('title, dialog, .hud-tools, #net')) {
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) { const n = w.currentNode, k = n.data.trim(); if (k) fixed.push(s => (n.data = n.data.replace(n.data.trim(), s(k)))); }
    }
    const round = document.querySelector('#track'); if (round) fixed.push(s => round.setAttribute('aria-label', s('Runden')));
    for (const e of document.querySelectorAll('dialog [placeholder]')) { const k = e.placeholder; if (/[a-z]/i.test(k)) fixed.push(s => (e.placeholder = s(k))); }
  }
  fixed.forEach(f => f(k => t(k)));
}
export async function setLang(l) {
  if (!LANGS[l]) l = 'en';
  if (l === lang) return;
  let d = null;
  if (l !== 'de') d = await import(`./lang/${l}.js`).catch(console.error) ?? null;
  D = d; lang = l; document.documentElement.lang = l; format(); fixedTexts();
}
/** Adresse, dann eigene Wahl, dann Sprache des Geräts, sonst Englisch. */
export function firstLang(saved) {
  const want = [new URLSearchParams(location.search).get('lang'), saved, ...(navigator.languages ?? []).map(x => x.slice(0, 2))];
  return want.find(l => LANGS[l]) ?? 'en';
}
/** Weltkugel, Kürzel, Pfeil. Darüber liegt unsichtbar die normale Auswahlliste, damit Handy und Tastatur sie gewohnt bedienen. */
export const langMenu = () => `<span class="langbox"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9.500"/><ellipse cx="12" cy="12" rx="4.200" ry="9.500"/><path d="M2.500 12H21.500"/></svg><b aria-hidden="true">${lang.toUpperCase()}</b><svg viewBox="0 0 12 8" width="12" height="8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" opacity=".7" aria-hidden="true"><path d="M1 1.500L6 6.500L11 1.500"/></svg><select class="lang" aria-label="Sprache / Language">${Object.entries(LANGS).map(([k, n]) => `<option value="${k}" ${k === lang ? 'selected' : ''}>${n}</option>`).join('')}</select></span>`;
