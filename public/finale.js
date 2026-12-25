import { t as tr } from './i18n.js';
// Siegerehrung als Film: Ehrenformation, Platz 3 und 2 im Scheinwerferlicht, Dunkelheit, Trommelwirbel,
// dann bricht der Sieger durch, bekommt die Krone und die anderen fliegen Spalier. Eine Uhr treibt alles an.
import { planeSvg, PLANES } from './art.js';
import { GOLD, TAU, clamp, smooth, out, back, canvas, glowDot, sunburst, getClouds, track } from './cine.js';
import { finaleTimes } from './common.js';

const lerp = (a, b, t) => a + (b - a) * t;
const METAL = { 1: ['#fff3b0', '#ffc928', '#c9780c'], 2: ['#ffffff', '#c6d2ea', '#7585ab'], 3: ['#ffe0c2', '#e08a4a', '#8a4318'] };
const FIRE = ['#ffd23f', '#ff6b35', '#46bdf5', '#37cf8e', '#ff7fb5', '#fff3c4'];
/** Lichtkegel eines Suchscheinwerfers, Spitze unten in der Mitte. */
const beam = () => canvas(256, 1024, g => { const f = g.createLinearGradient(0, 1024, 0, 0); f.addColorStop(0, '#fff8dcd0'); f.addColorStop(.5, '#dfe6ff50'); f.addColorStop(1, '#dfe6ff00'); g.fillStyle = f; for (let i = 0; i < 9; i++) { const q = (i + 1) / 9; g.globalAlpha = .2; g.beginPath(); g.moveTo(128 - 5 * q, 1024); g.lineTo(128 + 5 * q, 1024); g.lineTo(128 + 120 * q, 0); g.lineTo(128 - 120 * q, 0); g.fill(); } });
/** Riesige Platzziffer in Metall. */
const digit = (n, h, D) => canvas(h * D, h * D, g => {
  g.scale(D, D); g.textAlign = 'center'; g.font = `700 ${h}px B612, 'Trebuchet MS', sans-serif`; const f = g.createLinearGradient(0, h * .15, 0, h * .9); METAL[n].forEach((c, i) => f.addColorStop(i / 2, c));
  g.lineJoin = 'round'; g.lineWidth = h * .05; g.strokeStyle = '#0a1230'; g.strokeText(n, h / 2, h * .86); g.fillStyle = f; g.fillText(n, h / 2, h * .86);
});
const crownSvg = `<svg viewBox="-60 -60 120 82" aria-hidden="true"><defs><linearGradient id="fk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6c0"/><stop offset=".4" stop-color="#ffcf3a"/><stop offset="1" stop-color="#b9650d"/></linearGradient></defs>
  <path d="M-40 14L-52 -30L-27 -8L0 -46L27 -8L52 -30L40 14Q0 24 -40 14Z" fill="url(#fk)" stroke="#6d3208" stroke-width="3" stroke-linejoin="round"/><path d="M-39 8Q0 18 39 8" fill="none" stroke="#fff3b0" stroke-width="4"/>
  <g fill="#ffe98a" stroke="#6d3208" stroke-width="2.5"><circle cx="-52" cy="-33" r="6"/><circle cy="-49" r="7"/><circle cx="52" cy="-33" r="6"/></g><circle cy="-6" r="7" fill="#e8304a" stroke="#6d3208" stroke-width="2"/><circle cx="-24" cy="0" r="5" fill="#2f9df0" stroke="#6d3208" stroke-width="2"/><circle cx="24" cy="0" r="5" fill="#2bb673" stroke="#6d3208" stroke-width="2"/></svg>`;

/** top: Plätze 1 bis 3, bester zuerst: { av, name, points, place }. everyone: alle Figuren für die Formation. */
export function playFinale({ root, top, everyone, title, sound, sky }) {
  const { acts, dark, boom, end } = finaleTimes(top.map(p => p.place));
  const champs = top.filter(p => p.place === 1), others = top.filter(p => p.place > 1), order = others.toReversed(), nc = champs.length;
  const el = (cls, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };
  const cb = el('', '', 'canvas'), cf = el('', '', 'canvas'), fleet = el('cs-fleet'), head = el('fi-head', '<h2></h2><p></p>'), scrim = el('cs-scrim'), bars = [el('cs-bar t'), el('cs-bar b')];
  const squad = everyone.slice(0, 9).map(a => el('cs-plane', planeSvg(a))), ship = new Map(top.map(p => [p, el('cs-plane', planeSvg(p.av))])), crowns = champs.map(() => el('fi-crown', crownSvg));
  fleet.append(...squad, ...order.map(p => ship.get(p)), ...champs.map(p => ship.get(p)), ...crowns);
  root.replaceChildren(cb, fleet, cf, scrim, head, ...bars); root.hidden = false; root.style.opacity = 1;
  const B = cb.getContext('2d'), F = cf.getContext('2d'), white = glowDot('#ffffff'), warm = glowDot('#ffc46a'), smoke = glowDot('#e8edff'), cone = beam(), clouds = getClouds();
  const squadTint = everyone.slice(0, 9).map(a => glowDot(PLANES[a.color][0])), spark = FIRE.map(glowDot), rays = Object.fromEntries([1, 2, 3].map(n => [n, sunburst(METAL[n][1])])), aura = Object.fromEntries([1, 2, 3].map(n => [n, glowDot(METAL[n][1])]));
  const [h2, sub] = head.children;
  let W, H, D, P, digits, s = 0, start = 0, last = 0, raf = 0, done = false, text = -1, resolve;
  const finished = new Promise(r => (resolve = r)), rand = (a, b) => a + Math.random() * (b - a);

  // Texte im Bild: [von, bis, Überschrift, Unterzeile, Art]
  const lines = [[.15, acts[0]?.t ?? dark, tr`Die Siegerehrung`, everyone.length === 1 ? tr`${everyone.length} Flugzeug, ein Pokal` : tr`${everyone.length} Flugzeuge, ein Pokal`, 'open'],
    ...acts.map((a, i) => [a.t + .35, a.t + a.d - .15, order[i].name, tr`${order[i].place}. Platz mit ${order[i].points} m`, 'm' + order[i].place]),
    [dark + .3, boom - .1, tr`Und der Pokal geht an …`, '', 'hush'], [boom + .15, 1e9, title, `${champs[0].points} m`, 'gold']];
  function setText(i) {
    text = i; if (i < 0) return; const [, , a, b, cls] = lines[i]; h2.textContent = a; sub.textContent = b; sub.hidden = !b; head.className = 'fi-head ' + cls;
    const big = { open: .17, hush: .075, gold: .135 }[cls] ?? .115; let z = Math.min(H * big, W * .1) / .94;
    do { z *= .94; h2.style.fontSize = z + 'px'; sub.style.fontSize = Math.max(H * .034, Math.min(z * .42, H * .05)) + 'px'; } while (z > H * .03 && (h2.scrollWidth > head.clientWidth || h2.offsetHeight > z * 2.5 || head.offsetHeight > H * .3));
  }
  function fit() {
    W = innerWidth; H = innerHeight; D = Math.min(devicePixelRatio || 1, Math.sqrt(2.3e6 / (W * H)), 2); P = Math.min(W * .46, H * .74);
    for (const c of [cb, cf]) { c.width = Math.round(W * D); c.height = Math.round(H * D); }
    for (const e of squad) e.style.width = P * .3 + 'px'; for (const e of ship.values()) e.style.width = P + 'px'; for (const e of crowns) e.style.width = P * .25 + 'px';
    digits = Object.fromEntries([2, 3].map(n => [n, digit(n, H * .86, D)])); if (text >= 0) setText(text);
  }
  const put = (g, img, x, y, w, h = w, a = 1) => { if (a <= .004) return; g.globalAlpha = Math.min(1, a); g.drawImage(img, x - w / 2, y - h / 2, w, h); };
  const place = (e, x, y, k, rot, w) => { e.style.transform = `translate(${x - w / 2}px,${y - w * .3125}px) rotate(${rot}deg) scale(${k})`; };

  // ---------- Feuerwerk und Konfetti ----------
  let shots = 0;
  const rockets = [], embers = [], bits = [], puffs = [];
  const launch = (x, y, at) => rockets.push({ x, y, at, up: false });
  if (nc) { [[.2, .3], [.8, .26], [.5, .16], [.1, .2], [.9, .34], [.32, .14], [.7, .18], [.18, .36], [.84, .15], [.42, .24], [.6, .3], [.12, .16]].forEach(([x, y], i) => launch(x, y, boom + .25 + i * .42)); }
  function explode(x, y) {
    const c = shots++ % 5, n = 64, ring = Math.random() < .4;
    for (let i = 0; i < n; i++) { const a = i / n * TAU + rand(-.05, .05), v = H * (ring ? .62 : rand(.15, .8)); embers.push({ x, y, px: x, py: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, l: rand(.9, 1.5), c: i % 6 ? c : 5 }); }
    embers.push({ x, y, px: x, py: y, vx: 0, vy: 0, t: 0, l: .35, c, flash: true });
  }
  const confetti = (n, x, y, vx, vy, spread) => { for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(.1, 1) * spread; bits.push({ x, y, vx: vx + Math.cos(a) * v, vy: vy + Math.sin(a) * v, r: rand(0, 6), vr: rand(-9, 9), s: rand(.006, .013) * H, c: i % 2 ? GOLD : FIRE[i % 6], f: rand(5, 12) }); } };

  // Tonspur: läuft der Reihe nach ab
  const cues = [[.05, () => sound?.overture()], ...acts.flatMap((a, i) => [[a.t, () => sound?.flyby(a.d * 1000)], [a.t + .55, () => sound?.medal(order[i].place)]]), [dark + .1, () => sound?.drumroll((boom - dark - .1) * 1000)],
    [boom, () => { sound?.reveal(); sound?.finale(); sky.set(1, 8); confetti(170, W / 2, H * .45, 0, -H * .3, H * 1.3); confetti(80, 0, H, H * .7, -H * 1.3, H * .5); confetti(80, W, H, -H * .7, -H * 1.3, H * .5); }],
    [boom + 1.55, () => { sound?.join(); confetti(50, W / 2, H * .2, 0, 0, H * .5); }], [boom + 3.1, () => { confetti(90, 0, H, H * .75, -H * 1.35, H * .5); confetti(90, W, H, -H * .75, -H * 1.35, H * .5); }]];

  function draw(dt) {
    if (s > boom - .02 && s < boom + .16) dt *= .35; s += dt;
    while (cues.length && s >= cues[0][0]) cues.shift()[1]();
    const act = acts.findIndex(a => s >= a.t && s < a.t + a.d), hush = smooth(dark, dark + .5, s) * (1 - smooth(boom - .03, boom + .05, s)), glory = smooth(boom, boom + .35, s), age = s - boom;
    const shake = (age > 0 ? .03 * Math.exp(-age * 4) : 0) + hush * .004 * smooth(dark, boom, s) + (s < 1 ? .02 * Math.exp(-Math.abs(s - .45) * 9) * (s > .42) : 0), ox = Math.sin(s * 43) * shake * H, oy = Math.cos(s * 37) * shake * H;
    for (const g of [B, F]) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cb.width, cb.height); g.setTransform(D, 0, 0, D, D * ox, D * oy); }
    fleet.style.transform = `translate(${ox}px,${oy}px)`;

    // Grundstimmung: dunkler als im Spiel, damit das Licht wirkt
    B.globalAlpha = lerp(lerp(.5, .9, hush), lerp(.25, .62, smooth(.6, 2, age)), glory); B.fillStyle = '#070b26'; B.fillRect(-W, -H, W * 3, H * 3); B.globalAlpha = 1;

    // Suchscheinwerfer: schwenken frei, im Trommelwirbel treffen sie sich in der Mitte
    B.globalCompositeOperation = 'lighter';
    [.08, .32, .68, .92].forEach((x, i) => {
      const aim = Math.atan2(W * (x - .5), H * .6), free = Math.sin(s * (.9 + i * .17) + i * 1.9) * .55, a = lerp(free, -aim, Math.max(smooth(dark + .2, boom - .5, s) * (1 - glory), 0)), on = smooth(.1 + i * .12, .3 + i * .12, s) * lerp(.75, 1, hush) * (1 - glory * .45);
      B.save(); B.translate(x * W, H * 1.02); B.rotate(a); B.globalAlpha = on; B.drawImage(cone, -H * .2, -H * 1.35, H * .4, H * 1.35); B.restore();
    });
    B.globalCompositeOperation = 'source-over';

    // Ehrenformation im Keil, jeder zieht Rauch in seiner Farbe
    const fly = s - .35, open = acts[0]?.t ?? dark; squad.forEach((e, i) => {
      const row = Math.ceil(i / 2), side = i % 2 ? -1 : 1, t = fly / 2.1, x = lerp(-.12, 1.35, t) * W - row * P * .2, y = H * lerp(.86, .2, smooth(0, 1, t)) + row * side * P * .125 + H * .04, on = fly > 0 && x < W * 1.2 && s < open + .4; e.style.visibility = on ? '' : 'hidden'; if (!on) return;
      place(e, x, y, 1, -14, P * .3); puffs.push({ x: x - P * .13, y: y + P * .04, t: 0, l: 1.5, w: P * .055, c: i });
    });
    for (let i = puffs.length; i--;) { const p = puffs[i]; p.t += dt; const q = p.t / p.l; if (q >= 1) { puffs.splice(i, 1); continue; } put(B, squadTint[p.c], p.x, p.y, p.w * (1 + q * 2.4), undefined, (1 - q) * .5); }

    // Platz 3 und 2: groß ins Licht, kurz stehen, weiter
    order.forEach((p, i) => {
      const e = ship.get(p), a = acts[i], q = s - a.t, dir = i % 2 ? -1 : 1, on = q > 0 && q < a.d, line = age > 1.7; e.style.visibility = on || line ? '' : 'hidden';
      if (on) {
        const [x, y, k, rot] = track([[0, -.45, .7, 1.25, -14], [.55, .47, .43, 1, -5], [a.d - .5, .55, .41, 1.03, -2], [a.d, 1.5, .1, 1.1, -22]], q), show = smooth(.3, .6, q) * (1 - smooth(a.d - .4, a.d - .05, q)), z = back(.35, .75, q), X = dir > 0 ? x : 1 - x;
        B.globalCompositeOperation = 'lighter'; B.save(); B.translate(W / 2, H * .42); B.rotate(s * .2 * dir); put(B, rays[p.place], 0, 0, H * 2.2, undefined, show); B.restore(); put(B, aura[p.place], W / 2, H * .42, H * 1.3, undefined, show * .45); B.globalCompositeOperation = 'source-over';
        put(B, digits[p.place], W * (dir > 0 ? .85 : .15), H * .4, H * .7 * Math.max(z, .01), undefined, show);
        for (let j = 1; j < 16; j++) put(B, smoke, X * W - dir * P * (.42 + j * .11), y * H + P * .03 + j * j * .5, P * (.07 + j * .014), undefined, (1 - j / 16) * .4 * (q < .8 || q > a.d - .5 ? 1 : .55));
        e.style.transform = `translate(${X * W - P / 2}px,${y * H + Math.sin(s * 3) * H * .006 - P * .3125}px) scaleX(${dir}) rotate(${rot}deg) scale(${k * .98})`;
        for (let j = 0; j < 10; j++) { const g = (s * .8 + j * .37) % 1; put(F, white, W * (.2 + (j * .173 % .6)), H * (.15 + (j * .29 % .5)), H * .05 * Math.sin(g * Math.PI), undefined, show * Math.sin(g * Math.PI) * .9); }
      } else if (line) { // Spalier links und rechts vom Sieger
        const side = order.length === 1 ? 1 : p.place === 2 || i % 2 ? -1 : 1, v = out(1.7, 2.7, age), small = nc > 1 ? .3 : .42; place(e, W * (.5 + side * lerp(.75, W > H * 1.3 ? .355 : .33, v)), H * .56 + Math.sin(s * 2.4 + i) * H * .01, small, -3 + Math.sin(s * 2 + i) * 2, P);
      }
    });

    // Dunkelheit: ferne Lichter kommen näher, dahinter ahnt man ein Flugzeug
    if (hush) { B.globalCompositeOperation = 'lighter'; const n = smooth(dark + .4, boom, s), f = 1 + Math.sin(s * 30) * .06; put(B, warm, W / 2, H * .42, H * (.1 + n * n * .9) * f, undefined, hush * (.3 + n * .6)); put(B, white, W / 2, H * .42, H * (.03 + n * .16) * f, undefined, hush); put(B, white, W / 2, H * .42, W * (.1 + n * .9), H * .012, hush * n); B.globalCompositeOperation = 'source-over'; }

    // Der Sieger
    if (glory) {
      B.globalCompositeOperation = 'lighter'; for (const [v, a] of [[.13, 1], [-.09, .7]]) { B.save(); B.translate(W / 2, H * .4); B.rotate(s * v); put(B, rays[1], 0, 0, H * 2.7, undefined, glory * a * lerp(1, .5, smooth(.8, 2, age))); B.restore(); } put(B, warm, W / 2, H * .4, H * 1.7, H * 1.3, glory * lerp(.5, .28, smooth(.8, 2, age))); B.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 6; i++) put(B, clouds[i % 3], W * (.05 + i * .18) + Math.sin(s * .3 + i) * W * .02, H * 1.0, W * .5, W * .24, glory * .85);
    }
    champs.forEach((p, i) => {
      const e = ship.get(p), k = [.92, .66, .54, .42, .36][nc - 1] * lerp(.04, 1, Math.max(0, back(0, .75, age))) * (1 + .03 * smooth(1, 5, age)), gap = [0, .4, .3, .235, .19][nc - 1], x = W * (.5 + (i - (nc - 1) / 2) * gap), y = H * .475 + Math.sin(s * 2.7 + i) * H * .008, rot = -5 + Math.sin(s * 1.9 + i) * 2; e.style.visibility = age > 0 ? '' : 'hidden'; if (age <= 1.1) crowns[i].style.visibility = 'hidden'; if (age <= 0) return;
      e.style.transform = `translate(${x - P / 2}px,${y - P * .3125}px) rotate(${rot + (1 - smooth(0, .7, age)) * -25}deg) scale(${k})`;
      // Krone: fällt, prallt einmal ab, sitzt
      const c = crowns[i], q = age - 1.1, on = q > 0; c.style.visibility = on ? '' : 'hidden';
      if (on) { const u = P * k / 240, hat = p.av.hat ? 0 : 23, a = rot * Math.PI / 180, dx = 2 * u, dy = (hat - 75) * u, hx = x + Math.cos(a) * dx - Math.sin(a) * dy, hy = y + Math.sin(a) * dx + Math.cos(a) * dy, fall = q < .42 ? (1 - (q / .42) ** 2) * -H * .7 : -Math.abs(Math.sin((q - .42) * 9)) * H * .06 * Math.exp(-(q - .42) * 5); c.style.transform = `translate(${hx - P * .125}px,${hy + fall - P * .14}px) rotate(${rot + 6 + (q < .42 ? (1 - q / .42) * 220 : 0)}deg) scale(${k * .98})`; if (q > .4 && q < .8) { F.globalCompositeOperation = 'lighter'; put(F, white, hx, hy, H * .5, undefined, Math.exp(-(q - .4) * 9)); put(F, white, hx, hy, H * 1.1, H * .02, Math.exp(-(q - .4) * 8)); F.globalCompositeOperation = 'source-over'; } }
    });

    // Lichtschlag und Druckwellen beim Durchbruch
    if (age > 0 && age < 1.4) {
      F.globalCompositeOperation = 'lighter'; const f = Math.exp(-age * 5); put(F, warm, W / 2, H * .42, H * (1.4 + age * 3), undefined, f * .85); put(F, white, W / 2, H * .42, W * 1.6, H * .05, f); put(F, white, W / 2, H * .42, H * 1.1, undefined, f * f * .8);
      for (const d of [0, .12, .26]) { const q = clamp((age - d) / .9); if (q > 0 && q < 1) { F.globalAlpha = (1 - q) ** 1.5; F.strokeStyle = d ? GOLD : '#fff'; F.lineWidth = H * .02 * (1 - q * .7); F.beginPath(); F.ellipse(W / 2, H * .42, out(0, 1, q) * W * .6, out(0, 1, q) * H * .6, 0, 0, TAU); F.stroke(); } }
      F.globalCompositeOperation = 'source-over';
    }
    // Raketen und Funken
    B.globalCompositeOperation = 'lighter'; B.lineCap = 'round';
    for (const r of rockets) { const q = (s - r.at) / .6; if (q < 0 || r.over) continue; if (!r.up) { r.up = true; sound?.rocket(); } if (q >= 1) { r.over = true; explode(r.x * W, r.y * H); sound?.burst(); continue; } const y = lerp(H, r.y * H, out(0, 1, q)); for (let j = 0; j < 7; j++) put(B, warm, r.x * W + Math.sin(q * 20 + j) * 2, y + j * H * .014, H * .022 * (1 - j / 9), undefined, 1 - j / 7); }
    for (let i = embers.length; i--;) {
      const p = embers[i]; p.t += dt; const q = p.t / p.l; if (q >= 1) { embers.splice(i, 1); continue; }
      if (p.flash) { put(B, spark[p.c], p.x, p.y, H * .7, undefined, (1 - q) * .8); continue; }
      p.vx *= 1 - 1.9 * dt; p.vy = p.vy * (1 - 1.9 * dt) + H * .2 * dt; p.x += p.vx * dt; p.y += p.vy * dt; const al = (1 - q) * (q > .6 ? .5 + .5 * Math.sin(p.t * 50 + i) : 1);
      B.globalAlpha = al; B.strokeStyle = FIRE[p.c]; B.lineWidth = H * .005; B.beginPath(); B.moveTo(p.x, p.y); B.lineTo(p.x - p.vx * .09, p.y - p.vy * .09); B.stroke(); put(B, spark[p.c], p.x, p.y, H * .032, undefined, al);
    }
    B.globalCompositeOperation = 'source-over'; F.globalAlpha = 1;
    for (const p of bits) {
      p.vx *= 1 - 1.5 * dt; p.vy += (H * .8 - p.vy * 1.7) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; if (p.y > H * 1.05) continue;
      const c = Math.cos(p.r), d = Math.sin(p.r), f = Math.cos(s * p.f + p.r); F.setTransform(D * c, D * d, -D * d * f, D * c * f, D * p.x, D * p.y); F.fillStyle = p.c; F.fillRect(-p.s, -p.s * .6, p.s * 2, p.s * 1.2);
    }

    // Schrift
    const i = lines.findIndex(l => s >= l[0] && s < l[1]); if (i !== text) setText(i);
    if (i >= 0) { const [a, b, , , cls] = lines[i], q = s - a, slam = cls === 'open' || cls === 'gold', z = slam ? lerp(2.4, 1, out(0, .3, q)) : lerp(.85, 1, back(0, .4, q)); head.style.opacity = smooth(0, .16, q) * (1 - smooth(b - .2, b, s)); head.style.transform = `translateY(${cls === 'open' ? H * -.28 : 0}px) scale(${z})`; } else head.style.opacity = 0;
    scrim.style.opacity = act >= 0 || glory ? .95 : 0;
  }
  function frame(t) {
    start ||= last = t; const r = (t - start) / 1000, dt = Math.min(.05, (t - last) / 1000); last = t;
    if (r >= end) return finish();
    draw(dt); const bar = out(0, .4, r); bars.forEach((b, i) => (b.style.transform = `translateY(${(1 - bar) * (i ? 100 : -100)}%)`)); root.style.opacity = 1 - smooth(end - .35, end, r);
    raf = requestAnimationFrame(frame);
  }
  function finish() {
    if (done) return; done = true;
    cancelAnimationFrame(raf); clearTimeout(guard); removeEventListener('resize', fit);
    root.hidden = true; root.replaceChildren(); root.style.opacity = ''; sky.set(1, 1); resolve(s < boom);
  }
  const guard = setTimeout(finish, end * 1000 + 1500); // Hintergrund-Tab: Bilder stehen still, das Spiel geht weiter
  addEventListener('resize', fit); fit(); draw(0); raf = requestAnimationFrame(frame);
  return { finished, skip: finish };
}
