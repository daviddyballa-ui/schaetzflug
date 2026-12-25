// Der Schriftzug als Comic-Sticker, komplett gezeichnet: dicke runde Striche in Schichten, dazu das Flugzeug.
import { planeSvg } from './art.js';
import { t as tr } from './i18n.js';

// Mittellinien der Buchstaben, Grundlinie y=0. [Breite, Pfad]
const G = {
  G: [62, 'M58 -78C46 -104 0 -100 0 -48C0 4 48 6 60 -14V-42H38'],
  U: [54, 'M0 -96V-34C0 10 54 10 54 -34V-96'],
  E: [42, 'M42 -96H0V0H42M0 -48H36'],
  S: [52, 'M50 -80C42 -102 2 -100 2 -72C2 -44 52 -54 52 -25C52 6 6 6 0 -16'],
  F: [42, 'M42 -96H0V0M0 -46H36'],
  L: [40, 'M0 -96V0H40'],
  I: [0, 'M0 -96V0'],
  H: [52, 'M0 -96V0M52 -96V0M0 -48H52'],
  T: [56, 'M0 -96H56M28 -96V0'],
  C: [58, 'M58 -76C46 -104 0 -100 0 -48C0 4 46 4 58 -20'],
  Ä: [60, 'M0 0L30 -92L60 0M13 -32H47M8 -122h.1M52 -122h.1'],
  Z: [50, 'M0 -96H50L0 0H50'],
};
const PILOT = { color: 6, skin: 1, hair: 1, hairColor: 1, eyes: 0, face: 1, hat: 2 };
// Zeilen: [Text, x, y, Größe, oben, Kante], dazu Flugzeug [x, y] und Ausschnitt
const LOOK = {
  Guessflight: { rows: [['GUESS', 72, 142, .9, '#fff', '#b9d4f2'], ['FLIGHT', 66, 318, 1.26, '#ffd23f', '#ff7043']], jet: [560, 74], box: '28 -8 652 424' },
  Schätzflug: { rows: [['SCHÄTZ', 62, 146, .78, '#fff', '#b9d4f2'], ['FLUG', 72, 330, 1.44, '#ffd23f', '#ff7043']], jet: [592, 66], box: '20 -20 692 440' },
};
const line = (d, c, w, more = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
function row([text, x, y, s, top, side]) {
  const layer = (c, w, dy = 0, more = '') => { let at = 0; return `<g transform="translate(0 ${dy})">${[...text].map(ch => { const [b, d] = G[ch], here = at; at += b + 37; return `<g transform="translate(${here} 0)">${line(d, c, w, more)}</g>`; }).join('')}</g>`; };
  const ink = 32 + 25 / s; // gleich dicker Rand bei jeder Schriftgröße
  return `<g transform="translate(${x} ${y}) scale(${s})">${layer('#14213d', ink, 9 / s)}${layer('#14213d', ink)}${layer(side, 34, 7)}${layer(top, 32)}${layer('#fff', 5, -7, 'opacity=".55" stroke-dasharray="30 500" stroke-dashoffset="-8"')}</g>`;
}
export function logoSvg(cls = '') {
  const name = tr`Schätzflug`, { rows, jet: [x, y], box } = LOOK[name] ?? LOOK.Guessflight;
  return `<svg class="logo ${cls}" viewBox="${box}" role="img" aria-label="${name}"><g transform="rotate(-7 340 200) skewX(-6)">${rows.map(row).join('')}</g>
    <g class="logo-jet" transform="translate(${x} ${y}) rotate(-14)">${planeSvg(PILOT).replace('<svg ', '<svg x="-112" y="-70" width="225" height="141" ')}</g></svg>`;
}
