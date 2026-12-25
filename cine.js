// Cutscene: Nahaufnahme, Reißschwenk, Verfolgung durch Wolken, Flug durch den Ring, Heldenbild.
// Eine einzige Uhr treibt alles an. So räumt skip() mit einem Handgriff auf, und jeder Moment lässt sich prüfen.
import { planeSvg, PLANES } from './art.js';
import { cloudSprite } from './sky.js';

const TAU = Math.PI * 2, HIT = 3.3, GOLD = '#ffd23f';
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const out = (a, b, v) => 1 - (1 - clamp((v - a) / (b - a))) ** 3;
const back = (a, b, v) => { const t = clamp((v - a) / (b - a)) - 1; return 1 + 2.4 * t * t * t + 1.4 * t * t; };
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); draw(c.getContext('2d'), c.width, c.height); return c; };
const hex = (c, a) => c + Math.round(clamp(a) * 255).toString(16).padStart(2, '0');
const glowDot = c => canvas(64, 64, g => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, hex(c, 1)); r.addColorStop(.3, hex(c, .5)); r.addColorStop(1, hex(c, 0)); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
/** Weicher Strahlenkranz hinter den Helden. */
const sunburst = c => canvas(512, 512, g => { g.translate(256, 256); for (let i = 0; i < 14; i++) for (let k = 1; k < 6; k++) { const a = i / 14 * TAU, r = g.createRadialGradient(0, 0, 20, 0, 0, 256); r.addColorStop(0, hex(c, .22)); r.addColorStop(1, hex(c, 0)); g.fillStyle = r; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 256, a - .026 * k, a + .026 * k); g.fill(); } });
let clouds; // Wolkenbilder einmal rechnen, dann behalten
const getClouds = () => (clouds ??= [11, 23, 37].map(s => cloudSprite(() => (s = (s * 16807) % 2147483647) / 2147483647).c));
setTimeout(getClouds, 1500);

/** Weiche Bahn durch Stützpunkte [zeit, ...werte]. */
function track(keys, t) {
  if (t <= keys[0][0]) return keys[0].slice(1);
  const n = keys.length - 1; if (t >= keys[n][0]) return keys[n].slice(1);
  const i = keys.findIndex(k => k[0] > t) - 1, a = keys[i], b = keys[i + 1], p = keys[i - 1] ?? a, q = keys[i + 2] ?? b, h = b[0] - a[0], u = (t - a[0]) / h;
  return a.slice(1).map((_, j) => {
    const v = j + 1, m0 = p === a ? 0 : (b[v] - p[v]) / (b[0] - p[0]) * h, m1 = q === b ? 0 : (q[v] - a[v]) / (q[0] - a[0]) * h;
    return (2 * u ** 3 - 3 * u * u + 1) * a[v] + (u ** 3 - 2 * u * u + u) * m0 + (3 * u * u - 2 * u ** 3) * b[v] + (u ** 3 - u * u) * m1;
  });
}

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

export function playCutscene({ root, heroes, answerText, unit = '', exact, title, subtitle, sound, sky, altitude }) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, n = clamp(heroes.length, 1, 3), crew = heroes.slice(0, n), END = exact ? 8 : 6.5;
  const el = (cls, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
  const cb = el('', '', 'canvas'), cf = el('', '', 'canvas'), fleet = el('cs-fleet'), close = el('cs-close'), scrim = el('cs-scrim'), cap = el('cs-cap', '<h2></h2><p></p>'), bars = [el('cs-bar t'), el('cs-bar b')];
  cap.firstChild.textContent = title; cap.lastChild.textContent = subtitle;
  const planes = crew.map(a => el('cs-plane', planeSvg(a))), shots = calm ? [] : crew.map(a => { const s = el('cs-shot'); s.append(el('', planeSvg(a))); return s; });
  fleet.append(...planes); close.append(...shots); root.replaceChildren(cb, fleet, close, cf, scrim, cap, ...bars); root.hidden = false; root.style.opacity = calm ? 0 : 1;
  const B = cb.getContext('2d'), F = cf.getContext('2d'), colors = crew.map(a => PLANES[a.color]);
  const warm = glowDot('#ffc46a'), white = glowDot('#ffffff'), smoke = glowDot('#e8edff'), tint = colors.map(c => glowDot(c[0])), burst = sunburst(colors[0][0]), sprites = calm ? [] : getClouds();

  let W, H, D, P, hx, hy, rx, ry, rings, boards, heroY, heroS, capTop;
  function fit() {
    W = innerWidth; H = innerHeight; D = Math.min(devicePixelRatio || 1, Math.sqrt(2.3e6 / (W * H)), 2);
    for (const c of [cb, cf]) { c.width = Math.round(W * D); c.height = Math.round(H * D); }
    P = Math.min(W * .34, H * .56) * [1, .76, .62][n - 1]; ry = Math.min(H * .27, W * .24) * (calm ? .8 : 1); rx = ry * .36; hx = W * (calm ? .5 : .62); hy = H * (calm ? .5 : .57);
    rings = [ringHalf(false, rx, ry, D), ringHalf(true, rx, ry, D)];
    boards = signBoards(answerText, unit, Math.min(hx - W * .07, W * .93 - hx) * 2 - H * .1, H * (unit ? .095 : .115), D);
    // Titel so groß wie möglich, höchstens zwei Zeilen und nie höher als ein Viertel des Bildes.
    const [h2, p] = cap.children; let s = Math.min(H * .11, W * .075) / .94;
    do { s *= .94; h2.style.fontSize = s + 'px'; p.style.fontSize = Math.max(H * .032, Math.min(s * .46, H * .046)) + 'px'; } while (s > H * .03 && (cap.offsetHeight > H * .27 || h2.offsetHeight > s * 2.4 || h2.scrollWidth > cap.clientWidth));
    capTop = H * .89 - cap.offsetHeight; heroS = Math.min([1.3, 1.24, 1.3][n - 1], (capTop - H * .115) / (P * .68)); heroY = (H * .115 + capTop) / 2 + P * heroS * .015;
    for (const p of planes) p.style.width = P * 1.3 + 'px'; // größer angelegt, damit das Heldenbild scharf bleibt
    shots.forEach((e, i) => {
      const pw = W / n, u = Math.min(H * .66 / 85, pw * (n > 1 ? .84 : .5) / 74), sl = n > 1 ? H * .09 : 0, x0 = i * pw, d = e.firstChild;
      e.style.clipPath = n > 1 ? `polygon(${i ? x0 + sl : -9}px 0, ${i < n - 1 ? x0 + pw + sl - 5 : W + 9}px 0, ${i < n - 1 ? x0 + pw - sl - 5 : W + 9}px 100%, ${i ? x0 - sl : -9}px 100%)` : '';
      e.style.background = n > 1 ? `linear-gradient(100deg, ${colors[i][1]}, ${colors[i][0]} 60%, ${colors[i][1]})` : '';
      Object.assign(d.style, { width: 240 * u + 'px', left: x0 + pw * .5 - 122 * u + 'px', top: H * .55 - 47 * u + 'px', transformOrigin: `${122 * u}px ${50 * u}px` });
    });
  }

  // ---------- Bahn ----------
  const LOOP = HIT + .2, LAND = exact ? HIT + 1.75 : HIT + 1.05;
  const slot = i => (n === 1 ? [0, 0] : n === 2 ? [[.3, -.42], [-.36, .4]][i] : [[.42, 0], [-.42, -.56], [-.42, .56]][i]); // Formation in Flugzeugbreiten
  const line = i => (n === 1 ? 0 : n === 2 ? [-.23, .23][i] : [0, -.3, .3][i]);
  function pose(i, s) {
    const wide = [[1, .1, .7, 1.3, -10], [1.75, .2, .6, 1.12, -5], [2.45, .26, .55, 1, 2], [2.9, .33, .575, 1, 1], [HIT, .62, .57, .97, 0], [HIT + .2, .73, .565, .97, -2]];
    let [x, y, k, rot] = track(exact ? wide : [...wide.slice(0, -1), [HIT + .3, .77, .54, 1, -9], [LAND, .5, heroY / H, heroS, -4], [END, .5, heroY / H, heroS * 1.04, 0]], s);
    x *= W; y *= H;
    if (exact && s > LOOP) { // Looping: Der Winkel läuft einmal herum, oben etwas weiter weg
      const a = smooth(LOOP - .35, LAND - .25, s) * TAU, R = H * .16, m = smooth(LOOP + .55, LAND + .1, s);
      x = lerp(W * .73, W * .5, m) + Math.sin(a) * R * 1.25; y = lerp(lerp(H * .565, H * .61, smooth(LOOP, LOOP + .4, s)), heroY, m) - (1 - Math.cos(a)) * R; k = lerp(.97, heroS, m) * (1 - .1 * (1 - Math.cos(a))); rot = -a * 180 / Math.PI - 2 - 2 * m;
    }
    const spread = smooth(LAND - .55, LAND + .1, s), [dx, dy] = slot(i), bob = Math.sin(s * 3.1 + i * 2) * H * .006;
    return [x + lerp(dx * P * k, line(i) * W, spread), y + lerp(dy * P * .5, i && n === 3 ? H * .035 : 0, spread) + bob, k, rot + Math.sin(s * 2.3 + i) * 1.4];
  }

  // ---------- Teilchen ----------
  const trails = crew.map(() => []), bits = [], sparks = [], rand = (a, b) => a + Math.random() * (b - a), CONF = ['#ffd23f', '#ff6b35', '#46bdf5', '#37cf8e', '#ff7fb5', '#ffffff', ...colors.map(c => c[0])];
  const confetti = (num, x, y, vx, vy, spread) => { for (let i = 0; i < num; i++) { const a = rand(0, TAU), v = rand(.15, 1) * spread; bits.push({ x: x + Math.cos(a) * v * .16, y: y + Math.sin(a) * v * .22, vx: vx + Math.cos(a) * v, vy: vy + Math.sin(a) * v, r: rand(0, 6), vr: rand(-9, 9), s: rand(.006, .013) * H, c: CONF[i % CONF.length], f: rand(5, 12) }); } };
  // Vordergrundwolken [Start, Oberkante, Breite, Tempo, Deckkraft]: Die erste verdeckt den Schnitt, die übrigen bleiben unter Flugzeug und Schild.
  const flock = [[1.12, .02, 1.9, 2.9, 1], [1.41, .66, 1.1, 2.2, .8], [1.6, .72, 1.5, 3, .7], [1.98, .68, 1.2, 2.4, .8], [2.17, .74, 1.7, 3.2, .7], [2.36, .66, 1, 2.1, .8], [2.74, .72, 1.4, 2.8, .7], [2.93, .68, 1.1, 2.3, .8]];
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
    if (r > HIT - .08 && r < HIT + .5) dt *= .3; // Zeitlupe im Moment des Treffers
    s += dt;
    const hitAge = s - HIT, shake = (smooth(1.3, 1.7, s) * (1 - smooth(HIT, HIT + .4, s)) * .0035 + (hitAge > 0 ? .016 * Math.exp(-hitAge * 5) : 0)) * H, whip = 1 - out(1.02, 1.62, s);
    const zoom = 1 + .05 * smooth(-.1, .06, hitAge) * (1 - smooth(.15, .7, hitAge)), camX = (Math.sin(s * 41) + Math.sin(s * 67) * .6) * shake + whip * W * 1.15, camY = Math.cos(s * 37) * shake;
    const cx = hx * (1 - zoom) + camX, cy = hy * (1 - zoom) + camY, flat = () => F.setTransform(D, 0, 0, D, 0, 0), world = g => g.setTransform(D * zoom, 0, 0, D * zoom, D * cx, D * cy);
    B.setTransform(1, 0, 0, 1, 0, 0); F.setTransform(1, 0, 0, 1, 0, 0); B.clearRect(0, 0, cb.width, cb.height); F.clearRect(0, 0, cf.width, cf.height); world(B);
    fleet.style.transform = `translate(${cx}px,${cy}px) scale(${zoom})`;

    // Nahaufnahme
    const cu = s < 1.5; close.style.display = cu ? '' : 'none'; fleet.style.visibility = s > 1 ? '' : 'hidden'; flat();
    if (cu) {
      const go = smooth(.98, 1.3, s); close.style.transform = `translateX(${-go * 125}%) skewX(${go * 14}deg)`;
      shots.forEach((e, i) => { const q = out(.04 + i * .1, .42 + i * .1, s); e.style.transform = n > 1 ? `translateY(${(1 - q) * (i % 2 ? 100 : -100)}%)` : `translateX(${(1 - q) * -70}%)`; e.classList.toggle('focus', s > .5); e.firstChild.style.transform = `translate(${Math.sin(s * 31 + i) * H * .002}px,${Math.sin(s * 9 + i) * H * .006}px) scale(${1 + s * .09 + .05 * back(.48, .7, s)}) rotate(${-3 + s * 2}deg)`; });
      F.globalCompositeOperation = 'lighter';
      for (let i = 0; i < n; i++) { const g = smooth(.62, .72, s) * (1 - smooth(.72, .95, s)), x = W / n * (i + .5) + H * (n > 1 ? .055 : .085), y = H * .585; put(F, white, x, y, H * .3 * g, H * .012, g); put(F, white, x, y, H * .012, H * .22 * g, g); put(F, white, x, y, H * .07 * g, undefined, g); } // Funkeln im Auge
      F.globalCompositeOperation = 'source-over';
    }
    const rush = cu ? .8 + 2 * smooth(.95, 1.15, s) * (1 - smooth(1.25, 1.5, s)) : .5 * (1 - smooth(HIT, HIT + .4, s)); // Fahrtwind und Reißschwenk
    if (rush > .02) {
      F.fillStyle = '#fff';
      for (const g of gusts) { g.x -= dt * g.v * (rush > 1 ? 1.6 : 1); if (g.x + g.l < 0) { g.x = 1 + Math.random() * .3; g.y = Math.random(); } const mid = rush < 1 && Math.abs(g.y - .5) < .28 ? .25 : 1; F.globalAlpha = clamp(g.a * rush * mid * .7); F.fillRect(g.x * W, g.y * H, g.l * W * (rush > 1 ? 1.8 : 1), H * (rush > 1 ? .012 : .003) * (.4 + g.a * 2)); }
    }
    if (s < 1) return;
    world(F);

    // Strahlenkranz im Heldenbild
    const glory = smooth(LAND - .5, LAND + .2, s);
    if (glory) { B.globalCompositeOperation = 'lighter'; B.save(); B.translate(W / 2, heroY); B.rotate(s * .16); put(B, burst, 0, 0, H * 2.1, undefined, glory * .85); B.restore(); put(B, warm, W / 2, heroY, H * 1.15, H * .95, glory * .28); B.globalCompositeOperation = 'source-over'; }

    // Kondensstreifen: Jeder Punkt bleibt in der Luft stehen, die Kamera fliegt weiter. So folgt das Band der echten Bahn.
    const air = lerp(lerp(.62, .1, smooth(HIT, HIT + .3, s)), exact ? .2 : .42, smooth(LAND - .5, LAND + .4, s)), life = exact && s > HIT ? 2 : 1.15, fat = exact && s > HIT ? 1.5 : 1;
    crew.forEach((_, i) => {
      const [x, y, k, rot] = pose(i, s), T = trails[i], a = rot * Math.PI / 180, w = P * k;
      planes[i].style.transform = `translate(${x - P * .65}px,${y - P * .40625}px) rotate(${rot}deg) scale(${k / 1.3})`;
      for (const p of T) { p.x -= air * W * dt; p.t += dt; }
      while (T.length && T[0].t > life) T.shift();
      const px = x + (-Math.cos(a) * .44 - Math.sin(a) * .06) * w, py = y + (-Math.sin(a) * .44 + Math.cos(a) * .06) * w, l = T.at(-1);
      // Gleiche Abstände statt gleicher Zeit: sonst klumpt der Rauch, wo das Flugzeug langsam ist.
      const gap = P * .018, far = l ? Math.hypot(px - l.x, py - l.y) : gap, m = Math.min(60, Math.floor(far / gap));
      for (let j = 1; j <= m; j++) T.push(l ? { x: lerp(l.x, px, j * gap / far), y: lerp(l.y, py, j * gap / far), t: l.t * (1 - j / m), w } : { x: px, y: py, t: 0, w });
      for (const p of T) { const q = p.t / life; put(B, smoke, p.x, p.y - q * H * .004, p.w * (.07 + q * .17) * fat, undefined, (1 - q) * .28); }
      for (const p of T) { const q = p.t / life; put(B, tint[i], p.x, p.y, p.w * (.055 + q * .07) * fat, undefined, (1 - q) ** 1.4 * .42); }
    });

    // Ring: kommt aus der Ferne, bleibt lesbar stehen, zieht nach dem Durchflug an der Kamera vorbei
    const come = out(1.15, 1.95, s), leave = clamp((s - HIT - .28) / .75) ** 2, k = lerp(.16, 1, come) * (1 + .03 * smooth(1.95, HIT, s)) * (1 + leave * .5), qx = lerp(W * .93, hx, come) - leave * W * 1.45, qy = lerp(H * .42, hy, come);
    if (leave < 1) {
      drawRing(B, 0, qx, qy, k, s); drawRing(F, 1, qx, qy, k, s);
      // Das Schild hängt am Ring, rutscht aber nie unter den oberen Balken.
      const b = boards[Math.floor(s * 5) % 2], half = (b.h / 2 - b.m) * k; put(F, b.c, qx, Math.max(qy - ry * k - half, H * .115 + half), b.w * k, b.h * k, smooth(1.15, 1.4, s));
    }
    flat(); flock.forEach(([t, y, bw, v, a], i) => { const q = (s - t) * v, w = W * bw; if (q > 0 && q < 1 + bw) put(F, sprites[i % 3], W * (1 - q) + w / 2, H * y + w * .24, w, w * .48, a * .92 * (1 - smooth(HIT, HIT + .35, s))); });
    world(F);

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
    planes.forEach((p, i) => (p.style.transform = `translate(${hx + line(i) * W - P * .65}px,${hy - P * .40625}px) scale(${1 / 1.3})`));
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
