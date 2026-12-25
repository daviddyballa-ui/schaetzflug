// Der Schriftzug, komplett gezeichnet: dicke runde Striche in Schichten, dazu Flugzeug und Kondensstreifen.
import { planeSvg } from './art.js';
import { t as tr } from './i18n.js';

// Mittellinien der Buchstaben, Grundlinie y=0. [Breite, Pfad]
const G = {
  G: [58, 'M55 -78C43 -101 1 -97 1 -49C1 0 47 2 58 -16V-44H35'],
  e: [48, 'M2 -29H48C50 -66 0 -66 0 -28C0 6 34 8 46 -10'],
  s: [40, 'M38 -45C32 -62 2 -60 2 -42C2 -24 40 -34 40 -15C40 5 6 4 0 -11'],
  i: [2, 'M1 -56V0'],
  S: [58, 'M54 -80C46 -100 4 -98 4 -72C4 -44 58 -56 58 -25C58 5 8 4 1 -18'],
  c: [42, 'M43 -45C34 -62 0 -58 0 -28C0 2 34 6 43 -11'],
  h: [44, 'M0 -98V0M0 -30C2 -62 44 -64 44 -32V0'],
  a: [50, 'M50 -56V0M50 -28C50 -65 0 -65 0 -28C0 9 50 9 50 -28'],
  t: [36, 'M15 -86V-20C15 1 26 2 36 -2M0 -56H34'],
  z: [42, 'M1 -56H41L1 0H42'],
  f: [36, 'M37 -93C22 -101 13 -90 13 -72V0M0 -52H32'],
  l: [13, 'M0 -98V-16C0 -4 5 0 13 0'],
  u: [46, 'M0 -56V-26C0 9 46 9 46 -26V-56M46 -56V0'],
  g: [50, 'M50 -56V8C50 38 12 38 3 21M50 -28C50 -65 0 -65 0 -28C0 9 50 9 50 -28'],
};
const PILOT = { color: 0, skin: 1, hair: 1, hairColor: 1, eyes: 0, face: 0, hat: 1 };
const DOTS = { a: 'M10 -86h.1M40 -86h.1', i: 'M1 -92h.1' };
let n = 0;

export function logoSvg(cls = '') {
  const id = 'logo' + n++;
  let x = 0;
  const word = [...tr`Schätzflug`.replace('ä', 'a')].map(ch => { const [w, d] = G[ch], at = x; x += w + 31; return { ch, d, w, at }; }), W = x - 31, more = W - 696; // 696: Breite von „Schätzflug“
  // Buchstaben auf einem flachen Bogen, der nach rechts ansteigt
  const set = word.map(({ ch, d, w, at }) => {
    const t = (at + w / 2) / W, y = 26 - 62 * t * t - 6 * Math.sin(t * Math.PI), r = -Math.atan((124 * t + 6 * Math.PI * Math.cos(t * Math.PI)) / W) * 180 / Math.PI;
    return { ch, d, tr: `translate(${at.toFixed(1)} ${y.toFixed(1)}) rotate(${r.toFixed(1)} ${w / 2} -30)` };
  });
  const layer = (attrs, dots) => set.map(l => `<g transform="${l.tr}"><path d="${l.d}" ${attrs}/>${DOTS[l.ch] && dots ? `<path d="${DOTS[l.ch]}" ${attrs}/>` : ''}</g>`).join('');
  const S = (c, w, more = '') => `fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}`;
  return `<svg class="logo ${cls}" viewBox="-34 -176 ${912 + more} 262" role="img" aria-label="${tr`Schätzflug`}"><defs>
    <linearGradient id="${id}a" gradientUnits="userSpaceOnUse" x1="0" y1="-108" x2="0" y2="14"><stop offset="0" stop-color="#fff6b8"/><stop offset=".38" stop-color="#ffd23f"/><stop offset=".62" stop-color="#ffae2e"/><stop offset="1" stop-color="#ff6a3c"/></linearGradient>
    <linearGradient id="${id}b" x1="0" x2="1"><stop offset="0" stop-color="#4db8ff" stop-opacity="0"/><stop offset=".3" stop-color="#4db8ff"/><stop offset="1" stop-color="#b8ecff"/></linearGradient>
    <linearGradient id="${id}c" x1="0" x2="1"><stop offset="0" stop-color="#14213d" stop-opacity="0"/><stop offset=".3" stop-color="#14213d"/></linearGradient></defs>
    <path transform="scale(${(W / 696).toFixed(3)} 1)" d="M10 62C230 84 560 72 742 8C772 -3 782 -22 776 -46C790 -20 784 6 752 20C566 92 230 100 10 62Z" fill="url(#${id}b)" stroke="url(#${id}c)" stroke-width="8" stroke-linejoin="round" paint-order="stroke"/>
    <g transform="translate(0 9)">${layer(S('#14213d', 46), true)}</g>${layer(S('#14213d', 46), true)}
    <g transform="translate(0 7)">${layer(S('#b8341a', 27), true)}</g>
    ${layer(S(`url(#${id}a)`, 27), true)}
    <g transform="translate(-4 -6)">${layer(S('#fff', 4.5, 'opacity=".75" stroke-dasharray="26 400" stroke-dashoffset="-6"'), false)}</g>
    <g transform="translate(${676 + more} -176) rotate(-14 90 56) scale(.78)">${planeSvg(PILOT).replace('<svg ', '<svg width="240" height="150" ')}</g>
  </svg>`;
}
