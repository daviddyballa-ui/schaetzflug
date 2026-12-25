// Schätzflug: Musik und Effekte, komplett synthetisiert (Web Audio, keine Dateien).
// Signalweg: Musik -> duck ┐
//            Effekte ------┴-> master (Mute) -> Kompressor -> Soft-Clip -> Ausgang, dazu ein kleiner Raumhall.
const KEY = 'schaetzflug.muted';
const MUSIC_LEVEL = 0.75, FX_LEVEL = 0.8;
let ctx, master, duck, fxBus, noiseBuf, wanted = null, current = null, timer = 0, tense = 0;
let unlockedAt = 0, duckUntil = 0, roll = null, joins = 0, locks = 0, nextLock = 0, ticks = 0, lastTick = 0;
const songs = new Set();

const hz = m => 440 * 2 ** ((m - 69) / 12);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const secs = (ms, def, max) => clamp(Number.isFinite(+ms) && +ms > 0 ? +ms : def, 200, max) / 1000;
const isHidden = () => typeof document !== 'undefined' && document.hidden;
const glide = (param, v, t, tau) => { param.cancelScheduledValues(t); param.setTargetAtTime(v, t, tau); };

// ---------- Aufbau ----------
function build() {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return;
  const c = new AC(), gain = v => { const g = c.createGain(); g.gain.value = v; return g; };
  noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const n = noiseBuf.getChannelData(0);
  for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
  const ir = c.createBuffer(2, Math.floor(c.sampleRate * 1.3), c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    for (let i = 0, lp = 0; i < d.length; i++) d[i] = (lp += 0.3 * (Math.random() * 2 - 1 - lp)) * (1 - i / d.length) ** 3;
  }
  master = gain(sound.muted ? 0 : 1);
  duck = gain(MUSIC_LEVEL);
  fxBus = gain(FX_LEVEL);
  const comp = c.createDynamicsCompressor(), clip = c.createWaveShaper(), room = c.createConvolver(), send = gain(0.22);
  comp.threshold.value = -12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
  // linear bis 0.7, darüber weich, nie über 0.95
  clip.curve = Float32Array.from({ length: 2049 }, (_, i) => {
    const x = i / 1024 - 1, a = Math.abs(x);
    return a < 0.7 ? x : Math.sign(x) * (0.7 + 0.25 * Math.tanh((a - 0.7) / 0.25));
  });
  room.buffer = ir;
  duck.connect(master); fxBus.connect(master);
  duck.connect(send); fxBus.connect(send); send.connect(room).connect(master);
  master.connect(comp).connect(clip).connect(c.destination);
  ctx = c;
  c.onstatechange = () => sound.onchange?.();
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { wake(); pump(); });
}
function wake() {
  if (ctx && ctx.state !== 'running') ctx.resume()?.catch?.(() => {});
}
/** Startzeit für Effekte. null, wenn der Kontext schläft: sonst käme alles gesammelt beim Aufwachen. */
function now() {
  if (!ctx) return null;
  if (ctx.state !== 'running') { wake(); if (Date.now() - unlockedAt > 800) return null; }
  return ctx.currentTime + 0.01;
}
function duckMusic(t, d, level = 0.35) {
  duckUntil = Math.max(duckUntil, t + d);
  glide(duck.gain, MUSIC_LEVEL * level, t, 0.04);
  duck.gain.setTargetAtTime(MUSIC_LEVEL, duckUntil, 0.45);
}

// ---------- Klangerzeuger ----------
/** Quelle -> Filter? -> Hüllkurve -> Panorama? -> Ziel. Trennt sich nach dem Ende selbst. */
function voice(src, out, t, d, g, { a = 0.005, lp, bp, hp, q = 0.8, pan } = {}) {
  const env = ctx.createGain(), chain = [src];
  const f = lp || bp || hp;
  if (f) {
    const flt = ctx.createBiquadFilter();
    flt.type = lp ? 'lowpass' : bp ? 'bandpass' : 'highpass';
    flt.Q.value = q;
    flt.frequency.setValueAtTime([].concat(f)[0], t);
    if (f[1]) flt.frequency.exponentialRampToValueAtTime(f[1], t + d);
    chain.push(flt);
  }
  env.gain.value = 0; // auch vor t: sonst rutscht ein einzelnes Sample ungedämpft durch (Knacks)
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(g, t + a);
  env.gain.exponentialRampToValueAtTime(g * 0.001, t + d);
  env.gain.linearRampToValueAtTime(0, t + d + 0.01);
  chain.push(env);
  if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; chain.push(p); }
  chain.push(out);
  for (let i = 1; i < chain.length; i++) chain[i - 1].connect(chain[i]);
  src.onended = () => chain.slice(0, -1).forEach(x => x.disconnect());
  src.start(t, ...(src.buffer ? [Math.random()] : []));
  src.stop(t + d + 0.02);
}
function tone(out, t, f, d, g, type = 'sine', o = {}) {
  const osc = ctx.createOscillator();
  osc.type = type; osc.detune.value = o.det || 0;
  osc.frequency.setValueAtTime(f, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || d));
  voice(osc, out, t, d, g, o);
}
function noise(out, t, d, g, o) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf; s.loop = true;
  voice(s, out, t, d, g, o);
}
const vibes = (out, t, m, d, g) => { tone(out, t, hz(m), d + 0.5, g); tone(out, t, hz(m) * 4, 0.16, g * 0.22); };
const keys = (out, t, m, d, g) => tone(out, t, hz(m), d + 0.12, g, 'triangle', { a: 0.012, lp: 1500 });
const bass = (out, t, m, d, g) => tone(out, t, hz(m), d + 0.08, g, 'triangle', { a: 0.008, lp: [900, 260] });
const pizz = (out, t, m, g, lp) => tone(out, t, hz(m), 0.3, g, 'triangle', { a: 0.003, lp: [lp, 500] });
const wood = (out, t, f, g) => { tone(out, t, f, 0.06, g, 'sine', { a: 0.001, to: f * 0.8 }); noise(out, t, 0.02, g * 0.3, { a: 0.001, bp: f * 2 }); };
const kick = (out, t, g) => tone(out, t, 130, 0.2, g, 'sine', { a: 0.002, to: 48, glide: 0.09 });
const brush = (out, t, d, g, hp = 5000) => noise(out, t, d, g, { a: 0.004, hp });
const bell = (out, t, m, d, g) => [1, 2.76, 5.4].forEach((r, i) => tone(out, t, hz(m) * r, d / (1 + i * 1.4), g / (1 + i * 2), 'sine', { a: 0.002 }));
const brass = (out, t, m, d, g) => [-6, 6].forEach(det => tone(out, t, hz(m), d + 0.15, g, 'sawtooth', { a: 0.025, lp: [2600, 700], det }));

/** Spielzeugpropeller: Kurven sind gleichmäßig über d verteilt (f in Hz, g 0..1, pan -1..1). */
function engine(t, d, f, g, pan = [0, 0], level = 0.3) {
  const env = ctx.createGain(), chop = ctx.createGain(), lp = ctx.createBiquadFilter(), p = ctx.createStereoPanner?.();
  const all = [env, chop, lp], osc = (type, ratio, dest) => {
    const o = ctx.createOscillator();
    o.type = type; o.frequency.setValueCurveAtTime(f.map(x => x * ratio), t, d);
    o.connect(dest); o.start(t); o.stop(t + d + 0.02); all.push(o);
    return o;
  };
  env.gain.value = 0; env.gain.setValueCurveAtTime(g.map(x => x * level), t, d);
  chop.gain.value = 0.65;
  lp.type = 'lowpass'; lp.frequency.setValueCurveAtTime(f.map((x, i) => x * (5 + 6 * g[i])), t, d);
  const depth = ctx.createGain(); depth.gain.value = 0.35; depth.connect(chop.gain); all.push(depth);
  osc('sine', 0.17, depth); // Flattern der Propellerblätter
  osc('sawtooth', 1, lp); osc('square', 2.01, lp);
  const last = osc('triangle', 0.5, lp);
  lp.connect(chop).connect(env);
  if (p) { p.pan.setValueCurveAtTime(pan, t, d); env.connect(p).connect(fxBus); all.push(p); } else env.connect(fxBus);
  last.onended = () => all.forEach(x => x.disconnect());
}

// ---------- Musik ----------
const NOTE = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
/** Eine Achtel pro Zeichen: Note (c#5, bb4), '-' hält, '.' Pause -> [{m, n}] je Schritt */
function melody(str) {
  const out = [];
  let last = null;
  for (const s of str.replace(/\|/g, ' ').trim().split(/\s+/)) {
    if (s === '-') { if (last) last.n++; out.push(null); continue; }
    last = s === '.' ? null : { m: 12 * (+s.at(-1) + 1) + NOTE[s[0]] + (s[1] === '#' ? 1 : s.length === 3 ? -1 : 0), n: 1 };
    out.push(last);
  }
  return out;
}
// Akkord: [Grundton, Terz, Quinte, Stimmen]
const CH = {
  F: [41, 4, 7, [57, 60, 62, 67]], Dm: [38, 3, 7, [53, 57, 60, 64]], Gm: [43, 3, 7, [53, 58, 62, 65]], C: [36, 4, 7, [58, 62, 64, 69]],
  Am: [45, 3, 7, [55, 60, 64, 67]], D: [38, 4, 7, [54, 60, 64, 69]], Bb: [46, 4, 7, [57, 62, 65]], Eb: [39, 4, 7, [55, 61, 65]],
  G: [43, 4, 7, [53, 59, 62]], Em: [40, 3, 6, [55, 58, 62]], A: [45, 4, 7, [55, 61, 64]],
};
const SONGS = {
  lobby: {
    level: 1, bpm: 112, swing: 0.63, chords: 'F Dm Gm C Am D Gm C Bb Eb F D Gm C F C'.split(' '),
    mel: melody(`c5 - a4 c5 - d5 . . | . a4 - f4 a4 - . . | bb4 - g4 bb4 - d5 . c5 | - - a4 g4 - . . .
      | c5 - a4 c5 - e5 . . | . d5 - c5 f#4 - . . | g4 a4 bb4 - d5 - f5 - | e5 - - d5 . . . .
      | . d5 - d5 f5 - d5 - | . db5 - bb4 g4 - - . | . c5 - a4 c5 - f5 - | e5 - - c5 . . . .
      | d5 - bb4 g4 - bb4 . a4 | - - g4 e4 - . . g4 | f4 - - - . a4 - c5 | . . . . . . . .`),
    play(o, s, t, d, bar, pass, ch, next, note) {
      const beat = s >> 1;
      if (s % 2 === 0) {
        const up = next[0] > ch[0] + ch[2] ? -1 : 1; // letzter Schlag führt chromatisch zum nächsten Grundton
        bass(o, t, [ch[0], ch[0] + ch[1], ch[0] + ch[2], next[0] + up][beat], 0.36, 0.3);
        brush(o, t, beat % 2 ? 0.13 : 0.07, beat % 2 ? 0.05 : 0.028);
      } else if (beat % 2) brush(o, t, 0.05, 0.022);
      if (s === (bar % 2 ? 1 : 3) || s === (bar % 2 ? 6 : 7)) ch[3].forEach((m, i) => keys(o, t + i * 0.006, m, 0.14, 0.05));
      // jeder zweite Durchlauf lässt der Begleitung erst mal Platz
      if (note && !(pass % 2 && bar < 8)) vibes(o, t, note.m, note.n * d, 0.13);
    },
  },
  question: {
    level: 1.5, bpm: 108, swing: 0.5, chords: 'Dm G Dm Bb Gm Dm Em A'.split(' '),
    mel: melody(`d4 . a4 . . f4 . . | . . d4 . b4 . g4 . | d4 . a4 . . c5 . a4 | bb4 . . f4 . . d4 .
      | g4 . bb4 . . d5 . . | a4 . f4 . d4 . . . | e4 . g4 . . bb4 . . | a4 . c#5 . . . e4 .`),
    play(o, s, t, d, bar, pass, ch, next, note) {
      if (s % 2 === 0) wood(o, t, s % 4 ? 760 : 980, 0.06 + 0.04 * tense);
      if (note) pizz(o, t, note.m + (pass % 2 ? 12 : 0), pass % 2 ? 0.13 : 0.17, 1400 + 2200 * tense);
      if (s === 0 || s === 5) bass(o, t, ch[0], 0.3, 0.26);
      else if (tense > 0.55) bass(o, t, ch[0], 0.1, 0.22 * tense);
      if (tense > 0.3 && s % 2) brush(o, t, 0.035, 0.05 * tense, 7000);
      if (s === 0) ch[3].forEach(m => tone(o, t, hz(m), d * 8, 0.018 + 0.022 * tense, 'triangle', { a: 0.4, lp: 900 }));
    },
  },
  board: {
    level: 1.1, bpm: 92, swing: 0.6, chords: 'Bb Am Gm C Bb Am Gm C'.split(' '),
    mel: melody(`. . . d5 - c5 a4 - | . . . . . . . . | . . . bb4 - a4 f4 - | g4 - - - . . . .
      | . . f5 - d5 - c5 - | . e5 - c5 - . . . | . . d5 - bb4 - a4 - | . g4 - e4 - - . .`),
    play(o, s, t, d, bar, pass, ch, next, note) {
      if (s === 0 || s === 5) { kick(o, t, 0.3); bass(o, t, ch[0], 0.4, 0.3); }
      if (s === 3) bass(o, t, ch[0] + ch[2], 0.2, 0.2);
      if (s === 2 || s === 6) { brush(o, t, 0.14, 0.07, 2200); wood(o, t, 520, 0.05); }
      brush(o, t, 0.04, s % 2 ? 0.03 : 0.018, 7500);
      if (s === 0 || s === 3) ch[3].forEach((m, i) => keys(o, t + i * 0.012, m, s ? 0.2 : 0.55, 0.05));
      if (note && (pass % 2 === 0 || bar > 3)) vibes(o, t, note.m, note.n * d, 0.11);
    },
  },
};

function startSong(name) {
  const t = ctx.currentTime;
  if (current) { current.until = t + 0.9; glide(current.out.gain, 0, t, 0.22); }
  current = null;
  if (name) {
    const out = ctx.createGain();
    out.gain.value = 0; out.gain.setTargetAtTime(SONGS[name].level, t, 0.12);
    out.connect(duck);
    songs.add(current = { name, out, song: SONGS[name], step: 0, next: t + 0.12, until: Infinity });
  }
  timer ||= setInterval(pump, 50);
  pump();
}
/** Plant Schritte im Voraus. Verdeckte Tabs bekommen Timer nur jede Sekunde, darum dort mehr Vorlauf. */
function pump() {
  if (!ctx) return;
  const t = ctx.currentTime, ahead = t + (isHidden() ? 2.5 : 0.25);
  for (const s of songs) {
    const { song } = s, bars = song.chords.length;
    while (s.next < Math.min(ahead, s.until)) {
      const i = s.step % 8, bar = (s.step >> 3) % bars, at = s.next;
      const beat = 60 / song.bpm / (song === SONGS.question ? 1 + 0.08 * tense : 1);
      const d = beat * (i % 2 ? 1 - song.swing : song.swing);
      const late = at < t - 0.02; // nach einer Pause: im Raster weiterzählen statt alles nachzuholen
      s.next += d; s.step++;
      if (!late) try {
        song.play(s.out, i, Math.max(at, t), beat / 2, bar, Math.floor((s.step - 1) / 8 / bars), CH[song.chords[bar]],
          CH[song.chords[(bar + 1) % bars]], song.mel[bar * 8 + i]);
      } catch { /* ein ausgefallener Ton darf nichts anhalten */ }
    }
    if (t > s.until + 2) { s.out.disconnect(); songs.delete(s); }
  }
  if (!songs.size) { clearInterval(timer); timer = 0; }
}

// ---------- Schnittstelle ----------
/** Effekt: stumm vor unlock(), wirft nie. */
const fx = fn => (...args) => { try { const t = now(); if (t !== null) fn(t, ...args); } catch { /* Ton ist nie spielentscheidend */ } };
const PENTA = [65, 67, 69, 72, 74, 77, 79, 81];

export const sound = {
  muted: (() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } })(),
  unlock() {
    try {
      if (!ctx) { unlockedAt = Date.now(); build(); if (ctx && wanted) startSong(wanted); }
      wake();
    } catch { /* ohne Ton weiter */ }
  },
  /** Ist wirklich etwas zu hören? Vor dem ersten Klick sperrt der Browser den Ton. */
  get on() { return ctx?.state === 'running' && !sound.muted; },
  onchange: null,
  toggle() {
    sound.muted = sound.on;
    try { localStorage.setItem(KEY, sound.muted ? '1' : '0'); } catch { /* privater Modus */ }
    try { if (ctx) glide(master.gain, sound.muted ? 0 : 1, ctx.currentTime, 0.05); } catch { /* egal */ }
    if (!sound.muted) sound.unlock();
    sound.onchange?.();
  },
  music(name) {
    name = Object.hasOwn(SONGS, name ?? '') ? name : null;
    if (name === wanted) return;
    wanted = name; // vor unlock() nur gemerkt, startet dann von selbst
    if (name === 'question') tense = 0;
    try { if (ctx) startSong(name); } catch { /* ohne Musik weiter */ }
  },
  tension(x) { tense = clamp(+x || 0, 0, 1); },

  join: fx(t => {
    const m = PENTA[joins++ % PENTA.length];
    tone(fxBus, t, hz(m) * 0.6, 0.1, 0.4, 'sine', { to: hz(m) }); // Plopp
    bell(fxBus, t + 0.07, m + 12, 0.6, 0.3);
  }),
  locked: fx(t => {
    t = nextLock = Math.max(t, nextLock + 0.07); // gleichzeitige Antworten auffächern
    if (t > ctx.currentTime + 1) return;
    const m = [74, 77, 72, 79][locks++ % 4];
    wood(fxBus, t, 640, 0.5);
    vibes(fxBus, t + 0.03, m, 0.05, 0.36);
  }),
  tick: fx(t => {
    ticks = t - lastTick > 2.5 ? 0 : ticks + 1;
    lastTick = t;
    wood(fxBus, t, 1050 * 2 ** (Math.min(ticks, 5) / 12), 0.7);
    tone(fxBus, t, hz(62 + Math.min(ticks, 5)), 0.18, 0.36, 'triangle', { lp: 1200 });
  }),
  takeoff: fx(t => {
    duckMusic(t, 2, 0.5);
    [[0, 70], [0.18, 82], [0.4, 62]].forEach(([dt, f], i) => // drei Maschinen leicht versetzt
      engine(t + dt, 2.4, [f * 0.6, f * 1.1, f * 1.5, f * 1.9, f * 2.2, f * 2.3], [0, 0.7, 0.9, 1, 0.5, 0], [i * 0.5 - 0.5, i * 0.7 - 0.7], 0.15));
    noise(fxBus, t + 0.2, 2.2, 0.12, { a: 1.1, bp: [400, 2200] });
  }),
  drumroll: fx((t, ms) => {
    const d = secs(ms, 2500, 20000), out = ctx.createGain();
    out.connect(fxBus); roll = { out, end: t + d };
    duckMusic(t, d, 0.3);
    for (let x = 0, i = 0; x < d; x += 0.055 + Math.random() * 0.008, i++) {
      const p = x / d;
      noise(out, t + x, 0.075, (0.12 + 0.4 * p * p) * (i % 2 ? 0.8 : 1), { a: 0.003, bp: 1500 + 1100 * p, q: 0.6 });
      if (i % 4 === 0) tone(out, t + x, 82, 0.2, 0.12 + 0.2 * p, 'triangle', { lp: 400 });
    }
    tone(out, t, hz(50), d, 0.09, 'sawtooth', { a: d * 0.95, to: hz(62), lp: 700 });
  }),
  reveal: fx(t => {
    if (roll && roll.end > t) glide(roll.out.gain, 0, t, 0.015); // Wirbel stoppt genau hier
    roll = null;
    duckMusic(t, 1.4);
    kick(fxBus, t, 0.6);
    noise(fxBus, t, 1.3, 0.2, { a: 0.002, hp: [3500, 7000] });
    [53, 60, 65, 69].forEach(m => brass(fxBus, t, m, 0.6, 0.12));
    [77, 81, 84, 89].forEach((m, i) => bell(fxBus, t + i * 0.055, m, 1.2, 0.12));
  }),
  flyby: fx((t, ms) => {
    const d = secs(ms, 2600, 15000), N = 48, h = 0.28;
    const xs = Array.from({ length: N + 1 }, (_, i) => i / N * 2 - 1), edge = x => Math.min(1, (1 - Math.abs(x)) * 6);
    const f = xs.map(x => 150 * (1 - 0.17 * x / Math.hypot(x, h))); // Doppler: hoch heran, tief davon
    const g = xs.map(x => edge(x) * h / Math.hypot(x, h) + 0.12 * edge(x));
    duckMusic(t, d, 0.55);
    engine(t, d, f, g, xs.map(x => x * 0.9), 0.27);
    noise(fxBus, t + d * 0.25, d * 0.6, 0.14, { a: d * 0.25, bp: [1800, 500], q: 0.5 });
  }),
  fanfare: fx((t, exact) => {
    duckMusic(t, exact ? 3.2 : 1.8);
    bell(fxBus, t, 84, 1.4, 0.3); // Reifen klingt
    const run = exact ? [[0, 65], [0.13, 69], [0.26, 72], [0.39, 77], [0.65, 74], [0.78, 79], [0.95, 81]] : [[0, 65], [0.14, 69], [0.28, 72]];
    run.forEach(([dt, m], i) => {
      const end = i === run.length - 1;
      [0, -5, ...(end ? [-9, -12] : [])].forEach(k => brass(fxBus, t + 0.08 + dt, m + k, end ? (exact ? 1.3 : 0.6) : 0.1, 0.14));
    });
    if (!exact) return;
    kick(fxBus, t + 1.03, 0.6);
    noise(fxBus, t + 1.03, 1.8, 0.18, { a: 0.003, hp: 5000 });
    for (let i = 0; i < 12; i++) bell(fxBus, t + 1.1 + i * 0.09, 77 + [0, 4, 7, 12, 16, 19][(i * 5) % 6], 0.6, 0.07);
  }),
  boost: fx(t => {
    noise(fxBus, t, 1.5, 0.5, { a: 0.12, bp: [300, 2400], q: 0.7 });
    tone(fxBus, t, 70, 1.2, 0.4, 'sawtooth', { a: 0.05, to: 210, glide: 0.5, lp: [500, 1600] });
  }),
  crash: fx(t => {
    duckMusic(t, 1.6, 0.3);
    kick(fxBus, t, 0.9); tone(fxBus, t, 95, 0.7, 0.6, 'square', { a: 0.002, to: 32, lp: [900, 160] });
    noise(fxBus, t, 0.9, 0.8, { a: 0.002, lp: [5200, 240] });
    [0, 0.07, 0.16, 0.27].forEach((d, i) => bell(fxBus, t + d, 58 + i * 5, 0.5, 0.2)); // Blech scheppert
    tone(fxBus, t + 0.25, 1250, 1.9, 0.16, 'sine', { a: 0.1, to: 260 }); // Pfeifen beim Absturz
  }),
  thunder: fx(t => {
    noise(fxBus, t, 0.22, 0.7, { a: 0.001, hp: [1800, 700] });
    noise(fxBus, t + 0.04, 1.9, 0.85, { a: 0.02, lp: [900, 70] });
    [0.3, 0.62].forEach(d => noise(fxBus, t + d, 0.9, 0.4, { a: 0.08, lp: [320, 60] }));
  }),
  pop: fx(t => { // Schirm geht auf
    tone(fxBus, t, 220, 0.12, 0.5, 'sine', { to: 640 });
    noise(fxBus, t + 0.12, 0.35, 0.4, { a: 0.01, bp: [700, 260] });
  }),
  climb: fx(t => {
    engine(t, 1.5, [95, 110, 135, 165, 190], [0, 0.8, 1, 0.6, 0], [-0.3, 0.3], 0.18);
    [60, 62, 65, 67, 69, 72, 74, 77].forEach((m, i) => vibes(fxBus, t + 0.1 + i * 0.12, m, 0.05, 0.13));
  }),
  /** Auftakt der Siegerehrung: Pauken und Bläser, die sich aufbauen. */
  overture: fx(t => {
    duckMusic(t, 3, 0.1);
    [[0, 41], [0.55, 41], [1.1, 46], [1.5, 48]].forEach(([d, m], i) => { kick(fxBus, t + d, 0.9); tone(fxBus, t + d, hz(m), 0.9, 0.5, 'triangle', { lp: 300 }); [12, 19, 24, ...(i > 1 ? [28, 31] : [])].forEach(k => brass(fxBus, t + d, m + k, i > 2 ? 1.1 : 0.32, 0.09)); });
    noise(fxBus, t + 1.5, 1.6, 0.16, { a: 0.003, hp: 4500 });
  }),
  /** Kurzer Tusch für Platz 3 und 2. */
  medal: fx((t, place) => {
    const k = place === 2 ? 2 : 0;
    [[0, 65], [0.12, 65], [0.24, 69], [0.42, 72]].forEach(([d, m], i) => [0, -5, -8].forEach(h => brass(fxBus, t + d, m + k + h, i > 2 ? 0.8 : 0.1, 0.12)));
    kick(fxBus, t + 0.42, 0.7); noise(fxBus, t + 0.42, 1.2, 0.14, { a: 0.003, hp: 5000 });
    for (let i = 0; i < 5; i++) bell(fxBus, t + 0.5 + i * 0.07, 77 + k + [0, 4, 7, 12, 16][i], 0.7, 0.09);
  }),
  rocket: fx(t => tone(fxBus, t, 500, 0.65, 0.07, 'sine', { a: 0.05, to: 1900 })),
  burst: fx(t => {
    tone(fxBus, t, 110, 0.35, 0.4, 'sine', { a: 0.002, to: 40 }); noise(fxBus, t, 0.5, 0.3, { a: 0.002, lp: [3800, 300] });
    for (let i = 0; i < 7; i++) noise(fxBus, t + 0.25 + Math.random() * 0.6, 0.03, 0.12, { a: 0.001, hp: 5000 });
  }),
  finale: fx(t => {
    const b = 0.42; // Schlaglänge; F - Bb - C - F
    duckMusic(t, b * 12, 0.15);
    [[0, 65, .4], [.5, 69, .4], [1, 72, .9], [2, 70, .4], [2.5, 74, .4], [3, 77, .9], [4, 76, .6], [4.67, 74, .3], [5, 72, .4], [5.5, 79, .4], [6, 81, 4.5]]
      .forEach(([x, m, n]) => { brass(fxBus, t + x * b, m, n * b, 0.11); tone(fxBus, t + x * b, hz(m + 12), n * b + 0.2, 0.06); });
    [[0, 'F', 2], [2, 'Bb', 2], [4, 'C', 2], [6, 'F', 5]].forEach(([x, c, n]) => {
      bass(fxBus, t + x * b, CH[c][0], n * b, 0.4);
      CH[c][3].forEach(m => brass(fxBus, t + x * b, m, n * b * 0.9, 0.03));
    });
    [0, 1, 2, 3, 4, 5, 5.5, 6].forEach(x => { kick(fxBus, t + x * b, 0.4); brush(fxBus, t + (x + 0.5) * b, 0.1, 0.1, 2500); });
    noise(fxBus, t + 6 * b, 2.6, 0.2, { a: 0.003, hp: 4500 });
    for (let i = 0; i < 20; i++) bell(fxBus, t + 6.3 * b + i * 0.1, 77 + [0, 4, 7, 12, 9, 16][(i * 5) % 6], 0.8, 0.07 * (1 - i / 24));
  }),
  nobody: fx(t => {
    duckMusic(t, 2);
    engine(t, 1.5, [120, 105, 112, 88, 95, 62, 40], [0, 0.9, 0.25, 0.8, 0.15, 0.6, 0], [0, 0], 0.2); // Motor stottert aus
    [69, 67, 64, 60].forEach((m, i) => tone(fxBus, t + 0.25 + i * 0.32, hz(m), i > 2 ? 0.9 : 0.34, 0.24, 'triangle', { a: 0.02, lp: 1300, to: i > 2 ? hz(m - 2) : 0 }));
  }),
};
