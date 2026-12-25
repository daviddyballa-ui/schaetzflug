// Macht aus einem Selfie die Zahlen einer Figur. Läuft ganz auf dem Handy: Das Foto wird weder verschickt noch gespeichert.
const DIR = new URL('./gesicht/', import.meta.url).href;
let ready;
function load() {
  return ready ||= (async () => {
    const { FilesetResolver, FaceLandmarker, ImageSegmenter } = await import('./gesicht/vision_bundle.mjs');
    const files = await FilesetResolver.forVisionTasks(DIR.slice(0, -1));
    const base = f => ({ modelAssetPath: DIR + f, delegate: 'CPU' });
    return Promise.all([
      FaceLandmarker.createFromOptions(files, { baseOptions: base('face_landmarker.task'), runningMode: 'IMAGE', numFaces: 4, outputFaceBlendshapes: true }),
      ImageSegmenter.createFromOptions(files, { baseOptions: base('hair_segmenter.tflite'), runningMode: 'IMAGE', outputCategoryMask: true, outputConfidenceMasks: false }),
    ]);
  })().catch(e => { ready = null; throw e; });
}

// ---------- Farbe ----------
const lin = c => (c /= 255) <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
function lab([r, g, b]) {
  r = lin(r); g = lin(g); b = lin(b);
  const f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const x = f((.4124 * r + .3576 * g + .1805 * b) / .95047), y = f(.2126 * r + .7152 * g + .0722 * b), z = f((.0193 * r + .1192 * g + .9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const quant = (list, q) => list.length ? list.sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * q))] : 0;
const middle = (px, from = .25, to = .75) => { // Mittelwert der mittleren Helligkeiten: Schatten und Glanz fallen weg
  if (!px.length) return null;
  const s = px.map(p => [p, p[0] + p[1] + p[2]]).sort((a, b) => a[1] - b[1]).slice(Math.floor(px.length * from), Math.max(1, Math.ceil(px.length * to)));
  return [0, 1, 2].map(k => s.reduce((n, [p]) => n + p[k], 0) / s.length);
};
// So sehen die acht Haarfarben auf echten Fotos aus (Helligkeit, Rot, Gelb).
const HAIR = [[11, 2, 2], [24, 7, 10], [40, 9, 18], [62, 6, 27], [38, 22, 27], [54, 0, 2], [80, 0, 4], [55, 38, 0]];
const near = (c, list, wl = 1) => list.map((h, i) => [i, Math.hypot((c[0] - h[0]) * wl, c[1] - h[1], c[2] - h[2])]).sort((a, b) => a[1] - b[1])[0][0];

function eyeColor(c) {
  if (!c) return 0;
  const [L, a, b] = c, chroma = Math.hypot(a, b);
  if (b < -3) return a > 6 ? 7 : 5;
  if (L < 20) return 1;
  if (chroma < 6 && L > 36) return b < 1 ? 5 : 6;
  if (a < -3 && b < 5) return 4;
  if (a < 1.5 && b >= 3 && L > 28) return 3;
  if (L > 44 && b > 20) return 2;
  return L < 25 ? 1 : 0;
}

/** Foto ansehen. Liefert {skin, hair, hairColor, eyes, face, hat} oder null, wenn kein Gesicht zu sehen ist. */
export async function lookAt(blob, debug) {
  const [[faces, segment], bmp] = await Promise.all([load(), createImageBitmap(blob, { imageOrientation: 'from-image' }).catch(() => fromImg(blob))]);
  const cv = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height)), full = cv(Math.round(bmp.width * k), Math.round(bmp.height * k));
  full.getContext('2d').drawImage(bmp, 0, 0, full.width, full.height); bmp.close?.();
  const found = faces.detect(full);
  if (!found.faceLandmarks.length) return null;
  // Bei mehreren Gesichtern zählt das größte.
  const wide = f => Math.hypot((f[454].x - f[234].x) * full.width, (f[454].y - f[234].y) * full.height);
  const n = found.faceLandmarks.map((f, i) => [i, wide(f)]).sort((a, b) => b[1] - a[1])[0][0], F = found.faceLandmarks[n];
  const shapes = Object.fromEntries((found.faceBlendshapes[n]?.categories ?? []).map(c => [c.categoryName, c.score]));

  // Ausschnitt: Das Gesicht ist danach immer 200 Punkte hoch und steht gerade.
  const at = i => [F[i].x * full.width, F[i].y * full.height], top = at(10), chin = at(152);
  const h = Math.hypot(chin[0] - top[0], chin[1] - top[1]), z = 200 / h, turn = Math.atan2(chin[0] - top[0], chin[1] - top[1]), S = 640, CX = 320, CY = 270;
  const mid = [(top[0] + chin[0]) / 2, (top[1] + chin[1]) / 2], cos = Math.cos(turn), sin = Math.sin(turn);
  const c = cv(S, S), g = c.getContext('2d', { willReadFrequently: true });
  g.translate(CX, CY); g.rotate(turn); g.scale(z, z); g.translate(-mid[0], -mid[1]); g.drawImage(full, 0, 0);
  const P = F.map(p => { const x = (p.x * full.width - mid[0]) * z, y = (p.y * full.height - mid[1]) * z; return [CX + x * cos - y * sin, CY + x * sin + y * cos]; });
  const D = g.getImageData(0, 0, S, S).data;
  const px = (x, y) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= S || y >= S) return null; const i = (y * S + x) * 4; return D[i + 3] < 250 ? null : [D[i], D[i + 1], D[i + 2]]; };
  const disc = ([x, y], r) => { const o = []; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r) { const p = px(x + i, y + j); if (p) o.push(p); } return o; };
  const mix = (a, b, t = .5) => [P[a][0] + (P[b][0] - P[a][0]) * t, P[a][1] + (P[b][1] - P[a][1]) * t];

  // Haare
  const res = segment.segment(c), m = res.categoryMask, mw = m.width, mh = m.height, mask = m.getAsUint8Array().slice(); res.close?.();
  const isHair = (x, y) => { x = Math.floor(x * mw / S); y = Math.floor(y * mh / S); return x >= 0 && y >= 0 && x < mw && y < mh && mask[y * mw + x] > 0; };
  const L = P[234][0], R = P[454][0], W = R - L, T = P[10][1], C = P[152][1], H = C - T, brow = Math.min(P[105][1], P[334][1]);
  let area = 0, sides = 0, low = 0, crown = T, left = L, right = R; const hairPx = [], rows = {};
  for (let y = 0; y < S; y += 3) for (let x = Math.max(0, L - W); x < Math.min(S, R + W); x += 3) {
    if (!isHair(x, y)) continue;
    const p = px(x, y); if (!p) continue;
    if (y < brow) { area += 9; hairPx.push(p); }
    if (y >= brow) { const beside = x < L + W * .06 || x > R - W * .06; if (beside) { rows[y] = (rows[y] || 0) + 3; if (y < C) hairPx.push(p); } }
    if (y < C) { left = Math.min(left, x); right = Math.max(right, x); }
    crown = Math.min(crown, y);
  }
  for (const [y, w] of Object.entries(rows)) { if (w > W * .1) { sides += 3; low = Math.max(low, +y); } }
  const face = W * H, cover = area / face, fall = low ? (low - T) / H : 0, tall = (T - crown) / H, spread = (right - left) / W;
  let hair = 1;
  if (cover < .1 && fall < .9) hair = 0;
  else if (fall > 1.32) hair = 3;
  else if (fall > .86 && sides / H > .35) hair = tall > .48 && spread > 1.55 ? 8 : 4;
  else if (tall > .48 && spread > 1.45) hair = 8;
  else if (tall > .5) hair = 2;
  const hc = hairPx.length > 30 ? lab(middle(hairPx, .3, .8)) : null;

  // Haut: alle Punkte des Gesichts ohne Augen, Brauen, Mund und Haaransatz. Glanz und Schatten fallen durch die Mitte weg.
  const inside = P.slice(0, 468).filter(([x, y]) => x > L + W * .14 && x < R - W * .14 && y > T + H * .1 && y < P[2][1] && !(y > brow - H * .05 && y < Math.max(P[230][1], P[450][1]) + H * .03) && !isHair(x, y));
  const skinPx = inside.flatMap(p => disc(p, 2)), sk = lab(middle(skinPx.length > 200 ? skinPx : [...disc(P[50], 9), ...disc(P[280], 9)], .25, .65));
  // Das Augenweiß verrät, wie hell das Licht ist. Es darf den Hautton nur dunkler machen, nie heller.
  const whites = [mix(33, 133, .2), mix(33, 133, .82), mix(362, 263, .18), mix(362, 263, .8)].flatMap(p => disc(p, 3)), ew = lab(middle(whites, .6, .95));
  const tone = sk[0] - Math.min(6, Math.max(0, ew[0] - 60) * .3);
  const skin = [67, 60, 54, 42, 31].findIndex(v => tone >= v);

  // Augen: Ring der Iris ohne Pupille, Glanzpunkt und Lid
  const iris = [];
  for (const [o, ring, up, dn] of [[468, [469, 470, 471, 472], 159, 145], [473, [474, 475, 476, 477], 386, 374]]) {
    const r = ring.reduce((s, i) => s + Math.hypot(P[i][0] - P[o][0], P[i][1] - P[o][1]), 0) / 4;
    for (let j = -r; j <= r; j += .7) for (let i = -r; i <= r; i += .7) {
      const d = Math.hypot(i, j) / r; if (d < .45 || d > .85) continue;
      const y = P[o][1] + j; if (y < P[up][1] + 1.5 || y > P[dn][1] - 1) continue;
      const p = px(P[o][0] + i, y); if (p) iris.push(p);
    }
  }
  const ec = iris.length > 12 ? lab(middle(iris, .3, .75)) : null;

  // Bart: Kinn, Kiefer und Oberlippe gegen die Wange
  const light = pts => quant(pts.map(p => lab(p)[0]), .5), cheek = light([...disc(P[50], 8), ...disc(P[280], 8)]);
  // Beide Seiten müssen dunkler sein als ihre eigene Wange. So wird aus einem Schatten kein Bart.
  const both = (...pairs) => Math.min(...pairs.map(([c, pts]) => light(disc(P[c], 8)) - light(pts)));
  const chinPts = [...disc(mix(17, 152, .55), 7), ...disc(mix(17, 152, .75), 6)];
  const dc = both([50, chinPts], [280, chinPts]), dj = both([50, disc(mix(57, 172, .55), 7)], [280, disc(mix(287, 397, .55), 7)]);
  const dl = both([50, disc(mix(97, 39, .5), 3)], [280, disc(mix(326, 269, .5), 3)]), need = Math.max(17, cheek * .27);

  // Brille: Der Steg zieht eine waagerechte Kante über die Nasenwurzel, die Ränder eine unter die Augen.
  const edge = (x, y0, y1) => { let best = 0; const v = []; for (let y = y0; y <= y1; y++) { const q = [-2, 0, 2].map(i => px(x + i, y)).filter(Boolean); v.push(q.length ? q.reduce((s, p) => s + lab(p)[0], 0) / q.length : 0); } for (let i = 3; i < v.length; i++) best = Math.max(best, Math.abs(v[i] - v[i - 3])); return best; };
  const nx = P[168][0], bridge = quant([-5, -2, 0, 2, 5].map(d => edge(nx + d, P[9][1] + 6, P[197][1])), .5);
  const under = quant([[230, 119], [450, 348], [229, 118], [449, 347]].map(([a, b]) => edge((P[a][0] + P[b][0]) / 2, P[a][1] - 3, P[b][1] + 8)), .5);
  const lens = [159, 386].map((u, i) => light(disc([P[[468, 473][i]][0], P[u][1] - 6], 4))), white = light([...disc(mix(33, 133, .2), 2), ...disc(mix(362, 263, .8), 2)]);
  const shades = Math.max(...lens) < cheek * .5 && white < cheek * .5, glasses = bridge > 11 && under > 8;

  const smile = ((shapes.mouthSmileLeft ?? 0) + (shapes.mouthSmileRight ?? 0)) / 2, open = shapes.jawOpen ?? 0;
  const wink = Math.abs((shapes.eyeBlinkLeft ?? 0) - (shapes.eyeBlinkRight ?? 0)) > .45;
  const faceNo = shades ? 3 : dc > need && dj > need * .4 ? 6 : glasses ? 2 : dl > need * 1.2 && dc < need * .6 ? 7 : wink ? 4 : smile > .45 && (open > .12 || shapes.mouthUpperUpLeft > .35) ? 1 : 0;

  const look = { skin: skin < 0 ? 5 : skin, hair, hairColor: hc ? near(hc, HAIR, 1.1) : 1, eyes: eyeColor(ec), face: faceNo, hat: 0 };
  if (debug) debug({ canvas: c, mask, mw, mh, look, werte: { ew, tone, sk, hc, ec, cover, fall, tall, spread, sides: sides / H, dc, dj, dl, need, bridge, under, lens, white, cheek, smile, open } });
  return look;
}
/** Ältere iPhones: Bild über ein img laden. */
async function fromImg(blob) {
  const url = URL.createObjectURL(blob), img = new Image();
  try { img.src = url; await img.decode(); return Object.assign(await createImageBitmap(img), {}); } finally { URL.revokeObjectURL(url); }
}
