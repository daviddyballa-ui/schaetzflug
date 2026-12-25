// Sammelt alle übersetzbaren Texte aus dem Code: t`…`, die Listen, die HTML-Seite und die Meldungen vom Server.
import { readFileSync } from 'node:fs';
import { questions } from '../questions.js';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
/** Liest ab dem Backtick eine Vorlage samt Verschachtelung und liefert den Schlüssel. */
function template(s, i) {
  let key = '', n = 0;
  for (i++; s[i] !== '`'; i++) {
    if (s[i] === '$' && s[i + 1] === '{') { key += `{${n++}}`; i = code(s, i + 2); } else key += s[i];
  }
  return [key, i];
}
function code(s, i) { // bis zur schließenden Klammer
  for (let d = 1; ; i++) {
    if (s[i] === '`') i = template(s, i)[1];
    else if (s[i] === "'") { while (s[++i] !== "'") if (s[i] === '\\') i++; }
    else if (s[i] === '{') d++;
    else if (s[i] === '}' && !--d) return i;
  }
}
export function texts() {
  const keys = new Set();
  for (const f of ['play', 'host', 'common', 'cine', 'finale', 'i18n', 'solo']) {
    const s = read(`public/${f}.js`).replace(/\/\*\*[^\n]*\*\/|^\s*\/\/.*$/gm, '');
    for (const m of s.matchAll(/(?<![\p{L}\w.$])(?:t|tr)`/gu)) keys.add(template(s, m.index + m[0].length - 1)[0]);
  }
  const play = read('public/play.js'), common = read('public/common.js'), host = read('public/host.html'), sql = read('supabase/01_schema.sql');
  const list = (s, from, to) => { for (const m of s.slice(s.indexOf(from), s.indexOf(to, s.indexOf(from))).matchAll(/'([^']+)'/g)) keys.add(m[1]); };
  list(play, 'const TABS', ';'); list(play, 'const NAMES', '\n};'); list(common, 'export const FINISH', ';');
  for (const m of read('public/solo.js').match(/ZONES = .*/)[0].matchAll(/\d, '([^']+)'/g)) keys.add(m[1]);
  for (const m of play.match(/KEY_LABEL = .*/)[0].matchAll(/: '([^']+)'/g)) keys.add(m[1]);
  keys.delete(',');
  for (const m of sql.matchAll(/err\('\w+', '([^']+)'\)/g)) keys.add(m[1]);
  keys.add('Eigene Frage'); keys.add('Neue Lobby');
  for (const q of questions) if (q.active) keys.add(q.cat);
  for (const h of [host, read('public/index.html')]) for (const m of h.replace(/<noscript[\s\S]*?<\/noscript>/g, '').matchAll(/>([^<>]*\p{L}[^<>]*)</gu)) keys.add(m[1].trim());
  keys.delete('PIN'); keys.add('Runden');
  for (const m of host.matchAll(/placeholder="([^"]*[a-z][^"]*)"/g)) keys.add(m[1]);
  return [...keys];
}
