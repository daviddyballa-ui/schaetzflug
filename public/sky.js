// Himmel auf Canvas. altitude 0 = Dorf am Abend, 1 = über den Wolken unter den Sternen.
// Alles Aufwendige (Berge, Wald, Dorf, Wolken, Milchstraße) wird einmal vorgemalt, pro Bild werden nur fertige Bilder verschoben.
// Auf dem Himmel steht weiße Schrift: Die oberen zwei Drittel bleiben deshalb dunkel und ruhig.
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = (c, a = 1) => `rgba(${c.map(Math.round)},${a})`;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;
const STOPS = [ // [oben, mitte, über dem Horizont, Horizont]
  [[13, 24, 62], [54, 64, 126], [142, 98, 148], [244, 158, 122]],
  [[10, 24, 64], [30, 66, 122], [74, 92, 168], [128, 130, 204]],
  [[5, 8, 30], [16, 28, 76], [38, 60, 122], [66, 94, 160]],
];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Zufall mit festem Startwert: Nach einer Größenänderung steht dasselbe Dorf wieder da. */
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
function layer(w, h, scale, draw) {
  const c = document.createElement('canvas'); c.width = Math.ceil(w * scale); c.height = Math.ceil(h * scale);
  const g = c.getContext('2d'); g.scale(c.width / w, c.height / h); draw(g, w, h);
  return { c, w, h };
}
const grad = (g, stops, ...p) => { const x = p.length === 6 ? g.createRadialGradient(...p) : g.createLinearGradient(...p); stops.forEach(([o, c]) => x.addColorStop(o, c)); return x; };
const poly = (g, pts, fill) => { g.fillStyle = fill; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
const glow = (g, x, y, r, c, a) => { g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = grad(g, [[0, rgb(c, a)], [.35, rgb(c, a * .4)], [1, rgb(c, 0)]], x, y, 0, x, y, r); g.fillRect(x - r, y - r, r * 2, r * 2); g.restore(); };

// ---------- Wolken ----------
// Wolken entstehen als Höhenrelief aus Kugeln und Rauschen und werden dann Punkt für Punkt vom Mond beleuchtet.
// Das passiert klein und nur einmal, das weiche Vergrößern gehört zum Look.
const hash = (x, y) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
/** Rauschen, das sich nach px Feldern wiederholt (damit Streifen nahtlos bleiben). */
function fbm(x, y, px, oct = 4) {
  let v = 0, amp = .5;
  for (let o = 0; o < oct; o++, x *= 2, y *= 2, px *= 2, amp *= .5) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), w = fy * fy * (3 - 2 * fy), x0 = ((xi % px) + px) % px, x1 = (x0 + 1) % px;
    v += amp * ((hash(x0, yi + o * 57) * (1 - u) + hash(x1, yi + o * 57) * u) * (1 - w) + (hash(x0, yi + 1 + o * 57) * (1 - u) + hash(x1, yi + 1 + o * 57) * u) * w);
  }
  return v;
}
/** Weichzeichner in zwei Richtungen, zweimal: aus Geröll wird Watte. */
function soften(f, W, H, r, wrap) {
  let a = f, b = new Float32Array(W * H);
  for (let pass = 0; pass < 4; pass++) {
    const hor = pass % 2 === 0, n = hor ? W : H, m = hor ? H : W, st = hor ? 1 : W, row = hor ? W : 1, ix = i => (hor && wrap ? (i + n) % n : clamp(i, 0, n - 1));
    for (let j = 0; j < m; j++) { let s = 0; for (let i = -r; i <= r; i++) s += a[j * row + ix(i) * st]; for (let i = 0; i < n; i++) { b[j * row + i * st] = s / (2 * r + 1); s += a[j * row + ix(i + r + 1) * st] - a[j * row + ix(i - r) * st]; } }
    [a, b] = [b, a === f ? new Float32Array(W * H) : a];
  }
  return a;
}
/** balls: [x, y, r, vorn]; pal: [Licht, Mitte, Schatten]; solid füllt nach unten auf. */
function cloudRelief(w, h, balls, pal, { wrap = false, solid = false, grain = .05, soft = .3, flat = 0 } = {}) {
  const W = Math.ceil(w), H = Math.ceil(h), f = new Float32Array(W * H), cell = Math.max(1, Math.round(W * grain)), k = cell / W, big = balls.reduce((m, b) => Math.max(m, b[2]), 0);
  const warp = new Float32Array(W * H); for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) warp[i] = fbm(x * k, y * k, cell) - .47;
  for (const [bx, by, r, lift = 0] of balls) for (const o of wrap ? [-W, 0, W] : [0]) {
    const cx = bx + o, x0 = Math.max(0, Math.floor(cx - r * 1.4)), x1 = Math.min(W, cx + r * 1.4), y0 = Math.max(0, Math.floor(by - r * 1.4)), y1 = Math.min(H, by + r * 1.4);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = y * W + x, n = warp[i], q = 1 - ((x - cx) ** 2 + (y - by) ** 2) / (r * r) + n * 1.15;
      if (q > 0) { const z = Math.sqrt(q) * r + lift + n * r * .16, d = f[i], m = r * .2, t = clamp(.5 + (z - d) / (2 * m)); f[i] = d * (1 - t) + z * t + m * t * (1 - t); }
    }
  }
  const sm = soften(f, W, H, Math.max(1, Math.round(big * (solid ? .055 : .1))), wrap), wide = soften(f, W, H, Math.max(2, Math.round(big * .4)), wrap);
  return layer(w, h, 1, g => {
    const img = g.createImageData(W, H), p = img.data, at = (x, y) => sm[clamp(y, 0, H - 1) * W + (wrap ? (x + W) % W : clamp(x, 0, W - 1))];
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
      const z = sm[i]; if (z <= .02) continue;
      const e = 1, dx = (at(x + e, y) - at(x - e, y)) / 2, dy = (at(x, y + e) - at(x, y - e)) / 2, l = Math.hypot(dx, dy, .8);
      // Mondlicht von oben rechts, Kuppen heller, Falten dunkler
      const v = clamp(((solid ? .2 : .36) + (solid ? .72 : .5) * (dy * .72 - dx * .5) / l + (z - wide[i]) / big * .75 + warp[i] * .16) * (1 - (solid ? .62 : .5) * smooth(.3, .95, y / H)));
      const [a1, b1, t] = v > .5 ? [pal[1], pal[0], (v - .5) * 2] : [pal[2], pal[1], v * 2], c = mix(a1, b1, t), j = i * 4;
      p[j] = c[0]; p[j + 1] = c[1]; p[j + 2] = c[2]; p[j + 3] = 255 * smooth(0, big * soft, z * (1 + warp[i] * .9)) * (flat ? 1 - smooth(flat, 1, y / H) : 1);
    }
    g.setTransform(1, 0, 0, 1, 0, 0); g.putImageData(img, 0, 0);
  });
}
export const cloudSprite = rnd => {
  const balls = [], w = 360, h = 170;
  for (let i = 0, n = 9; i < n; i++) { const u = (i + .5) / n, hump = Math.sin(u * Math.PI) ** .8; balls.push([w * (.13 + u * .74), h * .66 - rnd() * 8, 20 + hump * 22 + rnd() * 8]); }
  for (let i = 0, n = 5 + rnd() * 3; i < n; i++) { const u = rnd(); balls.push([w * (.28 + u * .46), h * (.5 - Math.sin(u * Math.PI) * .16), 22 + rnd() * 20, 6]); }
  return cloudRelief(w, h, balls, [[214, 224, 252], [122, 138, 196], [56, 70, 130]], { grain: .05, soft: .5, flat: .62 });
};
/** Nahtlos wiederholbarer Streifen Wolkenmeer. */
const cloudSea = (W, H, scale, rnd, size, pal) => {
  const w = Math.max(W * 1.4, 900), h = H * .5, q = Math.min(scale, .42), balls = [];
  for (let row = 0; row < 5; row++) for (let i = 0, n = Math.round(w / size * (.95 - row * .08)); i < n; i++) {
    const x = (i + rnd() * .9) / n * w, r = size * (.55 + rnd() ** 2 * 1.05) * (1 + row * .12);
    balls.push([x * q, (h * (.4 + row * .14) + Math.sin(x / w * TAU * 2 + row) * h * .04 + rnd() * size * .5) * q, r * q, row * size * .3 * q]);
  }
  return { ...cloudRelief(w * q, h * q, balls, pal, { wrap: true, solid: true, grain: size * .75 / w, soft: .42 }), w, h };
};

// ---------- Landschaft ----------
function mountains(W, H, scale, rnd, { n, height, tall, lit, shade, haze }) {
  return layer(Math.max(W * 1.4, 900), H * height, scale, (g, w, h) => {
    const peaks = Array.from({ length: n }, (_, i) => ({ x: (i + .5 + (rnd() - .5) * .55) / n * w, y: h * (1 - tall * (.55 + rnd() * .45)), s: .95 + rnd() * .5 })).sort((a, b) => a.y - b.y);
    for (const p of peaks) {
      const ph = h - p.y, side = m => Array.from({ length: 8 }, (_, i) => { const k = (i + 1) / 8; return [m * ph * p.s * (k + (i < 7 ? (rnd() - .5) * .09 : 0)), ph * (k + (i < 7 ? (rnd() - .5) * .07 : 0))]; });
      const L = side(-1), R = side(1), ridge = Array.from({ length: 8 }, (_, i) => { const k = (i + 1) / 8; return [ph * (-.05 * k + (i % 2 ? .1 : -.07) * k ** .6), ph * k]; });
      const spurs = Array.from({ length: 5 }, (_, i) => { const k = .16 + i * .15 + rnd() * .05, x = -ph * p.s * k * (.35 + rnd() * .4); return [x, ph * k, ph * (.1 + rnd() * .1)]; });
      const rocks = Array.from({ length: 7 }, () => { const k = .3 + rnd() * .6; return [ph * p.s * k * (.15 + rnd() * .65), ph * k, ph * (.03 + rnd() * .05)]; });
      const jag = Array.from({ length: 9 }, () => (rnd() - .5) * .1), cap = .3 + rnd() * .1;
      for (const o of [-w, 0, w]) {
        g.save(); g.translate(p.x + o, p.y);
        poly(g, [[0, 0], ...R, ...L.toReversed()], grad(g, [[0, rgb(mix(shade, lit, .3))], [.6, rgb(shade)], [1, rgb(haze)]], 0, 0, 0, ph));
        poly(g, [[0, 0], ...R, ...ridge.toReversed()], grad(g, [[0, rgb(lit)], [.45, rgb(mix(lit, shade, .5))], [1, rgb(haze)]], 0, 0, 0, ph));
        // Schneekappe mit gezackter Kante, Schattenseite blau, Mondseite hell
        const cut = [...L.toReversed(), [0, 0], ...R].filter(q => q[1] < ph * cap), zig = Array.from({ length: 9 }, (_, i) => { const k = i / 8, a = cut[0][0], z = cut.at(-1)[0]; return [z + (a - z) * k, ph * (cap + (i % 2 ? .13 : -.07) + jag[i])]; });
        poly(g, [...cut, ...zig], rgb(mix(shade, lit, .55))); g.save(); g.beginPath(); [[0, 0], ...R, ...ridge.toReversed()].forEach(([x, y]) => g.lineTo(x, y)); g.clip(); poly(g, [...cut, ...zig], rgb(mix(lit, [255, 255, 255], .5))); g.restore();
        for (const [x, y, s] of spurs) poly(g, [[x, y], [x + s * .75, y + s * 1.7], [x + s * .1, y + s * 1.2], [x - s * .15, y + s * 2.1]], rgb(lit, .3));
        for (const [x, y, s] of rocks) poly(g, [[x, y], [x + s * .8, y + s * 1.6], [x + s * .25, y + s * 1.2], [x - s * .3, y + s * 1.9]], rgb(shade, .55));
        g.restore();
      }
    }
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = grad(g, [[0, rgb(haze, 0)], [1, rgb(haze, .95)]], 0, h * .45, 0, h); g.fillRect(0, 0, w, h);
  });
}
const pine = (h, snow, haze) => layer(h * .72, h * 1.04, 2, (g, w) => {
  const cx = w / 2; g.fillStyle = '#2a2036'; g.fillRect(cx - h * .03, h * .86, h * .06, h * .14);
  for (let i = 4; i >= 0; i--) {
    const top = h * (.02 + i * .155), bot = top + h * .29, r = w * (.15 + i * .082);
    const tier = (l, rr, d) => { g.beginPath(); g.moveTo(cx, top); g.quadraticCurveTo(cx + rr * .35, bot - h * .1, cx + rr, bot - d); g.quadraticCurveTo(cx + rr * .5, bot + h * .02, cx, bot + h * .012); g.quadraticCurveTo(cx - l * .5, bot + h * .02, cx - l, bot - d); g.quadraticCurveTo(cx - l * .35, bot - h * .1, cx, top); g.fill(); };
    g.fillStyle = grad(g, [[0, '#0f2a3c'], [.5, '#17424a'], [1, '#2b6a5e']], cx - r, 0, cx + r, 0); tier(r, r, 0);
    g.save(); g.beginPath(); g.rect(0, 0, w, bot - h * .085); g.clip(); g.fillStyle = grad(g, [[0, '#24565a'], [.5, '#3c8268'], [1, '#7fbf83']], cx - r, 0, cx + r, 0); g.globalAlpha = snow; tier(r * .92, r * .98, h * .02); g.restore();
  }
  if (haze) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = haze; g.fillRect(0, 0, w, h * 1.1); }
});
const wave = (w, base, amps, ph) => x => base + amps.reduce((s, a, i) => s + Math.sin(x / w * TAU * (i + 1) * 2 + ph * (i + 1)) * a, 0);
function hill(g, w, h, y, stops) {
  g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 6) g.lineTo(x, y(x)); g.lineTo(w, y(w)); g.lineTo(w, h); g.closePath(); g.fillStyle = grad(g, stops, 0, 0, 0, h); g.fill();
  g.beginPath(); for (let x = 0; x <= w; x += 6) g.lineTo(x, y(x) + 1); g.strokeStyle = 'rgba(186,226,160,.55)'; g.lineWidth = 2; g.stroke();
}
function forest(W, H, scale, rnd, U) {
  return layer(Math.max(W * 1.4, 900), H * .34, scale, (g, w, h) => {
    const far = [.9, 1.15, 1.4].map(s => pine(U * s, .55, 'rgba(92,98,160,.5)')), near = [1.3, 1.7, 2.1].map(s => pine(U * s, .8, 'rgba(60,72,136,.22)'));
    const y1 = wave(w, h * .42, [h * .1, h * .05], 1), y2 = wave(w, h * .62, [h * .08, h * .05], 3.4);
    const row = (set, y, n, d) => Array.from({ length: n }, (_, i) => ({ x: (i + rnd()) / n * w, d: rnd() * d, s: set[Math.floor(rnd() * 3)] })).sort((a, b) => a.d - b.d).forEach(t => { for (const o of [-w, 0, w]) g.drawImage(t.s.c, t.x + o - t.s.w / 2, y(t.x) + t.d - t.s.h * .96, t.s.w, t.s.h); });
    hill(g, w, h, y1, [[0, '#4f7f8a'], [1, '#335d74']]); row(far, y1, Math.round(w / U * 1.5), h * .1);
    hill(g, w, h, y2, [[0, '#4c8c78'], [1, '#2c5f66']]); row(near, y2, Math.round(w / U * .75), h * .16);
  });
}
const WALLS = [['#8a4b45', '#5b2f3d'], ['#4e5c96', '#333c70'], ['#96704a', '#634639'], ['#6b5288', '#453461'], ['#4d7a80', '#305060']], WARM = [255, 190, 92];
function village(W, H, scale, rnd, U) {
  const smoke = [], lay = layer(Math.max(W * 1.25, 900), H * .36, scale, (g, w, h) => {
    const y = wave(w, h * .5, [h * .05, h * .025], .6);
    const windowAt = (x, yy, ww, hh) => { g.fillStyle = '#3a2336'; g.fillRect(x - 1.5, yy - 1.5, ww + 3, hh + 3); g.fillStyle = grad(g, [[0, '#fff0b8'], [1, '#ffb648']], 0, yy, 0, yy + hh); g.fillRect(x, yy, ww, hh); g.fillStyle = '#8a4b2c'; g.fillRect(x + ww / 2 - .7, yy, 1.4, hh); g.fillRect(x, yy + hh / 2 - .7, ww, 1.4); g.fillStyle = '#d8c3b0'; g.fillRect(x - 2.5, yy + hh + 1, ww + 5, 2); glow(g, x + ww / 2, yy + hh / 2, ww * 2.6, WARM, .32); };
    const pool = (x, yy, r, a = .5) => { g.save(); g.translate(x, yy); g.scale(1, .3); glow(g, 0, 0, r, [255, 164, 84], a); g.restore(); };
    const house = (x, s, k) => { // Giebel nach vorn, Längsseite nach links, Ziegeldach
      const b = y(x) + s * .22, [wall, dark] = WALLS[k % WALLS.length], hh = s * .62, L = s * 1.15, top = b - hh, apex = top - s * .52, cx = x + s / 2;
      pool(cx, b + s * .1, s * 1.9);
      g.fillStyle = grad(g, [[0, dark], [1, '#2a2348']], 0, top, 0, b); g.fillRect(x - L, top, L, hh);
      windowAt(x - L * .8, top + hh * .3, s * .2, s * .24); windowAt(x - L * .4, top + hh * .3, s * .2, s * .24);
      poly(g, [[x, b], [x, top], [cx, apex], [x + s, top], [x + s, b]], grad(g, [[0, wall], [1, dark]], 0, apex, 0, b));
      const ch = x - L * .32; g.fillStyle = '#5b3440'; g.fillRect(ch, apex - s * .1, s * .17, s * .4); g.fillStyle = '#8c5057'; g.fillRect(ch - 2, apex - s * .15, s * .17 + 4, s * .07); smoke.push([ch + s * .085, apex - s * .16, s]);
      poly(g, [[x - L - s * .12, top + s * .08], [x - L + s * .3, apex - s * .05], [cx + s * .02, apex - s * .05], [x - s * .13, top + s * .1]], grad(g, [[0, '#d9694a'], [1, '#8f3a3c']], 0, apex, 0, top));
      g.lineWidth = s * .1; g.lineJoin = g.lineCap = 'round'; g.strokeStyle = '#7c2f35'; g.beginPath(); g.moveTo(x - s * .1, top + s * .11); g.lineTo(cx, apex); g.lineTo(x + s * 1.1, top + s * .11); g.stroke();
      g.lineWidth = s * .075; g.strokeStyle = '#e88a5c'; g.beginPath(); g.moveTo(x - s * .09, top + s * .07); g.lineTo(cx, apex - s * .03); g.lineTo(x + s * 1.09, top + s * .07); g.stroke();
      windowAt(x + s * .4, top - s * .2, s * .2, s * .2); windowAt(x + s * .62, top + hh * .28, s * .22, s * .24);
      g.fillStyle = '#3a2336'; g.beginPath(); g.roundRect(x + s * .16, b - s * .42, s * .26, s * .42, [s * .13, s * .13, 0, 0]); g.fill(); g.fillStyle = '#c7643c'; g.beginPath(); g.roundRect(x + s * .185, b - s * .395, s * .21, s * .4, [s * .1, s * .1, 0, 0]); g.fill(); g.fillStyle = '#ffd76a'; g.fillRect(x + s * .34, b - s * .2, 2, 2);
      g.fillStyle = 'rgba(16,48,52,.45)'; g.beginPath(); g.ellipse(x - L * .3, b + 1, L * .85, s * .075, 0, 0, TAU); g.ellipse(x + s * .8, b + 1, s * .35, s * .07, 0, 0, TAU); g.fill();
    };
    const church = (x, s) => {
      const b = y(x) + s * .16, t = s * .5; pool(x + s * .4, b + s * .05, s * 1.6, .45);
      g.fillStyle = grad(g, [[0, '#8f8bb4'], [1, '#4d4778']], 0, b - s, 0, b); g.fillRect(x + t * .8, b - s * .72, s * 1.25, s * .72);
      poly(g, [[x + t * .7, b - s * .68], [x + t * 1.1, b - s * 1.2], [x + s * 1.5, b - s * 1.2], [x + s * 1.78, b - s * .68]], grad(g, [[0, '#5f86a8'], [1, '#37557e']], 0, b - s * 1.2, 0, b - s * .68));
      for (let i = 0; i < 3; i++) { const wx = x + t * 1.25 + i * s * .32; g.fillStyle = grad(g, [[0, '#fff0b8'], [1, '#ff9f45']], 0, b - s * .55, 0, b - s * .15); g.beginPath(); g.roundRect(wx, b - s * .52, s * .14, s * .36, [s * .07, s * .07, 0, 0]); g.fill(); glow(g, wx + s * .07, b - s * .34, s * .34, WARM, .3); }
      g.fillStyle = grad(g, [[0, '#6a6496'], [.6, '#a9a4cc'], [1, '#c9cbe8']], x, 0, x + t, 0); g.fillRect(x, b - s * 1.65, t, s * 1.65);
      poly(g, [[x - t * .14, b - s * 1.6], [x + t / 2, b - s * 2.75], [x + t / 2, b - s * 1.6]], '#2f4a74'); poly(g, [[x + t * 1.14, b - s * 1.6], [x + t / 2, b - s * 2.75], [x + t / 2, b - s * 1.6]], '#6f9abb');
      g.strokeStyle = '#ffd76a'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + t / 2, b - s * 2.75); g.lineTo(x + t / 2, b - s * 2.98); g.moveTo(x + t / 2 - 4, b - s * 2.9); g.lineTo(x + t / 2 + 4, b - s * 2.9); g.stroke();
      g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(x + t / 2, b - s * 1.32, t * .27, 0, TAU); g.fill(); g.strokeStyle = '#5b3440'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + t / 2, b - s * 1.43); g.lineTo(x + t / 2, b - s * 1.32); g.lineTo(x + t / 2 + t * .15, b - s * 1.28); g.stroke(); glow(g, x + t / 2, b - s * 1.32, t * 1.3, WARM, .4);
      g.fillStyle = '#ffc262'; g.beginPath(); g.roundRect(x + t * .32, b - s * .95, t * .36, s * .26, [t * .18, t * .18, 0, 0]); g.fill();
    };
    const lantern = x => { const b = y(x) + U * .75; pool(x, b, U * 1.7, .6); g.strokeStyle = '#231b3d'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x, b); g.lineTo(x, b - U * .95); g.stroke(); g.fillStyle = '#ffe2a0'; g.beginPath(); g.roundRect(x - 3.5, b - U * 1.15, 7, 10, 2); g.fill(); g.fillStyle = '#3a2d55'; g.fillRect(x - 5, b - U * 1.15 - 3, 10, 3); glow(g, x, b - U * 1.02, U * 1.1, WARM, .55); };
    const trees = [1.5, 1.9, 2.3].map(s => pine(U * s, .95)), tree = (x, i, d = 0) => { const t = trees[i], b = y(x) + d; g.drawImage(t.c, x - t.w / 2, b - t.h * .94, t.w, t.h); };
    for (let i = 0, n = Math.round(w / U * .5); i < n; i++) tree(w * .02 + rnd() * w * .96, Math.floor(rnd() * 3), U * .1);
    hill(g, w, h, y, [[0, '#6fae6d'], [.45, '#438264'], [1, '#1f4a52']]);
    const n = Math.max(5, Math.round(w / (U * 4.2))), slot = w / n, at = i => slot * (i + .42), ch = Math.floor(n * .62), mill = Math.floor(n * .3);
    for (let i = 0; i < n; i++) i === ch ? church(at(i), U * 1.5) : i !== mill && house(at(i), U * (1.05 + rnd() * .35), i + Math.floor(rnd() * 2));
    { // Windmühle auf dem Dorfplatz
      const x = at(mill), b = y(x) + U * .3, h = U * 2, top = b - h; pool(x, b, U * 2.2, .5);
      poly(g, [[x - U * .56, b], [x - U * .36, top], [x + U * .36, top], [x + U * .56, b]], grad(g, [[0, '#6f6a94'], [.6, '#c9c2d8'], [1, '#e6dccf']], x - U * .5, 0, x + U * .5, 0));
      poly(g, [[x - U * .46, top + U * .04], [x, top - U * .5], [x + U * .46, top + U * .04]], grad(g, [[0, '#7c2f35'], [1, '#c9533f']], x - U * .4, 0, x + U * .4, 0));
      windowAt(x - U * .12, top + h * .3, U * .22, U * .26); g.fillStyle = '#4b2a2e'; g.beginPath(); g.roundRect(x - U * .16, b - U * .5, U * .32, U * .5, [U * .16, U * .16, 0, 0]); g.fill();
      for (let i = 0; i < 4; i++) { g.save(); g.translate(x, top - U * .02); g.rotate(.45 + i * Math.PI / 2); g.fillStyle = 'rgba(244,236,218,.92)'; g.fillRect(U * .02, -U * 1.35, U * .3, U * 1.08); g.strokeStyle = '#5b3a34'; g.lineWidth = U * .05; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -U * 1.38); for (let k = 0; k < 5; k++) { g.moveTo(0, -U * (.3 + k * .26)); g.lineTo(U * .32, -U * (.3 + k * .26)); } g.stroke(); g.restore(); }
      g.fillStyle = '#ffd76a'; g.beginPath(); g.arc(x, top - U * .02, U * .09, 0, TAU); g.fill();
    }
    for (let i = 0; i < n; i++) if (i % 2) lantern(at(i) + slot * .52); else tree(at(i) + slot * .56, i % 3, U * .55);
    for (let i = 0; i < n * .7; i++) tree(rnd() * w * .94 + w * .03, 1 + Math.floor(rnd() * 2), h * .34 + rnd() * h * .16);
  });
  return { ...lay, smoke };
}

// ---------- Himmelskörper ----------
const moonSprite = r => layer(r * 10, r * 10, 1.5, (g, w) => {
  const c = w / 2; g.fillStyle = grad(g, [[0, 'rgba(255,240,206,.5)'], [.2, 'rgba(255,236,204,.34)'], [.45, 'rgba(190,206,255,.12)'], [1, 'rgba(170,190,255,0)']], c, c, r * .8, c, c, c); g.fillRect(0, 0, w, w);
  g.strokeStyle = 'rgba(220,230,255,.035)'; g.lineWidth = r * .22; g.beginPath(); g.arc(c, c, r * 2.7, 0, TAU); g.stroke();
  g.fillStyle = grad(g, [[0, '#fffdf2'], [.6, '#fff1cf'], [1, '#e9c99a']], c + r * .3, c - r * .35, 0, c, c, r * 1.05); g.beginPath(); g.arc(c, c, r, 0, TAU); g.fill(); g.clip();
  for (const [x, y, s] of [[-.4, -.25, .26], [.15, .35, .2], [-.15, .62, .13], [.45, -.1, .13], [-.62, .3, .15], [.05, -.55, .11], [.55, .42, .09]]) { g.fillStyle = 'rgba(206,164,112,.38)'; g.beginPath(); g.arc(c + x * r, c + y * r, s * r, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,255,244,.6)'; g.lineWidth = r * .03; g.beginPath(); g.arc(c + x * r, c + y * r, s * r, .3, 2.4); g.stroke(); }
});
const raySprite = rnd => layer(512, 512, 1, g => { // Lichtschächte vom Mond
  g.translate(256, 256);
  for (let i = 0; i < 22; i++) { const a = rnd() * TAU, d = .03 + rnd() * .09; for (let k = 1; k <= 10; k++) { g.fillStyle = grad(g, [[0, 'rgba(255,240,214,.034)'], [.35, 'rgba(214,224,255,.013)'], [1, 'rgba(200,214,255,0)']], 0, 0, 20, 0, 0, 256); g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 256, a - d * k / 5, a + d * k / 5); g.fill(); } }
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = grad(g, [[0, '#000'], [1, 'rgba(0,0,0,0)']], 0, 0, 14, 0, 0, 60); g.fillRect(-60, -60, 120, 120);
});
const starColor = r => ['255,255,255', '208,224,255', '255,236,206'][Math.floor(r * 3)];
const starField = (W, H, scale, rnd) => layer(W, H, scale, g => {
  for (let i = 0, n = Math.min(620, W * H / 2100); i < n; i++) { const y = rnd() ** 1.35, big = rnd(); g.fillStyle = `rgba(${starColor(rnd())},${(.25 + rnd() * .6) * (1 - y * .8)})`; g.beginPath(); g.arc(rnd() * W, y * H, .35 + big ** 5 * 1.3, 0, TAU); g.fill(); }
});
const milkyWay = (W, H, scale, rnd) => layer(W, H, scale, g => {
  g.translate(W * .42, H * .4); g.rotate(-.42); g.globalCompositeOperation = 'lighter';
  const L = Math.hypot(W, H) * .62, gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
  for (let i = 0; i < 90; i++) { const x = (rnd() * 2 - 1) * L, r = H * (.07 + rnd() * .12); glow(g, x, gauss() * H * .1, r, [[96, 104, 200], [150, 104, 186], [80, 134, 206]][i % 3], .055); }
  for (let i = 0, n = Math.min(1300, W * H / 900); i < n; i++) { g.fillStyle = `rgba(${starColor(rnd())},${.12 + rnd() * .5})`; g.fillRect((rnd() * 2 - 1) * L, gauss() * H * .17, .5 + rnd() * .9, .5 + rnd() * .9); }
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 26; i++) { const x = (rnd() * 2 - 1) * L, y = gauss() * H * .035, r = H * (.03 + rnd() * .05); g.fillStyle = grad(g, [[0, 'rgba(0,0,0,.4)'], [1, 'rgba(0,0,0,0)']], x, y, 0, x, y, r); g.fillRect(x - r, y - r, r * 2, r * 2); }
});

export function createSky(canvas) {
  const g = canvas.getContext('2d', { alpha: false });
  let W, H, D, U, alt = 0, target = 0, speed = 1, speedTarget = 1, last = 0, scroll = 0, quality = 1, slow = 0, baked = null, bakedW = 0, bakedH = 0, timer = 0, star = null, nextStar = 5000;
  const R = (n, f) => Array.from({ length: n }, f), rand = Math.random;
  const twinkle = R(26, () => ({ x: rand(), y: rand() ** 1.5 * .7, r: 1.6 + rand() * 2.6, p: rand() * 6, v: 500 + rand() * 900 }));
  // Glühwürmchen über den Wiesen
  const flies = R(34, () => ({ x: rand(), y: .66 + rand() * .32, z: .4 + rand() * .6, p: rand() * 6 }));
  const fly = layer(48, 48, 1, c => { c.fillStyle = grad(c, [[0, 'rgba(255,250,200,1)'], [.16, 'rgba(255,232,130,.9)'], [.3, 'rgba(255,214,90,.28)'], [1, 'rgba(255,200,80,0)']], 24, 24, 0, 24, 24, 24); c.fillRect(0, 0, 48, 48); });
  const clouds = R(9, (_, i) => ({ x: rand() * 1.5 - .3, y: .06 + (i / 9) * .82, z: .45 + (i * .37 % 1) * .8, k: i % 4 })).sort((a, b) => a.z - b.z);
  const streaks = R(26, () => ({ x: rand(), y: rand(), z: .4 + rand() }));
  const dot = layer(32, 32, 1, c => { c.fillStyle = grad(c, [[0, '#fff'], [.45, 'rgba(255,255,255,.85)'], [1, 'rgba(255,255,255,0)']], 16, 16, 0, 16, 16, 16); c.fillRect(0, 0, 32, 32); });
  const puff = layer(64, 64, 1, c => { c.fillStyle = grad(c, [[0, 'rgba(206,214,244,.55)'], [1, 'rgba(190,200,238,0)']], 32, 32, 0, 32, 32, 32); c.fillRect(0, 0, 64, 64); });
  const streak = layer(256, 4, 1, c => { c.fillStyle = grad(c, [[0, 'rgba(255,255,255,.9)'], [1, 'rgba(255,255,255,0)']], 0, 0, 256, 0); c.fillRect(0, 1, 256, 2); });
  const curtain = layer(32, 64, 1, c => { c.fillStyle = grad(c, [[0, 'rgba(120,70,220,0)'], [.35, 'rgba(110,90,226,.4)'], [.72, 'rgba(60,214,176,.75)'], [.92, 'rgba(120,255,190,.9)'], [1, 'rgba(120,255,190,0)']], 0, 0, 0, 64); c.fillRect(0, 0, 32, 64); c.globalCompositeOperation = 'destination-in'; c.fillStyle = grad(c, [[0, 'rgba(0,0,0,0)'], [.5, '#000'], [1, 'rgba(0,0,0,0)']], 0, 0, 32, 0); c.fillRect(0, 0, 32, 64); });
  const veil = document.createElement('canvas'); veil.width = 200; veil.height = 72; const vg = veil.getContext('2d');

  function bake() {
    clearTimeout(timer); bakedW = W; bakedH = H; U = clamp(Math.min(W * .04, H * .046), 20, 60);
    const s = Math.min(D, 1.5), rnd = seeded(4711);
    baked = {
      stars: starField(W, H, D, rnd), milky: milkyWay(W, H, s * .75, rnd), moon: moonSprite(Math.min(W, H) * .062), rays: raySprite(rnd), clouds: R(4, () => cloudSprite(rnd)),
      far: mountains(W, H, s * .8, rnd, { n: 8, height: .4, tall: .95, lit: [140, 158, 212], shade: [66, 78, 142], haze: [150, 116, 160] }),
      mid: mountains(W, H, s, rnd, { n: 6, height: .36, tall: .92, lit: [172, 192, 238], shade: [54, 68, 132], haze: [104, 108, 170] }),
      forest: forest(W, H, s, rnd, U), village: village(W, H, s, rnd, U),
      sea: [[.05, [142, 162, 218], [100, 120, 184], [62, 80, 146]], [.075, [158, 178, 232], [98, 120, 188], [50, 68, 134]], [.11, [150, 172, 230], [84, 106, 176], [38, 54, 116]]].map(([k, ...p]) => cloudSea(W, H, s * .8, rnd, Math.max(26, Math.min(W * .62, H) * k), p)),
    };
  }
  function resize() {
    W = innerWidth; H = innerHeight;
    // Obergrenze für Bildpunkte: 4K-Fernseher und Retina bekommen dieselbe Last wie Full HD.
    D = Math.min(devicePixelRatio || 1, W < 700 ? 1.5 : 2, Math.sqrt(2.6e6 / (W * H))) * quality;
    canvas.width = Math.round(W * D); canvas.height = Math.round(H * D);
    clearTimeout(timer);
    if (!baked) bake();
    // Auf dem Handy ändert die Adressleiste ständig die Höhe: Dafür wird nicht neu gemalt.
    else if (W !== bakedW || Math.abs(H - bakedH) > bakedH * .2) timer = setTimeout(() => { bake(); if (reduce) frame(0); }, 160);
    if (reduce) frame(0);
  }

  const strip = (l, x, y) => { const h = l.h; for (let p = -(((x % l.w) + l.w) % l.w); p < W; p += l.w) g.drawImage(l.c, p, y, l.w + .6, h); };
  const spot = (s, x, y, w, h = w) => g.drawImage(s.c, x - w / 2, y - h / 2, w, h);

  function aurora(t, a) {
    vg.globalCompositeOperation = 'source-over'; vg.clearRect(0, 0, 200, 72); vg.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 2; k++) for (let i = 0; i < 46; i++) {
      const u = i / 45, x = u * 210 - 5, n = Math.sin(u * 7 + t / 5200 + k * 2) + Math.sin(u * 13 - t / 3700 + k), y = 34 + k * 14 + n * 7, hh = 34 + 10 * Math.sin(u * 17 + t / 2100);
      vg.globalAlpha = (.12 + .13 * (1 + Math.sin(u * 23 + t / 1300 + k * 3))) * Math.sin(u * Math.PI) * (k ? .7 : 1); vg.drawImage(curtain.c, x - 9, y - hh, 18, hh);
    }
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = a; g.drawImage(veil, -W * .02, -H * .04, W * 1.04, H * .58); g.globalCompositeOperation = 'source-over';
  }

  function frame(t) {
    const dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
    if (!reduce) { // Schafft das Gerät das Tempo länger nicht, wird einmal gröber gemalt.
      slow = dt > .026 && dt < .05 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 150 && quality > .6) { quality *= .75; slow = 0; resize(); bake(); }
    }
    alt += (target - alt) * Math.min(1, dt * .8); speed += (speedTarget - speed) * Math.min(1, dt * 3); scroll += dt * speed * W * .0045;
    g.setTransform(D, 0, 0, D, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    const s = alt * 2, i = Math.min(1, Math.floor(s)), k = s - i, c = [0, 1, 2, 3].map(n => mix(STOPS[i][n], STOPS[i + 1][n], k)), hz = .8 + alt * .15;
    g.fillStyle = grad(g, [[0, rgb(c[0])], [hz * .62, rgb(c[1])], [hz * .87, rgb(c[2])], [hz, rgb(c[3])], [1, rgb(c[3])]], 0, 0, 0, H); g.fillRect(0, 0, W, H);

    const night = .55 + alt * .45, mw = smooth(.25, .95, alt);
    if (mw > .01) { g.globalAlpha = mw * .9; g.drawImage(baked.milky.c, 0, 0, W, H); }
    g.globalAlpha = night; g.drawImage(baked.stars.c, 0, 0, W, H);
    for (const p of twinkle) { g.globalAlpha = night * (.35 + .65 * Math.abs(Math.sin(t / p.v + p.p))) * (1 - p.y); spot(dot, p.x * W, p.y * H, p.r * 2); }
    const au = smooth(.5, 1, alt); if (au > .01) aurora(t, au * .62);

    const mr = baked.moon.w, mx = W * .86, my = H * (.2 + alt * .06), ray = Math.max(W, H) * 1.15;
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = .34 + .08 * Math.sin(t / 2600);
    g.save(); g.translate(mx, my); g.rotate(t / 90000); g.drawImage(baked.rays.c, -ray / 2, -ray / 2, ray, ray); g.restore();
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; spot(baked.moon, mx, my, mr);

    if (!reduce && t > nextStar) { star = { t, x: .1 + rand() * .6, y: .04 + rand() * .25, a: .25 + rand() * .3 }; nextStar = t + 6000 + rand() * 9000; }
    if (star) { // Sternschnuppe
      const q = (t - star.t) / 850; if (q > 1) star = null;
      else { const d = W * .34 * q; g.save(); g.translate(star.x * W + Math.cos(star.a) * d, star.y * H + Math.sin(star.a) * d); g.rotate(star.a + Math.PI); g.globalAlpha = Math.sin(q * Math.PI) * .9; g.drawImage(streak.c, 0, -1.5, W * .13, 3); spot(dot, 0, 0, 7); g.restore(); }
    }

    // Landschaft: Je näher, desto schneller zieht sie vorbei und desto schneller sinkt sie beim Steigen weg.
    const drop = alt * H, put = (l, f, base, sink) => { const y = H * base + drop * sink; if (y < H) strip(l, scroll * f, y); };
    g.globalAlpha = 1; put(baked.far, .12, .54, .5); put(baked.mid, .25, .62, .8); put(baked.forest, .55, .69, 1.15);

    for (const o of clouds) {
      if (!reduce) { o.x -= dt * .011 * o.z ** 1.6 * speed; if (o.x < -.5) { o.x = 1.08 + rand() * .3; } }
      const w = Math.max(W, 640) * .34 * o.z; g.globalAlpha = .3 + .3 * o.z; g.drawImage(baked.clouds[o.k].c, o.x * W, ((o.y + alt * .5) % 1.05) * H - w * .3, w, w * .457);
    }
    const vy = H * .66 + drop * 1.5;
    if (vy < H) {
      g.globalAlpha = 1; strip(baked.village, scroll, vy);
      for (const [sx, sy, sz] of baked.village.smoke) for (let n = 0; n < 6; n++) {
        const q = (t / 5200 + n / 6 + sx * .013) % 1, x = ((sx - scroll) % baked.village.w + baked.village.w) % baked.village.w;
        g.globalAlpha = .5 * Math.sin(Math.min(1, q * 4) * Math.PI / 2) * (1 - q); spot(puff, x - q * q * sz * 1.8 + Math.sin(q * 9 + sx) * 3, vy + sy - q * sz * 2.6, sz * (.3 + q * 1.3));
      }
    }
    const rise = smooth(.08, .6, alt); // Wolkenmeer steigt von unten ins Bild
    if (rise > 0) { g.globalAlpha = 1; baked.sea.forEach((l, n) => strip(l, scroll * (.35 + n * .55), H * ([.58, .67, .77][n] + (1 - rise) * (.28 + n * .12)) + Math.sin(t / 3000 + n * 2) * H * .004)); }

    const dusk = 1 - smooth(.02, .22, alt);
    if (dusk > 0) for (const f of flies) {
      if (!reduce) { f.x -= dt * .009 * f.z * speed; if (f.x < -.05) f.x = 1.05; }
      g.globalAlpha = dusk * (.12 + .88 * Math.max(0, Math.sin(t / 900 * f.z + f.p * 3))); spot(fly, f.x * W + Math.sin(t / 1700 + f.p) * 16, (f.y + alt * 1.5) * H + Math.cos(t / 1300 + f.p * 2) * 12, 9 + f.z * 13);
    }
    if (speed > 5) {
      g.globalCompositeOperation = 'lighter';
      for (const q of streaks) { q.x -= dt * q.z * speed * .09; if (q.x < -.4) { q.x = 1.05 + rand() * .3; q.y = rand(); } g.globalAlpha = Math.min(1, (speed - 5) / 18) * .3 * q.z; g.drawImage(streak.c, q.x * W, q.y * H, W * .012 * speed * q.z, 1.5 + q.z); }
      g.globalCompositeOperation = 'source-over';
    }
    g.globalAlpha = 1;
    if (!reduce) requestAnimationFrame(frame);
  }
  addEventListener('resize', resize); resize();
  if (!reduce) requestAnimationFrame(frame);
  return {
    set(a, v = 1) { target = clamp(a); speedTarget = v; if (reduce) { alt = target; frame(0); } },
  };
}
