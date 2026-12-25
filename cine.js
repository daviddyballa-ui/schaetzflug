import { t as tr } from './i18n.js';
// Cutscene: Nahaufnahme, Reißschwenk, Verfolgung, Flug durch den Ring, Heldenbild.
// Die Verfolgung gibt es in neun Fassungen. Allein: ring (Wolkenflug), dive (Sturzflug), storm (Gewitter).
// Im Duell wird überholt: storm (Blitzschlag), race (Nachbrenner), ram (Rammstoß), loop (Looping über den Zweiten), turbo (Raketenstart), spiral (Schraube um den Zweiten), stall (Motorpanne).
// Eine einzige Uhr treibt alles an. So räumt skip() mit einem Handgriff auf, und jeder Moment lässt sich prüfen.
import { planeSvg, figureSvg, PLANES } from './art.js';
import { cloudSprite } from './sky.js?v=2';

export const TAU = Math.PI * 2, GOLD = '#ffd23f';
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const out = (a, b, v) => 1 - (1 - clamp((v - a) / (b - a))) ** 3;
export const back = (a, b, v) => { const t = clamp((v - a) / (b - a)) - 1; return 1 + 2.4 * t * t * t + 1.4 * t * t; };
export const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); draw(c.getContext('2d'), c.width, c.height); return c; };
const hex = (c, a) => c + Math.round(clamp(a) * 255).toString(16).padStart(2, '0');
export const glowDot = c => canvas(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, hex(c, 1)); r.addColorStop(.3, hex(c, .5)); r.addColorStop(1, hex(c, 0)); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
/** Weicher Strahlenkranz hinter den Helden. */
export const sunburst = c => canvas(512, 512, g => { g.translate(256, 256); for (let i = 0; i < 14; i++) for (let k = 1; k < 6; k++) { const a = i / 14 * TAU, r = g.createRadialGradient(0, 0, 20, 0, 0, 256); r.addColorStop(0, hex(c, .22)); r.addColorStop(1, hex(c, 0)); g.fillStyle = r; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 256, a - .026 * k, a + .026 * k); g.fill(); } });
let clouds; // Wolkenbilder einmal rechnen, dann behalten
export const getClouds = () => (clouds ??= [11, 23, 37].map(s => cloudSprite(() => (s = (s * 16807) % 2147483647) / 2147483647).c));
setTimeout(getClouds, 1500);

/** Weiche Bahn durch Stützpunkte [zeit, ...werte]. */
export function track(keys, t) {
  if (t <= keys[0][0]) return keys[0].slice(1);
  const n = keys.length - 1; if (t >= keys[n][0]) return keys[n].slice(1);
  const i = keys.findIndex(k => k[0] > t) - 1, a = keys[i], b = keys[i + 1], p = keys[i - 1] ?? a, q = keys[i + 2] ?? b, h = b[0] - a[0], u = (t - a[0]) / h;
  return a.slice(1).map((_, j) => {
    const v = j + 1, m0 = p === a ? 0 : (b[v] - p[v]) / (b[0] - p[0]) * h, m1 = q === b ? 0 : (q[v] - a[v]) / (q[0] - a[0]) * h;
    return (2 * u ** 3 - 3 * u * u + 1) * a[v] + (u ** 3 - 2 * u * u + u) * m0 + (3 * u * u - 2 * u ** 3) * b[v] + (u ** 3 - u * u) * m1;
  });
}

/** Gezackte Sprechblase für den Zusammenstoß. */
const boomStar = (text, h, D) => canvas(h * 2.6 * D, h * 1.7 * D, g => {
  g.scale(D, D); g.translate(h * 1.3, h * .85);
  const star = (k, c) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, q = (i % 2 ? .66 : 1 - (i * 7 % 5) * .05) * k; g.lineTo(Math.cos(a) * h * 1.2 * q, Math.sin(a) * h * .78 * q); } g.fill(); };
  star(1, '#14213d'); star(.93, '#ff6b35'); star(.76, GOLD);
  g.rotate(-.09); g.textAlign = 'center'; g.font = `700 ${h * .44}px B612, 'Trebuchet MS', sans-serif`; g.lineJoin = 'round'; g.lineWidth = h * .07; g.strokeStyle = '#fff'; g.strokeText(text, 0, h * .16); g.fillStyle = '#c2261f'; g.fillText(text, 0, h * .16);
});
/** Fallschirm, unter dem der Pilot winkt. */
const chuteSvg = av => { const [c, d] = PLANES[av.color]; return `<svg viewBox="-100 -120 200 132" aria-hidden="true"><path d="M-92 -38L-9 8M-48 -30L-6 8M48 -30L6 8M92 -38L9 8" stroke="#e8edff" stroke-width="2" fill="none"/><path d="M-94 -36C-90 -92 -46 -118 0 -118C46 -118 90 -92 94 -36Q71 -50 47 -31Q24 -46 0 -31Q-24 -46 -47 -31Q-71 -50 -94 -36Z" fill="${c}"/><path d="M-47 -31C-46 -78 -24 -110 0 -118C24 -110 46 -78 47 -31Q24 -46 0 -31Q-24 -46 -47 -31Z" fill="#fff8ea"/><path d="M-94 -36C-90 -92 -46 -118 0 -118C-40 -106 -68 -80 -70 -43Q-83 -45 -94 -36Z" fill="${d}"/></svg><div>${figureSvg(av, 'cheer')}</div>`; };

/** Halber Ring als gestreiftes, rundes Rohr. Vorn (links) dicker als hinten: das macht die Tiefe. */
function ringHalf(front, rx, ry, D) {
  const w = ry * .15, pad = w * 2.2, W2 = (rx + pad) * 2, H2 = (ry + pad) * 2;
  return canvas(W2 * D, H2 * D, g => {
    g.scale(D, D); g.translate(W2 / 2, H2 / 2);
    const from = front ? Math.PI / 2 : -Math.PI / 2, N = 56, at = i => { const a = from + i / N * Math.PI; return [Math.cos(a) * rx, Math.sin(a) * ry, w * (1 - .3 * Math.cos(a))]; };
    const pass = (color, k, dx, dy, blur = 0) => { for (let i = 0; i < N; i++) { const [x0, y0, a] = at(i), [x1, y1] = at(i + 1.15); g.strokeStyle = color(i); g.lineWidth = a * k; g.shadowColor = '#ffb84a'; g.shadowBlur = blur; g.beginPath(); g.moveTo(x0 + dx * a, y0 + dy * a); g.lineTo(x1 + dx * a, y1 + dy * a); g.stroke(); } };
    const stripe = (a, b) => i => (Math.floor(i / 7) % 2 ? a : b);
    pass(() => '#7a3a10', 1.06, 0, 0, w * D * 1.1);
    pass(stripe(front ? '#c9502f' : '#8e2f33', front ? '#c79a62' : '#8f6a58'), 1, 0, 0);
    pass(stripe(front ? '#f0603a' : '#b8433c', front ? '#fff0d2' : '#cdb09a'), .74, .08, -.08);
    pass(stripe(front ? '#ff9a6e' : '#d8705a', front ? '#ffffff' : '#e6d3c2'), .3, .16, -.18);
  });
}

/** Leuchtschild mit der Zahl. Zwei Fassungen, damit die Glühbirnen abwechselnd leuchten. */
function signBoards(text, unit, maxW, nh, D) {
  const m = document.createElement('canvas').getContext('2d'), font = s => `700 ${s}px B612, 'Trebuchet MS', sans-serif`;
  let ns = nh, us = nh * .4; m.font = font(ns); const nw = m.measureText(text).width; if (nw > maxW) ns *= maxW / nw;
  m.font = font(us); let uw = unit ? m.measureText(unit).width : 0; if (uw > maxW) { us *= maxW / uw; uw = maxW; }
  m.font = font(ns); const padX = nh * .42, padY = nh * .26, w = Math.max(m.measureText(text).width, uw, nh * 1.6) + padX * 2, h = padY * 2 + ns * .8 + (unit ? us * 1.35 : 0), M = nh * .5;
  return [0, 1].map(odd => ({ w: w + M * 2, h: h + M * 2, m: M, c: canvas((w + M * 2) * D, (h + M * 2) * D, g => {
    g.scale(D, D); g.translate(M, M);
    const box = (i, r) => { g.beginPath(); g.roundRect(i, i, w - i * 2, h - i * 2, r); };
    g.shadowColor = '#ffb03a'; g.shadowBlur = nh * .45 * D; g.fillStyle = '#7a3a10'; box(0, nh * .26); g.fill(); g.shadowBlur = 0;
    let f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#fff0b0'); f.addColorStop(.3, GOLD); f.addColorStop(1, '#c4690f'); g.fillStyle = f; box(nh * .02, nh * .25); g.fill();
    f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#1a1f52'); f.addColorStop(1, '#0c1030'); g.fillStyle = f; box(nh * .15, nh * .14); g.fill();
    const b = nh * .085, step = nh * .3, dots = []; // Glühbirnen im Rahmen
    for (let k = 0, n = Math.round((w - b * 2) / step); k <= n; k++) { const x = b + (w - b * 2) * k / n; dots.push([x, b], [x, h - b]); }
    for (let k = 1, n = Math.round((h - b * 2) / step); k < n; k++) { const y = b + (h - b * 2) * k / n; dots.push([b, y], [w - b, y]); }
    dots.forEach(([x, y], i) => { if ((x === b || x === w - b) && (y === b || y === h - b)) { x += (x === b ? 1 : -1) * nh * .04; y += (y === b ? 1 : -1) * nh * .04; } const on = (Math.floor(i / 2) + odd) % 2; g.shadowColor = '#fff2b8'; g.shadowBlur = on ? nh * .16 * D : 0; g.fillStyle = on ? '#fffbe6' : '#b8791f'; g.beginPath(); g.arc(x, y, nh * .036, 0, TAU); g.fill(); });
    g.textAlign = 'center'; g.font = font(ns); g.shadowColor = '#ff9a2e'; g.shadowBlur = nh * .3 * D; g.fillStyle = '#fff6d6'; g.fillText(text, w / 2, padY + ns * .77); g.shadowBlur = 0; g.fillText(text, w / 2, padY + ns * .77);
    if (unit) { g.font = font(us); g.fillStyle = GOLD; g.fillText(unit, w / 2, h - padY * .95); }
  }) }));
}

export function playCutscene({ root, heroes, answerText, unit = '', exact, title, subtitle, sound, sky, altitude, kind = 'ring', rival = null, names = [] }) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, n = clamp(heroes.length, 1, 3), crew = heroes.slice(0, n);
  if (calm || n > 1) rival = null;
  if (!rival && !['ring', 'dive', 'storm'].includes(kind)) kind = 'storm';
  if (kind === 'ring' || kind === 'dive') rival = null;
  // HIT: Flug durch den Ring. FALL: Der Verfolgte wird getroffen und steigt aus.
  const HIT = { ring: 3.3, dive: 4.2, storm: 6, race: 5.4, ram: 6.6, loop: 6.2, turbo: 6, spiral: 6, stall: 6 }[kind], FALL = rival ? { ram: 3.95, storm: 3.7 }[kind] ?? Infinity : Infinity, EJECT = FALL + .62;
  // BANG: Sprechblase im Moment des Überholens [Zeit, Text]
  const BANG = { ram: [FALL, tr`RUMMS!`], turbo: [3.42, tr`WUSCH!`], stall: [2.75, tr`PUFF!`] }[kind];
  const END = HIT + (exact ? 4.7 : 3.2) + (FALL < 9 ? .3 : 0), all = rival ? [...crew, rival] : crew, cast = rival ? [rival, crew[0]] : crew, m = cast.length, Q = rival ? 1.65 : 1.3;
  const el = (cls, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
  const cb = el('', '', 'canvas'), cf = el('', '', 'canvas'), fleet = el('cs-fleet'), close = el('cs-close'), scrim = el('cs-scrim'), cap = el('cs-cap', '<h2></h2><p></p>'), bars = [el('cs-bar t'), el('cs-bar b')];
  cap.firstChild.textContent = title; cap.lastChild.textContent = subtitle;
  const planes = all.map(a => el('cs-plane', planeSvg(a))), shots = calm ? [] : cast.map((a, i) => { const s = el('cs-shot'); s.append(el('', planeSvg(a))); if (rival && names[i]) { const b = el('cs-name', '', 'b'); b.textContent = names[i]; s.append(b); } return s; });
  const chute = FALL < 9 ? el('cs-chute', chuteSvg(rival)) : null; if (chute) { chute.hidden = true; fleet.append(chute); }
  fleet.prepend(...planes); close.append(...shots); root.replaceChildren(cb, fleet, close, cf, scrim, cap, ...bars); root.hidden = false; root.style.opacity = calm ? 0 : 1;
  const B = cb.getContext('2d'), F = cf.getContext('2d'), colors = all.map(a => PLANES[a.color]), looks = cast.map(a => PLANES[a.color]);
  const warm = glowDot('#ffc46a'), white = glowDot('#ffffff'), smoke = glowDot('#e8edff'), soot = glowDot('#241d38'), fire = glowDot('#ff7a2e'), tint = colors.map(c => glowDot(c[0])), burst = sunburst(colors[0][0]), sprites = calm ? [] : getClouds();

  let boom, W, H, D, P, hx, hy, rx, ry, rings, boards, heroY, heroS, capTop;
  function fit() {
    W = innerWidth; H = innerHeight; D = Math.min(devicePixelRatio || 1, Math.sqrt(2.3e6 / (W * H)), 2);
    for (const c of [cb, cf]) { c.width = Math.round(W * D); c.height = Math.round(H * D); }
    P = Math.min(W * .34, H * .56) * (rival ? .8 : [1, .76, .62][n - 1]); ry = Math.min(H * .27, W * .24) * (calm ? .8 : 1); rx = ry * .36; hx = W * (calm ? .5 : .62); hy = H * (calm ? .5 : .57);
    rings = [ringHalf(false, rx, ry, D), ringHalf(true, rx, ry, D)];
    boards = signBoards(answerText, unit, Math.min(hx - W * .07, W * .93 - hx) * 2 - H * .1, H * (unit ? .095 : .115), D);
    // Titel so groß wie möglich, höchstens zwei Zeilen und nie höher als ein Viertel des Bildes.
    const [h2, p] = cap.children; let s = Math.min(H * .11, W * .075) / .94;
    do { s *= .94; h2.style.fontSize = s + 'px'; p.style.fontSize = Math.max(H * .032, Math.min(s * .46, H * .046)) + 'px'; } while (s > H * .03 && (cap.offsetHeight > H * .27 || h2.offsetHeight > s * 2.4 || h2.scrollWidth > cap.clientWidth));
    capTop = H * .89 - cap.offsetHeight; if (BANG) boom = boomStar(BANG[1], H * .3, D);
    heroS = Math.min(rival ? 1.62 : [1.3, 1.24, 1.3][n - 1], (capTop - H * .115) / (P * .68)); heroY = (H * .115 + capTop) / 2 + P * heroS * .015;
    for (const p of planes) p.style.width = P * Q + 'px'; // größer angelegt, damit das Heldenbild scharf bleibt
    shots.forEach((e, i) => {
      const pw = W / m, u = Math.min(H * .66 / 85, pw * (m > 1 ? .84 : .5) / 74), sl = m > 1 ? H * .09 : 0, x0 = i * pw, d = e.firstChild;
      e.style.clipPath = m > 1 ? `polygon(${i ? x0 + sl : -9}px 0, ${i < m - 1 ? x0 + pw + sl - 5 : W + 9}px 0, ${i < m - 1 ? x0 + pw - sl - 5 : W + 9}px 100%, ${i ? x0 - sl : -9}px 100%)` : '';
      e.style.background = m > 1 ? `linear-gradient(100deg, ${looks[i][1]}, ${looks[i][0]} 60%, ${looks[i][1]})` : '';
      if (e.children[1]) Object.assign(e.children[1].style, { left: x0 + pw * .5 + 'px', bottom: H * .1 + 'px', fontSize: Math.min(H * .06, pw * .075) + 'px' });
      Object.assign(d.style, { width: 240 * u + 'px', left: x0 + pw * .5 - 122 * u + 'px', top: H * .55 - 47 * u + 'px', transformOrigin: `${122 * u}px ${50 * u}px` });
    });
  }

  // ---------- Bahn ----------
  const LOOP = HIT + .2, LAND = exact ? HIT + 1.75 : HIT + 1.05;
  const slot = i => (n === 1 ? [0, 0] : n === 2 ? [[.3, -.42], [-.36, .4]][i] : [[.42, 0], [-.42, -.56], [-.42, .56]][i]); // Formation in Flugzeugbreiten
  const line = i => (n === 1 ? 0 : n === 2 ? [-.23, .23][i] : [0, -.3, .3][i]);
  // [Zeit, x, y, Größe, Neigung] bis kurz vor dem Ring. Dahinter fliegen alle Fassungen gleich weiter.
  const APPROACH = {
    ring: [[1, .1, .7, 1.3, -10], [1.75, .2, .6, 1.12, -5], [2.45, .26, .55, 1, 2], [2.9, .33, .575, 1, 1]],
    dive: [[1, .1, .5, 1.3, -10], [1.7, .27, .3, 1.05, -16], [2.15, .33, .27, 1, 12], [2.75, .38, .5, 1.1, 48], [3.15, .4, .74, 1.12, 18], [3.6, .44, .73, 1.06, -20]],
    storm: [[1, .1, .7, 1.25, -10], [1.75, .22, .6, 1.08, -5], [2.35, .27, .7, 1, 10], [2.95, .22, .42, 1, -14], [3.55, .28, .66, 1, 12], [4.3, .25, .5, 1, -6], [5.2, .31, .59, 1, 3]],
    race: [[1, 0, .74, 1.25, -8], [1.75, .28, .7, 1.05, -3], [2.3, .42, .71, 1, 1], [2.9, .32, .7, 1, -1], [3.45, .4, .71, 1, 1], [3.95, .24, .7, 1, -2], [4.5, .5, .62, 1.05, -5], [4.95, .5, .575, 1, 1]],
    ram: [[1, -.4, .62, 1, 0], [2.1, -.3, .62, 1, 0], [2.9, .13, .6, 1, -3], [3.5, .08, .61, 1, -5], [FALL, 'touch', .575, 1.06, 2], [4.3, .37, .55, 1, -6], [4.9, .27, .57, 1, 1], [6, .32, .575, 1, 1]],
    loop: [[1, 0, .74, 1.25, -8], [1.75, .18, .7, 1.05, -3], [2.5, .15, .71, 1, 1], [2.95, .24, .71, 1, 0], [4.2, .7, .66, 1, 0], [4.8, .52, .58, 1, -2], [5.5, .34, .575, 1, 1]],
    turbo: [[1, -.4, .6, 1, 0], [2, -.3, .58, .8, 0], [2.6, .1, .58, .8, -2], [3.25, .07, .58, .82, -4], [3.42, .4, .56, 1, -2], [3.65, .86, .52, 1.12, -4], [4.3, .74, .54, 1.04, 0], [5, .44, .58, 1, 2], [5.5, .34, .575, 1, 1]],
    spiral: [[1, 0, .6, 1.25, -8], [1.75, .15, .54, 1.05, -3], [2.4, .19, .53, 1, 0], [3.3, .46, .53, 1, 0], [4.1, .72, .53, 1, 0], [4.7, .52, .57, 1, 1], [5.4, .34, .575, 1, 1]],
    stall: [[1, 0, .72, 1.25, -8], [1.75, .2, .7, 1.05, -3], [2.6, .14, .7, 1, 1], [3.3, .3, .64, 1, -5], [4, .6, .52, 1.05, -5], [4.6, .5, .55, 1, 2], [5.3, .34, .575, 1, 1]],
  }[kind];
  const CHASED = {
    race: [[1, .16, .5, 1.25, -8], [1.75, .44, .42, 1.05, -3], [2.3, .34, .41, 1, 1], [2.9, .47, .42, 1, -1], [3.45, .36, .41, 1, 1], [3.95, .5, .42, 1, -1], [4.35, .44, .4, 1, 7], [4.8, .22, .33, 1, -20], [5.3, -.35, .2, 1, -28]],
    storm: [[1, .3, .5, 1.25, -10], [1.75, .6, .42, 1.05, -4], [2.35, .66, .52, 1, 8], [2.95, .6, .34, 1, -10], [FALL, .64, .48, 1, 6]],
    ram: [[1, .12, .68, 1.25, -10], [1.75, .52, .59, 1.06, -4], [2.4, .62, .56, 1, 2], [3.2, .58, .58, 1, -1], [FALL, .6, .565, 1, 1]],
    loop: [[1, .18, .56, 1.25, -10], [1.75, .54, .53, 1.05, -4], [2.4, .5, .55, 1, 1], [3.1, .53, .55, 1, -1], [3.7, .47, .57, 1, 1], [4.2, .36, .58, 1, 5], [4.7, .14, .54, 1, -8], [5.3, -.36, .44, 1, -14]],
    turbo: [[1, .16, .6, 1.25, -10], [1.75, .56, .55, 1.05, -4], [2.5, .52, .57, 1, 1], [3.1, .55, .56, 1, -1], [3.42, .55, .56, 1, 0], [3.8, .44, .34, 1, -230], [4.3, .3, .36, .95, -520], [4.8, .14, .5, .95, -700], [5.4, -.36, .56, .95, -726]],
    spiral: [[1, .2, .58, 1.25, -10], [1.75, .52, .54, 1.05, -4], [2.4, .5, .54, 1, 1], [3.2, .52, .53, 1, -1], [4, .46, .54, 1, 1], [4.5, .3, .56, 1, 8], [5.2, -.36, .5, 1, -14]],
    stall: [[1, .18, .54, 1.25, -10], [1.75, .56, .44, 1.05, -4], [2.75, .6, .43, 1, 0], [3.1, .56, .39, 1, -16], [3.6, .47, .42, 1, 10], [4.1, .36, .5, 1, -6], [4.7, .18, .74, 1, 26], [5.4, -.12, 1.45, 1, 40]],
  }[kind];
  const turn = s => TAU * 2 * smooth(2.3, 4.3, s); // Schraube: zweimal um den Zweiten herum
  function rivalPose(s) {
    let [x, y, k, rot] = track(CHASED, s); const q = s - FALL;
    if (q > 0) { const hard = kind === 'ram'; x += hard ? .17 * out(0, .9, q) - .12 * smooth(.8, 2, q) : -.1 * q; y += hard ? -.42 * q + .5 * q * q : .03 * q + .34 * q * q; rot += hard ? 640 * q : 34 * smooth(0, 1.2, q) + Math.sin(q * 26) * 7; k *= 1 - .12 * smooth(0, 1.5, q); }
    else if (kind === 'race' && s > 4) rot += Math.sin(s * 24) * 9 * smooth(4, 4.4, s);
    else if (kind === 'loop' || kind === 'spiral') rot += Math.sin(s * 22) * 9 * smooth(3.9, 4.2, s); // durchgeschüttelt vom Überholen
    else if (kind === 'stall') rot += Math.sin(s * 30) * 5 * smooth(2.75, 2.9, s) * (1 - smooth(3.9, 4.3, s));
    return [x * W, y * H + Math.sin(s * 3.4) * H * .006, k, rot + (q > 0 ? 0 : Math.sin(s * 2.6) * 1.4)];
  }
  function pose(i, s) {
    if (i >= n) return rivalPose(s);
    const near = APPROACH.map(k => (k[1] === 'touch' ? [k[0], .6 - .9 * P / W, ...k.slice(2)] : k)), wide = [...near, [HIT, .62, .57, .97, 0], [HIT + .2, .73, .565, .97, -2]];
    let [x, y, k, rot] = track(exact ? wide : [...wide.slice(0, -1), [HIT + .3, .77, .54, 1, -9], [LAND, .5, heroY / H, heroS, -4], [END, .5, heroY / H, heroS * 1.04, 0]], s);
    x *= W; y *= H;
    if (kind === 'loop') { const a = TAU * smooth(2.95, 4.15, s), R = H * .235; x += Math.sin(a) * R * 1.25; y -= (1 - Math.cos(a)) * R; rot -= a * 180 / Math.PI; }
    if (kind === 'spiral') { const a = turn(s), on = smooth(2.3, 2.7, s) * (1 - smooth(3.9, 4.3, s)); y -= Math.sin(a) * H * .24 * on; k *= 1 + .2 * Math.cos(a) * on; rot -= Math.cos(a) * 16 * on; }
    if (kind === 'turbo') { const q = smooth(2.5, 3.2, s) * (1 - smooth(3.24, 3.3, s)); x += Math.sin(s * 71) * W * .003 * q; y += Math.sin(s * 57) * H * .005 * q; } // zittert vor dem Start
    if (exact && s > LOOP) { // Looping: Der Winkel läuft einmal herum, oben etwas weiter weg
      const a = smooth(LOOP - .35, LAND - .25, s) * TAU, R = H * .16, m = smooth(LOOP + .55, LAND + .1, s);
      x = lerp(W * .73, W * .5, m) + Math.sin(a) * R * 1.25; y = lerp(lerp(H * .565, H * .61, smooth(LOOP, LOOP + .4, s)), heroY, m) - (1 - Math.cos(a)) * R; k = lerp(.97, heroS, m) * (1 - .1 * (1 - Math.cos(a))); rot = -a * 180 / Math.PI - 2 - 2 * m;
    }
    const spread = smooth(LAND - .55, LAND + .1, s), [dx, dy] = slot(i), bob = Math.sin(s * 3.1 + i * 2) * H * .006;
    return [x + lerp(dx * P * k, line(i) * W, spread), y + lerp(dy * P * .5, i && n === 3 ? H * .035 : 0, spread) + bob, k, rot + Math.sin(s * 2.3 + i) * 1.4];
  }

  // ---------- Teilchen ----------
  const trails = all.map(() => []), bits = [], sparks = [], rand = (a, b) => a + Math.random() * (b - a), CONF = ['#ffd23f', '#ff6b35', '#46bdf5', '#37cf8e', '#ff7fb5', '#ffffff', ...colors.map(c => c[0])];
  const confetti = (num, x, y, vx, vy, spread) => { for (let i = 0; i < num; i++) { const a = rand(0, TAU), v = rand(.15, 1) * spread; bits.push({ x: x + Math.cos(a) * v * .16, y: y + Math.sin(a) * v * .22, vx: vx + Math.cos(a) * v, vy: vy + Math.sin(a) * v, r: rand(0, 6), vr: rand(-9, 9), s: rand(.006, .013) * H, c: CONF[i % CONF.length], f: rand(5, 12) }); } };
  // Vordergrundwolken [Start, Oberkante, Breite, Tempo, Deckkraft]: Die erste verdeckt den Schnitt, die übrigen bleiben unter Flugzeug und Schild.
  const shapes = [[.66, 1.1, 2.2, .8], [.72, 1.5, 3, .7], [.68, 1.2, 2.4, .8], [.74, 1.7, 3.2, .7]], flock = [[1.12, .02, 1.9, 2.9, 1]];
  for (let t = 1.41, i = 0; t < HIT - .3; t += [.19, .38, .19, .2][i++ % 4]) flock.push([t, ...shapes[i % 4]]);
  const rain = kind === 'storm' && !calm ? Array.from({ length: 90 }, () => [Math.random() * 1.3, Math.random(), rand(.05, .13), rand(.8, 1.3)]) : [];
  // Blitze [Zeit, x, Ziel]: Der letzte trifft den Verfolgten, falls einer da ist.
  const bolts = kind === 'storm' ? [[2.2, .8, .9], [2.95, .42, .9], [3.7, .64, rival ? .44 : .9]].map(([t, x, y]) => ({ t, y, pts: Array.from({ length: 13 }, (_, i) => x + (i && i < 12 ? rand(-.035, .035) : 0) + (1 - i / 12) * .05) })) : [];
  const cues = [...bolts.map(b => [b.t, () => sound?.thunder()]), ...(kind === 'race' ? [[3.95, () => sound?.boost()]] : []), ...(kind === 'ram' ? [[3.5, () => sound?.boost()], [FALL, () => sound?.crash()]] : []), ...({ loop: [[2.9, () => sound?.boost()]], turbo: [[3.25, () => sound?.boost()], [3.42, () => sound?.crash()]], spiral: [[2.4, () => sound?.boost()]], stall: [[2.75, () => sound?.pop()], [3.15, () => sound?.pop()], [3.5, () => sound?.pop()], [3.7, () => sound?.boost()]] }[kind] ?? []), ...(FALL < 9 ? [[EJECT, () => sound?.pop()]] : [])];
  const gusts = Array.from({ length: 34 }, () => ({ x: Math.random() * 1.4, y: Math.random(), l: rand(.12, .5), v: rand(2, 5), a: rand(.15, .5) }));

  const put = (g, img, x, y, w, h = w, a = 1) => { if (a <= .004) return; g.globalAlpha = Math.min(1, a); g.drawImage(img, x - w / 2, y - h / 2, w, h); };
  function drawRing(g, half, x, y, k, s) {
    put(g, rings[half], x, y, rings[half].width / D * k, rings[half].height / D * k);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 9; i++) { const an = (half ? Math.PI / 2 : -Math.PI / 2) + (i + .5) / 9 * Math.PI, on = (i + Math.floor(s * 7)) % 3 ? .35 : 1; put(g, warm, x + Math.cos(an) * rx * k, y + Math.sin(an) * ry * k, ry * .3 * k * (half ? 1 : .75), undefined, on); }
    g.globalCompositeOperation = 'source-over';
  }

  // ---------- Bild ----------
  let start = 0, last = 0, s = 0, raf = 0, hit = false, party = false, done = false, resolve;
  const finished = new Promise(r => (resolve = r));
  function draw(r, dt) {
    if ((s > HIT - .08 && s < HIT + .09) || (s > FALL - .03 && s < FALL + .1)) dt *= .3; // Zeitlupe im Moment des Treffers
    s += dt;
    while (cues.length && s >= cues[0][0]) cues.shift()[1]();
    const hitAge = s - HIT, hurt = s - FALL, bang = BANG ? s - BANG[0] : -1, shake = ((hurt > 0 ? .024 * Math.exp(-hurt * 4) : kind === 'turbo' && bang > 0 ? .026 * Math.exp(-bang * 4) : 0) + smooth(1.3, 1.7, s) * (1 - smooth(HIT, HIT + .4, s)) * .0035 + (hitAge > 0 ? .016 * Math.exp(-hitAge * 5) : 0)) * H, whip = 1 - out(1.02, 1.62, s);
    const zoom = 1 + .05 * smooth(-.1, .06, hitAge) * (1 - smooth(.15, .7, hitAge)), camX = (Math.sin(s * 41) + Math.sin(s * 67) * .6) * shake + whip * W * 1.15, camY = Math.cos(s * 37) * shake;
    const cx = hx * (1 - zoom) + camX, cy = hy * (1 - zoom) + camY, flat = () => F.setTransform(D, 0, 0, D, 0, 0), world = g => g.setTransform(D * zoom, 0, 0, D * zoom, D * cx, D * cy);
    B.setTransform(1, 0, 0, 1, 0, 0); F.setTransform(1, 0, 0, 1, 0, 0); B.clearRect(0, 0, cb.width, cb.height); F.clearRect(0, 0, cf.width, cf.height); world(B);
    fleet.style.transform = `translate(${cx}px,${cy}px) scale(${zoom})`;

    // Nahaufnahme
    const cu = s < 1.5; close.style.display = cu ? '' : 'none'; fleet.style.visibility = s > 1 ? '' : 'hidden'; flat();
    if (cu) {
      const go = smooth(.98, 1.3, s); close.style.transform = `translateX(${-go * 125}%) skewX(${go * 14}deg)`;
      shots.forEach((e, i) => { const q = out(.04 + i * .1, .42 + i * .1, s); e.style.transform = m > 1 ? `translateY(${(1 - q) * (i % 2 ? 100 : -100)}%)` : `translateX(${(1 - q) * -70}%)`; e.classList.toggle('focus', s > .5); e.firstChild.style.transform = `translate(${Math.sin(s * 31 + i) * H * .002}px,${Math.sin(s * 9 + i) * H * .006}px) scale(${1 + s * .09 + .05 * back(.48, .7, s)}) rotate(${-3 + s * 2}deg)`; });
      F.globalCompositeOperation = 'lighter';
      for (let i = 0; i < m; i++) { const g = smooth(.62, .72, s) * (1 - smooth(.72, .95, s)), x = W / m * (i + .5) + H * (m > 1 ? .055 : .085), y = H * .585; put(F, white, x, y, H * .3 * g, H * .012, g); put(F, white, x, y, H * .012, H * .22 * g, g); put(F, white, x, y, H * .07 * g, undefined, g); } // Funkeln im Auge
      F.globalCompositeOperation = 'source-over';
    }
    const rush = cu ? .8 + 2 * smooth(.95, 1.15, s) * (1 - smooth(1.25, 1.5, s)) : .5 * (1 - smooth(HIT, HIT + .4, s)); // Fahrtwind und Reißschwenk
    if (rush > .02) {
      F.fillStyle = '#fff';
      for (const g of gusts) { g.x -= dt * g.v * (rush > 1 ? 1.6 : 1); if (g.x + g.l < 0) { g.x = 1 + Math.random() * .3; g.y = Math.random(); } const mid = rush < 1 && Math.abs(g.y - .5) < .28 ? .25 : 1; F.globalAlpha = clamp(g.a * rush * mid * .7); F.fillRect(g.x * W, g.y * H, g.l * W * (rush > 1 ? 1.8 : 1), H * (rush > 1 ? .012 : .003) * (.4 + g.a * 2)); }
    }
    if (s < 1) return;
    world(F);

    // Gewitter: dunkler Himmel, Blitze, Regen
    const gloom = kind === 'storm' ? smooth(1.2, 1.8, s) * (1 - smooth(4.3, 5, s)) : 0;
    if (gloom) {
      B.setTransform(D, 0, 0, D, 0, 0); B.globalAlpha = .74 * gloom; B.fillStyle = '#0a0f2c'; B.fillRect(0, 0, W, H); B.globalAlpha = 1; world(B);
      for (const b of bolts) {
        const q = s - b.t; if (q < 0 || q > .5) continue;
        const f = q < .07 ? 1 : q < .12 ? .35 : Math.exp(-(q - .12) * 9); B.lineJoin = 'round';
        put(B, white, b.pts[12] * W, b.y * H, H * 1.1, undefined, f * .5); put(B, white, b.pts[0] * W, 0, W * 1.3, H, f * .4);
        for (const [c, lw, al] of [['#8fb4ff', .022, .35], ['#dfe9ff', .009, .8], ['#ffffff', .004, 1]]) { B.globalAlpha = f * al; B.strokeStyle = c; B.lineWidth = H * lw; B.beginPath(); b.pts.forEach((x, i) => B.lineTo(x * W, i / 12 * b.y * H)); B.stroke(); B.beginPath(); B.moveTo(b.pts[5] * W, 5 / 12 * b.y * H); B.lineTo((b.pts[5] + .05) * W, 7 / 12 * b.y * H); B.lineTo((b.pts[5] + .06) * W, 9 / 12 * b.y * H); B.stroke(); }
        B.globalAlpha = 1;
      }
      flat(); F.strokeStyle = '#cfdcff'; F.lineWidth = H * .0022; F.globalAlpha = .4 * gloom; F.beginPath();
      for (const p of rain) { p[1] += dt * 2.6 * p[3]; p[0] -= dt * 1.1 * p[3]; if (p[1] > 1) { p[1] = -.1; p[0] = Math.random() * 1.4; } F.moveTo(p[0] * W, p[1] * H); F.lineTo((p[0] + p[2] * .42) * W, (p[1] - p[2]) * H); }
      F.stroke(); F.globalAlpha = 1; world(F);
    }

    // Strahlenkranz im Heldenbild
    const glory = smooth(LAND - .5, LAND + .2, s);
    if (glory) { B.globalCompositeOperation = 'lighter'; B.save(); B.translate(W / 2, heroY); B.rotate(s * .16); put(B, burst, 0, 0, H * 2.1, undefined, glory * .85); B.restore(); put(B, warm, W / 2, heroY, H * 1.15, H * .95, glory * .28); B.globalCompositeOperation = 'source-over'; }

    // Kondensstreifen: Jeder Punkt bleibt in der Luft stehen, die Kamera fliegt weiter. So folgt das Band der echten Bahn.
    const air = lerp(lerp(.62, .1, smooth(HIT, HIT + .3, s)), exact ? .2 : .42, smooth(LAND - .5, LAND + .4, s)), life = exact && s > HIT ? 2 : 1.15, fat = exact && s > HIT ? 1.5 : 1;
    all.forEach((_, i) => {
      const [x, y, k, rot] = pose(i, s), hot = i >= n && (hurt > 0 || (kind === 'stall' && s > 2.75 && (s > 3.6 || Math.sin(s * 19) > -.2))), roll = kind === 'dive' ? Math.cos(TAU * smooth(1.95 + i * .08, 2.75 + i * .08, s)) : kind === 'spiral' && i < n ? Math.cos(turn(s)) : 1, T = trails[i], a = rot * Math.PI / 180, w = P * k;
      planes[i].style.transform = `translate(${x - P * Q / 2}px,${y - P * Q * .3125}px) rotate(${rot}deg) scale(${k / Q},${k / Q * (Math.abs(roll) < .08 ? .08 : roll)})`;
      if (kind === 'spiral' && i < n) planes[i].style.zIndex = Math.cos(turn(s)) >= 0 ? 1 : 0; // mal vor, mal hinter dem Zweiten
      if (i >= n) { planes[i].style.visibility = y > H * 1.4 || x < -W * .3 ? 'hidden' : ''; planes[i].style.filter = hurt > 0 ? `brightness(${kind === 'storm' ? .32 : .62})` : ''; }
      for (const p of T) { p.x -= air * W * dt; p.t += dt; }
      while (T.length && T[0].t > life) T.shift();
      const px = x + (-Math.cos(a) * .44 - Math.sin(a) * .06) * w, py = y + (-Math.sin(a) * .44 + Math.cos(a) * .06) * w, l = T.at(-1);
      // Gleiche Abstände statt gleicher Zeit: sonst klumpt der Rauch, wo das Flugzeug langsam ist.
      const gap = P * .018, far = l ? Math.hypot(px - l.x, py - l.y) : gap, m = Math.min(60, Math.floor(far / gap));
      for (let j = 1; j <= m; j++) T.push(l ? { x: lerp(l.x, px, j * gap / far), y: lerp(l.y, py, j * gap / far), t: l.t * (1 - j / m), w, hot } : { x: px, y: py, t: 0, w, hot });
      for (const p of T) { const q = p.t / life; put(B, p.hot ? soot : smoke, p.x, p.y - q * H * (p.hot ? .05 : .004), p.w * (.07 + q * (p.hot ? .3 : .17)) * fat, undefined, (1 - q) * (p.hot ? .75 : .28)); }
      for (const p of T) { const q = p.t / life; p.hot ? q < .35 && put(B, fire, p.x, p.y, p.w * .16 * (1 - q), undefined, (.35 - q) * 2) : put(B, tint[i], p.x, p.y, p.w * (.055 + q * .07) * fat, undefined, (1 - q) ** 1.4 * .42); }
      // Nachbrenner
      const jet = i ? 0 : kind === 'race' ? smooth(3.9, 4.05, s) * (1 - smooth(5.1, 5.5, s)) : kind === 'ram' ? smooth(3.45, 3.6, s) * (1 - smooth(4, 4.3, s)) : kind === 'loop' ? smooth(2.8, 3, s) * (1 - smooth(3.9, 4.3, s)) : kind === 'turbo' ? smooth(2.5, 3.2, s) * (1 + smooth(3.2, 3.3, s)) * (1 - smooth(3.9, 4.4, s)) : kind === 'spiral' ? .8 * smooth(2.3, 2.5, s) * (1 - smooth(4, 4.4, s)) : kind === 'stall' ? smooth(3.4, 3.6, s) * (1 - smooth(4.1, 4.5, s)) : 0;
      if (jet) { B.globalCompositeOperation = 'lighter'; for (let j = 0; j < 9; j++) { const z = j / 8, f = w * (.02 + z * .5 * Math.max(1, jet)) * (.8 + .4 * Math.random()); put(B, j < 3 ? white : j < 6 ? warm : fire, px - Math.cos(a) * f, py - Math.sin(a) * f, w * (.2 - z * .1), undefined, jet * (1 - z * .75)); } B.globalCompositeOperation = 'source-over'; }
    });

    // Ring: kommt aus der Ferne, bleibt lesbar stehen, zieht nach dem Durchflug an der Kamera vorbei
    const RC = HIT - ({ ring: 2.15, dive: 2.15, race: 2.15, ram: 1.7 }[kind] ?? 1.65), late = kind !== 'ring', come = out(RC, RC + .8, s), leave = clamp((s - HIT - .28) / .75) ** 2, k = lerp(.16, 1, come) * (1 + .03 * smooth(1.95, HIT, s)) * (1 + leave * .5), qx = lerp(W * (late ? 1.3 : .93), hx, come) - leave * W * 1.45, qy = lerp(H * .42, hy, come);
    if (leave < 1 && s > RC) {
      drawRing(B, 0, qx, qy, k, s); drawRing(F, 1, qx, qy, k, s);
      // Das Schild hängt am Ring, rutscht aber nie unter den oberen Balken.
      const b = boards[Math.floor(s * 5) % 2], half = (b.h / 2 - b.m) * k; put(F, b.c, qx, Math.max(qy - ry * k - half, H * .115 + half), b.w * k, b.h * k, smooth(RC, RC + .25, s));
    }
    flat(); flock.forEach(([t, y, bw, v, a], i) => { const q = (s - t) * v, w = W * bw; if (q > 0 && q < 1 + bw) put(F, sprites[i % 3], W * (1 - q) + w / 2, H * y + w * .24, w, w * .48, a * .92 * (1 - smooth(HIT, HIT + .35, s))); });
    world(F);

    // Zusammenstoß und Ausstieg am Fallschirm
    if (hurt > 0 && hurt < 1.2) {
      const [ex, ey] = track(CHASED, FALL), bx = ex * W - (kind === 'ram' ? P * .45 : 0), by = ey * H, f = Math.exp(-hurt * 7);
      F.globalCompositeOperation = 'lighter'; put(F, fire, bx, by, H * (.5 + hurt), undefined, f * .9); put(F, white, bx, by, H * .5, undefined, f * f); F.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + .4, d = out(0, 1.1, hurt) * H * (.12 + (i % 3) * .06), q = hurt / 1.1; if (q < 1) put(F, i % 2 ? smoke : soot, bx + Math.cos(a) * d - hurt * W * .2, by + Math.sin(a) * d * .8, H * (.1 + q * .16), undefined, (1 - q) * .55); }
    }
    if (boom && bang > 0 && bang < .95) {
      const [ex, ey] = track(CHASED, BANG[0]), bx = ex * W - (kind === 'ram' ? P * .35 : 0), by = ey * H;
      if (kind === 'turbo') { // Druckwelle beim Durchstarten
        F.globalCompositeOperation = 'lighter'; put(F, white, bx, by, H * .7, undefined, Math.exp(-bang * 7));
        for (const d of [0, .1]) { const q = clamp((bang - d) / .6), e = out(0, 1, q) * H * .5; if (q > 0 && q < 1) { F.globalAlpha = (1 - q) ** 1.4; F.strokeStyle = '#dfe9ff'; F.lineWidth = H * .018 * (1 - q * .7); F.beginPath(); F.ellipse(bx, by, e * .45, e, 0, 0, TAU); F.stroke(); } }
        F.globalCompositeOperation = 'source-over'; F.globalAlpha = 1;
      }
      if (kind === 'stall') for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, d = out(0, .9, bang) * H * .13; put(F, i % 2 ? smoke : soot, bx - P * .5 + Math.cos(a) * d - bang * W * .12, by + Math.sin(a) * d * .8, H * (.08 + bang * .14), undefined, (1 - bang / .95) * .7); }
      const stall = kind === 'stall', z = Math.max(0, back(0, .22, bang)) * (1 + bang * .12) * (stall ? .72 : 1); put(F, boom, stall ? bx - P * .72 - bang * W * .1 : bx, by - H * (stall ? .06 : .2), boom.width / D * z, boom.height / D * z, 1 - smooth(.7, .95, bang));
    }
    if (chute) {
      const q = s - EJECT, on = q > 0 && s < HIT + 1; chute.hidden = !on;
      if (on) {
        const [sx, sy] = rivalPose(EJECT), h = H * .4, open = back(.18, .5, q), x = lerp(sx, W * .13, smooth(.1, 1.5, q)) - W * .5 * smooth(HIT - EJECT - .1, HIT - EJECT + .7, q), y = lerp(sy, H * .27, out(0, .5, q)) + H * .035 * q;
        chute.style.transform = `translate(${x}px,${y}px) rotate(${Math.sin(q * 2.6) * 9}deg) scale(${lerp(.55, 1, out(0, .5, q))})`; chute.style.setProperty('--h', h + 'px'); chute.firstChild.style.transform = `scale(${Math.max(.05, open)})`;
        planes[n].classList.add('empty');
      }
    }

    // Treffer: Lichtblitz, Druckwellen, Funken, Konfetti
    if (s >= HIT && !hit) {
      hit = true; sound?.fanfare(exact); confetti(exact ? 190 : 110, hx, hy, H * .1, -H * .35, H * 1.15);
      for (let i = 0; i < 70; i++) { const a = rand(0, TAU), v = rand(.5, 1.7) * H; sparks.push({ x: hx + Math.cos(a) * rx, y: hy + Math.sin(a) * ry, vx: Math.cos(a) * v * .8, vy: Math.sin(a) * v, t: 0, l: rand(.25, .7) }); }
    }
    if (hitAge > 0 && hitAge < 1.1) {
      F.globalCompositeOperation = 'lighter'; const f = Math.exp(-hitAge * 6);
      put(F, warm, hx, hy, H * (1 + hitAge * 2.4), undefined, f * .6); put(F, white, hx, hy, H * .6, undefined, f * f * .8); put(F, white, hx, hy, W * 1.5, H * .035, f * .8);
      for (const [d, c, w] of [[0, '#ffb84a', .016], [.09, colors[0][0], .014]]) { const q = clamp((hitAge - d) / .7), e = out(0, 1, q) * H * .75; if (q > 0 && q < 1) { F.globalAlpha = (1 - q) ** 1.5; F.strokeStyle = c; F.lineWidth = H * w * (1 - q * .7); F.beginPath(); F.ellipse(hx, hy, rx + e, ry + e, 0, 0, TAU); F.stroke(); } }
      F.lineCap = 'round'; F.strokeStyle = '#ffe08a'; F.lineWidth = H * .004;
      for (const p of sparks) { p.t += dt; const q = p.t / p.l; if (q >= 1) continue; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += H * 1.2 * dt; F.globalAlpha = 1 - q; F.beginPath(); F.moveTo(p.x, p.y); F.lineTo(p.x - p.vx * .035, p.y - p.vy * .035); F.stroke(); }
      F.globalCompositeOperation = 'source-over';
    }
    if (s > LAND - .05 && !party) { party = true; sky.set(altitude, 6); if (exact) { confetti(80, 0, H, H * .75, -H * 1.35, H * .5); confetti(80, W, H, -H * .75, -H * 1.35, H * .5); } }
    F.globalAlpha = 1;
    for (const p of bits) {
      p.vx *= 1 - 1.5 * dt; p.vy += (H * .85 - p.vy * 1.6) * dt; p.x += (p.vx - (s > LAND ? 0 : W * .12)) * dt; p.y += p.vy * dt; p.r += p.vr * dt; if (p.y > H * 1.05) continue;
      const c = Math.cos(p.r), d = Math.sin(p.r), f = Math.cos(s * p.f + p.r); F.setTransform(D * c, D * d, -D * d * f, D * c * f, D * p.x, D * p.y); F.fillStyle = p.c; F.fillRect(-p.s, -p.s * .6, p.s * 2, p.s * 1.2);
    }

    // Titel
    const c = LAND - .3, show = smooth(c, c + .25, s), pop = back(c, c + .5, s); scrim.style.opacity = show; cap.style.opacity = show; cap.style.transform = `translateY(${(1 - pop) * H * .09}px) scale(${lerp(.92, 1, pop)})`;
  }
  function still() { // Ruhige Fassung ohne Bewegung: Held, Zahl und Titel in einem Bild
    for (const g of [B, F]) { g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); }
    B.globalCompositeOperation = 'lighter'; put(B, warm, hx, hy, H * 1.1, H * .9, .35); B.globalCompositeOperation = 'source-over';
    drawRing(B, 0, hx, hy, 1, 0); drawRing(F, 1, hx, hy, 1, 0);
    const b = boards[0]; put(F, b.c, hx, H * .115 + b.h / 2 - b.m, b.w, b.h);
    planes.forEach((p, i) => (p.style.transform = `translate(${hx + line(i) * W - P * Q / 2}px,${hy - P * Q * .3125}px) scale(${1 / Q})`));
    scrim.style.opacity = cap.style.opacity = 1;
  }
  function frame(t) {
    start ||= last = t; const r = (t - start) / 1000, dt = Math.min(.05, (t - last) / 1000); last = t;
    if (r >= END) return finish();
    if (calm) root.style.opacity = Math.min(smooth(0, .5, r), 1 - smooth(END - .5, END, r));
    else {
      draw(r, dt); const bar = out(0, .4, r); bars.forEach((b, i) => (b.style.transform = `translateY(${(1 - bar) * (i ? 100 : -100)}%)`));
      root.style.opacity = 1 - smooth(END - .25, END, r);
    }
    raf = requestAnimationFrame(frame);
  }
  const refit = () => { fit(); trails.forEach(t => (t.length = 0)); if (calm) still(); };
  function finish() {
    if (done) return; done = true;
    cancelAnimationFrame(raf); clearTimeout(guard); removeEventListener('resize', refit);
    root.hidden = true; root.replaceChildren(); root.style.opacity = ''; sky.set(altitude, 1); resolve();
  }
  // Im Hintergrund-Tab stehen die Bilder still. Damit das Spiel trotzdem weitergeht, gibt es einen Wecker.
  const guard = setTimeout(finish, END * 1000 + 1500);
  addEventListener('resize', refit); fit();
  if (!document.fonts.check('700 40px B612')) document.fonts.load('700 40px B612').then(() => done || refit(), () => {}); // Schild nachzeichnen, falls die Schrift erst jetzt ankommt
  if (calm) { sky.set(altitude, 1); sound?.fanfare(exact); still(); } else { sky.set(altitude, 26); sound?.flyby(HIT * 1000); draw(0, 0); }
  raf = requestAnimationFrame(frame);
  return { finished, skip: finish };
}
