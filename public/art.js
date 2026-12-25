// Figuren und Flugzeuge als SVG. Eine Figur ist nur ein Satz Zahlen: {skin, hair, hairColor, eyes, face, hat, color}
// Licht: Der Mond steht oben rechts (kühle Lichtkante), das Dorf strahlt von unten warm zurück.
// Bewusst ohne SVG-Filter: bis zu 20 Flugzeuge bewegen sich gleichzeitig. Volumen kommt aus Verläufen und versetzten Kopien.
const SKIN = ['#ffdcc2', '#f6c49b', '#dfa273', '#c08053', '#915a39', '#68412d'];
const HAIR = ['#2f2730', '#5f3a28', '#9a6231', '#eab54a', '#dd6428', '#a4abb8', '#f1f1ee', '#e4588f'];
const IRIS = ['#7a4a24', '#40261a', '#c07a1c', '#3f9a4d', '#2f9fae', '#2f74d0', '#7d8aa3', '#8a55cf'];
export const PLANES = [
  ['#ff6b35', '#c8431a'], ['#ffd23f', '#d99a00'], ['#37cf8e', '#13915c'], ['#46bdf5', '#1580b8'], ['#ff7fb5', '#d0437f'], ['#a98bff', '#6c4bd6'],
  ['#f04452', '#ac1f30'], ['#eef2f7', '#9fb0c6'], ['#12b5a6', '#0a7a70'], ['#a6dc2c', '#6c9a0c'], ['#5b7cfa', '#2f4cc4'], ['#c98a5a', '#8c5730'],
];
const INK = '#1a1430', MOON = '#dcebff', NIGHT = '#21134a';
export const OPTIONS = { color: PLANES.length, skin: SKIN.length, hair: 9, hairColor: HAIR.length, eyes: IRIS.length, face: 8, hat: 9 };
const HATS = [0, 2, 3, 4, 5, 7, 8]; // Weihnachtsmütze und Geweih gibt es nur, wenn man sie selbst aussucht
export const randomAvatar = () => ({ ...Object.fromEntries(Object.entries(OPTIONS).map(([k, n]) => [k, Math.floor(Math.random() * n)])), hat: HATS[Math.floor(Math.random() * HATS.length)] });

// ---------- Werkzeug ----------
const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
const stops = s => s.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`).join('');
const lin = (id, s, x1 = 0, y1 = 0, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops(s)}</linearGradient>`;
const rad = (id, s, cx = .5, cy = .5, r = .5) => `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops(s)}</radialGradient>`;
const line = (d, c, w, o = 1, x = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${o < 1 ? ` opacity="${o}"` : ''} ${x}/>`;
/** Fläche mit Mondkante: dieselbe Form liegt leicht nach oben rechts versetzt hell darunter. */
const lit = (d, fill, o = .85, dx = 1, dy = -1) => `<path d="${d}" fill="${MOON}" opacity="${o}" transform="translate(${dx} ${dy})"/><path d="${d}" fill="${fill}"/>`;
// Jede Grafik bekommt eigene Verlaufs-Kennungen. So stört keine die andere, auch wenn eine ausgeblendet ist.
let count = 0;
const uid = () => 'f' + (count++).toString(36);

// ---------- Haare ----------
const CURLS = [[-23, -12, 9], [-17, -23, 10], [-5, -30, 10.5], [9, -29, 10.5], [20, -20, 10], [25, -9, 8]];
const curl = ([x, y, r]) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const SIDE = 'M-26 3C-31 -20 -20 -36 2 -36C22 -36 31 -20 26 3C25 -5 22 -11 17 -14C8 -12 -3 -14 -11 -21C-13 -13 -21 -10 -23 -4C-24 -2 -25 0 -26 3Z';
const PULLED = 'M-26 2C-30 -19 -20 -35 0 -35C20 -35 30 -19 26 2C23 -10 14 -18 0 -19C-14 -18 -23 -10 -26 2Z';
// back/front: Formen, dark: Strähnen, shine: Glanz
const hairs = [
  {},
  { front: SIDE, dark: 'M-10 -21C-3 -29 8 -31 18 -26M-5 -18C4 -24 14 -23 21 -16M-24 -6C-26 -15 -22 -24 -15 -28', shine: 'M-1 -32C8 -33 16 -29 20 -23' },
  { front: 'M-25 0C-28 -8 -32 -14 -35 -20C-30 -20 -26 -20 -23 -21C-25 -29 -24 -35 -21 -42C-16 -36 -12 -33 -9 -31C-6 -38 0 -44 7 -48C7 -42 9 -36 12 -32C17 -36 23 -38 29 -39C26 -33 25 -28 26 -23C30 -23 33 -22 37 -20C32 -15 28 -8 25 0C22 -8 17 -13 12 -11C9 -15 6 -17 3 -18C0 -14 -4 -12 -8 -15C-12 -12 -21 -9 -25 0Z', dark: 'M-19 -36C-17 -28 -15 -22 -10 -17M5 -42C2 -33 3 -26 5 -20M25 -35C20 -29 17 -23 15 -15M-30 -18C-26 -16 -23 -13 -21 -9', shine: 'M-14 -29C-11 -27 -10 -25 -9 -22M11 -30C14 -29 17 -28 20 -30' },
  { back: 'M-29 -6C-30 -26 -18 -36 0 -36C18 -36 30 -26 29 -6C29 8 35 17 33 29C31 32 28 31 25 35C23 31 20 33 17 32C20 26 21 20 18 12H-18C-21 20 -20 26 -17 32C-20 33 -23 31 -25 35C-28 31 -31 32 -33 29C-35 17 -29 8 -29 -6Z', front: 'M-26 5C-31 -19 -20 -36 0 -36C20 -36 31 -19 26 5C25 -7 17 -16 3 -25C-6 -15 -23 -12 -26 5Z', dark: 'M3 -25C2 -29 1 -32 0 -35M10 -20C17 -15 22 -9 24 -2M-8 -17C-16 -13 -22 -9 -24 -1M-28 8C-28 17 -29 24 -28 31M28 8C28 17 29 24 28 31', shine: 'M-19 -20C-15 -27 -10 -30 -5 -31M9 -31C15 -29 19 -25 21 -20' },
  { back: 'M-30 -6C-31 -26 -18 -36 0 -36C18 -36 31 -26 30 -6C30 4 32 10 29 18C22 22 14 20 10 19H-10C-14 20 -22 22 -29 18C-32 10 -30 4 -30 -6Z', front: 'M-26 3C-31 -19 -20 -36 0 -36C20 -36 31 -19 26 3L23.5 -10C18 -8.5 14 -8 11 -9C8 -8 3 -8 0 -9C-3 -8 -8 -8 -11 -9C-14 -8 -18 -8.5 -23.5 -10Z', dark: 'M-11 -9C-11 -16 -9 -22 -6 -26M0 -9V-22M11 -9C11 -16 9 -22 6 -26M-27 4C-26 9 -27 13 -26 17M27 4C26 9 27 13 26 17', shine: 'M-20 -19C-10 -25 10 -25 20 -19' },
  { back: 'M-34 0A10 10 0 1 1 -20 -8L20 -8A10 10 0 1 1 34 0A9 9 0 0 1 24 12H-24A9 9 0 0 1 -34 0Z', front: CURLS.map(curl).join('') + 'M-24 -10C-20 -30 20 -30 24 -10C14 -17 -14 -17 -24 -10Z', dark: CURLS.map(([x, y, r]) => `M${x - r * .5} ${y + r * .3}a${r * .55} ${r * .55} 0 1 1 ${r * .9} ${r * .2}`).join(''), shine: CURLS.map(([x, y, r]) => `M${x - r * .1} ${y - r * .72}q${r * .5} 0 ${r * .7} ${r * .5}`).join('') },
  { back: 'M-11 -42A11 11 0 1 1 11 -42A11 11 0 1 1 -11 -42Z', front: PULLED, dark: 'M-24 -6C-22 -18 -12 -28 -3 -33M24 -6C22 -18 12 -28 3 -33M-10 -19C-9 -25 -5 -30 -1 -33M10 -19C9 -25 5 -30 1 -33M-7 -41C-5 -47 4 -48 7 -43M-4 -37C0 -40 4 -40 6 -38', shine: 'M9 -31C15 -29 19 -24 21 -18M1 -50C5 -50 8 -47 9 -44', tie: 'M-7 -33Q0 -30 7 -33' },
  { back: 'M-27 -9C-36 -12 -42 -2 -40.5 10C-40 18 -36 25 -31 28C-30 20 -24 13 -24 3ZM27 -9C36 -12 42 -2 40.5 10C40 18 36 25 31 28C30 20 24 13 24 3Z', front: 'M-26 1C-30 -19 -20 -35 0 -35C20 -35 30 -19 26 1C22 -10 14 -17 0 -26C-14 -17 -22 -10 -26 1Z', dark: 'M0 -26V-34M-7 -21C-14 -17 -21 -11 -24 -4M7 -21C14 -17 21 -11 24 -4M-35 -5C-39 3 -38 14 -34 22M35 -5C39 3 38 14 34 22', shine: 'M8 -30C14 -28 19 -23 21 -18M37 -5C40 -2 41 3 40 8M-32 -6C-36 -4 -38 0 -39 4', tie: 'M-28 -10Q-24 -5 -26 1M28 -10Q24 -5 26 1' },
  { soft: true, back: 'M-25 18C-34 16 -39 8 -36 0C-41 -6 -40 -17 -34 -21C-35 -31 -28 -39 -19 -38C-14 -47 -4 -49 2 -44C10 -49 21 -45 23 -37C32 -37 37 -28 35 -20C41 -15 41 -4 36 1C39 9 34 17 25 18Z', front: 'M-26 3C-29 -14 -27 -33 0 -33C27 -33 29 -14 26 3C25 -1 23 -5 21 -8Q18 -7 16 -11.5Q12 -9.5 9 -13.5Q5 -10.5 1 -14Q-3 -10.5 -7 -13.5Q-11 -9.5 -14 -12Q-17 -7.5 -20 -8.5C-23 -5 -25 -1 -26 3Z', dark: 'M-33 -14q4 -3 6 1M-24 -29q5 -3 7 1M-8 -39q5 -3 7 1M10 -38q5 -2 6 2M25 -26q4 -1 5 3M31 -8q3 0 3 4M-34 3q4 -2 6 2M-14 -25q5 -3 7 1M7 -26q5 -2 6 2M31 9q-3 1 -3 4M-3 -20q4 -2 5 2M-20 -18q4 -2 5 2M16 -18q4 -2 5 2M-3 -31q4 -2 5 2', shine: 'M8 -43C15 -43 19 -40 21 -35M28 -32C31 -30 33 -26 32 -22M37 -14C38 -10 37 -6 35 -3' },
];
const COVER = [1, 2, 5]; // Mützen, unter denen Dutt, Stacheln und Afro sonst durchstechen
function hairFor(av) {
  const h = hairs[av.hair];
  if (!COVER.includes(av.hat)) return h;
  if (av.hair === 2) return { front: 'M-26 5C-32 0 -33 -5 -35 -9L-27 -12L-24 -24H24L27 -12L35 -9C33 -5 32 0 26 5L23 -8L16 -10L11 -6L4 -11L-3 -6L-10 -11L-17 -7L-23 -9Z' };
  if (av.hair === 5) return { ...h, front: CURLS.filter(c => c[1] > -24).map(curl).join('') + 'M-24 -10C-20 -24 20 -24 24 -10C14 -14 -14 -14 -24 -10Z', dark: '', shine: '' };
  if (av.hair === 6) return { front: PULLED, dark: h.dark.split('M-7 -41')[0] };
  if (av.hair === 8) return { soft: true, back: 'M-25 18C-34 17 -40 9 -37 1C-42 -6 -38 -16 -30 -17H30C38 -16 42 -6 37 1C40 9 34 17 25 18Z', front: h.front, dark: 'M-34 -6q4 -3 6 1M31 -8q3 0 3 4M-34 5q4 -2 6 2M31 9q-3 1 -3 4', shine: 'M35 -13C38 -10 38 -6 36 -3' };
  return h;
}

// ---------- Gesicht ----------
const HEAD = 'M0 -29C17 -29 25.5 -18 25.5 -3C25.5 6 24 13 19 19C14 25 7 28 0 28C-7 28 -14 25 -19 19C-24 13 -25.5 6 -25.5 -3C-25.5 -18 -17 -29 0 -29Z';
const eye = (x, u, s) => {
  const m = x < 0 ? -1 : 1; // Wimpern zeigen nach außen, der Blick geht in Flugrichtung
  return `<g transform="translate(${x} .5)"><ellipse rx="6.3" ry="6.9" fill="#fff"/><path d="M-6.2 -1.5C-5 -8.6 5 -8.6 6.2 -1.5C3 -4 -3 -4 -6.2 -1.5Z" fill="#8fa2cf" opacity=".5"/>
    <circle cx=".9" cy=".6" r="4.8" fill="url(#${u}i)"/><circle cx=".9" cy=".6" r="2.7" fill="#130b1c"/><circle cx="2.8" cy="-1.6" r="1.8" fill="#fff"/><circle cx="-1.1" cy="2.9" r=".9" fill="#fff" opacity=".85"/>
    <path class="lid" d="M-7.2 -9H7.2V${m < 0 ? -.5 : -3.5}Q0 -1.2 -7.2 ${m < 0 ? -3.5 : -.5}Z" fill="${s}" opacity="0"/>
    ${line(m < 0 ? 'M-8 -2.6C-5.6 -8.6 4.4 -8.8 6.2 -3' : 'M-6.2 -3C-4.4 -8.8 5.6 -8.6 8 -2.6', INK, 2.1)}</g>`;
};
const brow = (m, c, up = 0) => `<g class="brow ${m < 0 ? 'l' : 'r'}">${line(m < 0 ? `M-15 ${-9.5 - up}Q-10 ${-13.5 - up} -4.5 ${-11 - up}` : `M15 ${-9.5 - up}Q10 ${-13.5 - up} 4.5 ${-11 - up}`, c, 2.7)}</g>`;
function faceG(n, u, skin, skinIdx, hair) {
  const dark = skinIdx > 3, deep = mix(skin, '#4a1030', dark ? .55 : .3), lip = dark ? '#d58a78' : '#c4545a', cut = dark ? '#2a0d12' : '#6b2230';
  const b = mix(hair, '#2a1420', hair === HAIR[6] || hair === HAIR[5] ? .3 : dark ? .55 : .35);
  const eyes = eye(-9.6, u, `url(#${u}l)`) + eye(9.6, u, `url(#${u}l)`), brows = brow(-1, b) + brow(1, b);
  const nose = `<ellipse cx=".3" cy="8.6" rx="4" ry="3" fill="${deep}" opacity=".55"/><ellipse cy="7.6" rx="3.9" ry="3.1" fill="${mix(skin, '#ff7a5c', .22)}"/><ellipse cx="1.3" cy="6.5" rx="1.3" ry=".9" fill="#fff" opacity=".65"/>`;
  // Dunkle Haut bekommt hellere Lippen, sonst verschwindet der Mund auf 60 Pixeln.
  const smile = (dark ? line('M-8 13.5Q0 20.5 8 13.5', lip, 4.4) : '') + line('M-8 13.5Q0 20 8 13.5', cut, 2.4) + line('M-9.6 12.6Q-8.4 13 -8 14.2M9.6 12.6Q8.4 13 8 14.2', cut, 1.6, .7);
  const open = `<path d="M-10.5 12Q0 14.5 10.5 12Q10 24 0 24Q-10 24 -10.5 12Z" fill="#5b1022" stroke="${lip}" stroke-width="1.3"/><path d="M-9.3 12.7Q0 14.9 9.3 12.7L8.8 16Q0 17.8 -8.8 16Z" fill="#fff"/><path d="M-6.5 21.5Q0 16.8 6.5 21.5Q3.5 23.6 0 23.6Q-3.5 23.6 -6.5 21.5Z" fill="#ff7d86"/>`;
  const plain = eyes + brows + nose;
  return [
    plain + smile,
    plain + open,
    plain + smile + `<g fill="#bfe3ff" fill-opacity=".16" stroke="#2c2350" stroke-width="2.3"><circle cx="-10" cy=".8" r="9"/><circle cx="10" cy=".8" r="9"/><path d="M-1.6 -.8Q0 -2 1.6 -.8M-19 -.8L-24.5 -2.5M19 -.8L24.5 -2.5" fill="none"/></g>` + line('M-14.5 -4Q-11.5 -7 -8 -6.2M5.5 -4Q8.5 -7 12 -6.2', '#fff', 1.7, .8),
    brow(-1, b, 1.5) + brow(1, b, 1.5) + nose + smile + `<path d="M-21 -6.5Q-10 -9 0 -5.8Q10 -9 21 -6.5Q22.5 7.5 11 8.5Q3 8.5 1.2 -.5Q0 -2 -1.2 -.5Q-3 8.5 -11 8.5Q-22.5 7.5 -21 -6.5Z" fill="url(#${u}g)" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><path d="M-17 -5L-11 -5.6L-15.5 5Q-18.5 2 -17 -5ZM5 -5L9.5 -5.6L6 3Q4 .5 5 -5Z" fill="#fff" opacity=".5"/>` + line('M-21 -5L-25 -4M21 -5L25 -4', INK, 2.4),
    eye(-9.6, u, `url(#${u}l)`) + brow(-1, b, 1.5) + brow(1, b, -1) + line('M3.5 2.5Q9.5 -4.5 15.5 1.5M15.5 1.5L17.5 -.5', INK, 2.6) + nose + open + '<path d="M-.5 18.5Q4 17 8 18.5L7.8 23.5Q7 28.5 3.3 28.2Q-.3 28 -.4 23.5Z" fill="#ff7d86"/>' + line('M3.7 19.5V24', '#d9475a', 1.2, .8),
    plain + smile + `<g fill="${mix(skin, '#8a2f12', dark ? .75 : .5)}">${[[-19, 7], [-15, 9.5], [-20, 11.5], [-12.5, 6.8], [19, 7], [15, 9.5], [20, 11.5], [12.5, 6.8]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.25"/>`).join('')}</g>`,
    lit('M-26 -1C-23 8 -17 9.5 -11 9.5C-6 9 -3 11.5 0 11.5C3 11.5 6 9 11 9.5C17 9.5 23 8 26 -1C29 13 26 24 18 29C14 31 13 34 8 33C5 32 3 35.5 0 35.5C-3 35.5 -5 32 -8 33C-13 34 -14 31 -18 29C-26 24 -29 13 -26 -1Z', `url(#${u}h)`, .7) + line('M-19 13C-19 19 -16 24 -13 27M-9 24C-8 27 -7 29 -5 31M9 24C8 27 7 29 5 31M19 13C19 19 16 24 13 27', mix(hair, NIGHT, .4), 1.4, .45) + plain + '<path d="M-7.5 15.5Q0 17.5 7.5 15.5Q7 23 0 23Q-7 23 -7.5 15.5Z" fill="#5b1022"/><path d="M-6.7 16Q0 17.7 6.7 16L6.3 18.5Q0 20 -6.3 18.5Z" fill="#fff"/>',
    plain + line('M-4.5 20.5Q0 23 4.5 20.5', dark ? lip : cut, 2.4) + lit('M0 11.5C-3 9 -8 9 -11.5 12.5C-14.5 15.5 -18.5 15 -20 10.5C-22.5 17.5 -16.5 21 -10.5 19.5C-5.5 18.8 -2.5 17.5 0 15.5C2.5 17.5 5.5 18.8 10.5 19.5C16.5 21 22.5 17.5 20 10.5C18.5 15 14.5 15.5 11.5 12.5C8 9 3 9 0 11.5Z', `url(#${u}h)`, .7, .6, -.7) + line('M-3 13C-7 12.5 -9 14 -12 16.5M3 13C7 12.5 9 14 12 16.5', mix(hair, NIGHT, .45), 1.1, .5),
  ][n];
}

// ---------- Mützen und Co.: [Verläufe, Bild] ----------
const PETALS = [0, 72, 144, 216, 288];
const hats = [
  () => ['', ''],
  u => [lin(u + 'k', [[0, '#ff5a5f'], [.55, '#d8242f'], [1, '#8e1230']]) + lin(u + 'q', [[0, '#fff'], [.5, '#eef2fb'], [1, '#a9b7dc']]),
    lit('M-27 -17C-26 -38 -10 -51 8 -49.5C25 -48 34 -37 36 -20C32 -27 29 -31 24 -30.5C27 -26 27.5 -21 27 -17Z', `url(#${u}k)`) + line('M24 -30.5C19 -35 12 -37 5 -36M29 -35C24 -40 17 -42 11 -42M-18 -24C-16 -33 -10 -39 -4 -42', '#7d0f2a', 1.8, .45) + line('M2 -46C12 -46 21 -43 27 -38', '#ffb3a8', 2.4, .55)
    + line('M-25 -14.5Q0 -20 25 -14.5', '#8d9cc7', 11.5) + line('M-25 -15.8Q0 -21.3 25 -15.8', '#e4eaf8', 11) + line('M-26 -18Q0 -24 26 -18', '#fff', 7, 1, 'stroke-dasharray="0 6.6"') + `<circle cx="33.5" cy="-13" r="8" fill="#8d9cc7"/><circle cx="33.8" cy="-14.5" r="7.8" fill="url(#${u}q)"/>` + line('M30.5 -19Q34.5 -21.5 38.5 -18', '#fff', 2.4)],
  u => [lin(u + 'k', [[0, '#b87a48'], [.5, '#8a5430'], [1, '#4f2a1c']]) + lin(u + 'q', [[0, '#eafaff'], [.45, '#6fb8ea'], [1, '#ff9a5c']], 0, 0, .7, 1),
    lit('M-28 10C-33 -20 -22 -37 0 -37C22 -37 33 -20 28 10C27 15 21 14 20.5 9C21 0 24 -8 20 -12.5C8 -16.5 -8 -16.5 -20 -12.5C-24 -8 -21 0 -20.5 9C-21 14 -27 15 -28 10Z', `url(#${u}k)`) + line('M-20 -13.5C-8 -17.5 8 -17.5 20 -13.5M-22 9C-22.5 0 -25 -8 -21 -13M22 9C22.5 0 25 -8 21 -13', '#f3dcb8', 3) + line('M0 -36V-18M-15 -32C-18 -27 -19 -22 -19 -17M15 -32C18 -27 19 -22 19 -17', '#f0c896', 1, .6, 'stroke-dasharray="2 2.2"') + line('M-27 -21Q0 -31 27 -21', '#3a1f1a', 5.5) + line('M-26 -23Q0 -33 26 -23', '#a86d44', 1.2, .7)
    + `<g fill="url(#${u}q)" stroke="#d9b15f" stroke-width="2.6"><ellipse cx="-10.5" cy="-25" rx="9.2" ry="7.6"/><ellipse cx="10.5" cy="-25" rx="9.2" ry="7.6"/></g>` + line('M-1.5 -26.5Q0 -28 1.5 -26.5', '#8a6424', 3) + line('M-16 -27.5Q-13.5 -30.5 -9.5 -30.3M5 -27.5Q7.5 -30.5 11.5 -30.3', '#fff', 2, .95) + line('M-7 -21L-4.5 -24.5M14 -21L16.5 -24.5', '#fff', 1.4, .6)],
  u => [lin(u + 'k', [[0, '#fff0a0'], [.35, '#ffcf3a'], [.7, '#e89a12'], [1, '#a85a10']]) + rad(u + 'q', [[0, '#ff9aa0'], [.5, '#ec2f49'], [1, '#8a0f33']], .6, .3, .8),
    '<path d="M-20 -26Q0 -34 20 -26L19 -18H-19Z" fill="#7b1734"/>' + lit('M-23 -14L-28 -42L-14.5 -29L0 -51L14.5 -29L28 -42L23 -14Q0 -20 -23 -14Z', `url(#${u}k)`) + '<path d="M0 -51L14.5 -29L28 -42L23 -14Q12 -17 0 -17Z" fill="#fff" opacity=".18"/>' + line('M-23 -15.5Q0 -21.5 23 -15.5', '#a85a10', 5) + line('M-23 -17Q0 -23 23 -17', '#ffe27a', 3) + line('M-21 -19.5Q0 -26 21 -19.5', '#fff6c8', 1.4, .9)
    + `<circle cx="-28" cy="-43" r="3.6" fill="#ffe27a"/><circle cy="-52" r="4.3" fill="#ffe27a"/><circle cx="28" cy="-43" r="3.6" fill="#ffe27a"/><g fill="#fff"><circle cx="1.3" cy="-53.3" r="1.3"/><circle cx="29" cy="-44" r="1.1"/><circle cx="-27" cy="-44" r="1.1"/></g><circle cy="-31" r="4.6" fill="url(#${u}q)"/><ellipse cx="-13.5" cy="-24.5" rx="2.6" ry="3" fill="#46bdf5"/><ellipse cx="13.5" cy="-24.5" rx="2.6" ry="3" fill="#46bdf5"/><circle cx="1.5" cy="-32.6" r="1.3" fill="#fff"/>`],
  u => [lin(u + 'k', [[0, '#3148c9'], [.45, '#5b7cfa'], [.75, '#9db4ff'], [1, '#5069e0']], 0, .3, 1, .5) + rad(u + 'q', [[0, '#ffd3e6'], [.6, '#ff7fb5'], [1, '#c93f80']], .6, .3, .8),
    '<ellipse cx="2" cy="-22" rx="19" ry="4" fill="#1a1430" opacity=".28"/>' + lit('M-17 -22L4 -60L22 -23Q2 -30 -17 -22Z', `url(#${u}k)`) + '<path d="M-10.3 -34L11 -39.5L14.5 -32.5L-14 -26.5ZM-3 -47.5L6.5 -55L9.5 -48.5L-6 -42.5Z" fill="#ffd23f"/><path d="M5 -38L11 -39.5L14.5 -32.5L7 -31ZM4 -53L6.5 -55L9.5 -48.5L6 -47.5Z" fill="#fff3b0"/><g fill="#ff7fb5"><circle cx="-7" cy="-24.5" r="2"/><circle cx="4" cy="-27" r="2"/><circle cx="14" cy="-26" r="2"/></g>' + line('M4 -60L-4 -66M4 -60L4 -68M4 -60L12 -65M4 -60L13 -58M4 -60L-5 -59', '#ffb3d3', 2.6) + `<circle cx="4" cy="-60" r="5.5" fill="url(#${u}q)"/>`],
  u => [lin(u + 'k', [[0, '#4fe0cf'], [.5, '#14ab9d'], [1, '#07605f']]) + rad(u + 'q', [[0, '#fff'], [.6, '#e6ecf8'], [1, '#9dacd4']], .6, .3, .8),
    `<circle cx="1" cy="-46" r="9.5" fill="${MOON}"/><circle cy="-45" r="9.5" fill="url(#${u}q)"/>` + line('M-9 -45A9 9 0 0 1 9 -45', '#fff', 4, 1, 'stroke-dasharray="0 4.2"') + line('M-5 -43q2 2 4 0M2 -40q2 2 4 -1M1 -47q2 2 4 0', '#9dacd4', 1.2, .8)
    + lit('M-27 -15C-28 -33 -17 -42 0 -42C17 -42 28 -33 27 -15Z', `url(#${u}k)`) + line('M-18 -18C-19 -27 -14 -35 -7 -40M-9 -19C-10 -28 -7 -35 -3 -40M0 -19V-40M9 -19C10 -28 7 -35 3 -40M18 -18C19 -27 14 -35 7 -40', '#075755', 1.7, .5) + line('M-13 -19C-14 -28 -10 -35 -5 -40M4.5 -19C5 -28 4 -35 2 -40M13 -19C14 -28 10 -35 5 -40', '#a8fff2', 1.2, .4)
    + line('M-25 -14.5Q0 -20 25 -14.5', '#064a4c', 11) + line('M-25 -16Q0 -21.5 25 -16', '#eef3fc', 10.5) + '<path d="M-24 -16Q0 -21.5 24 -16" fill="none" stroke="#8fb5c9" stroke-width="9.5" opacity=".6" stroke-dasharray="1.3 3.6"/>' + line('M-24 -19.5Q0 -25 24 -19.5', '#fff', 1.6, .9)],
  u => [lin(u + 'k', [[0, '#d99a62'], [.6, '#8a5432'], [1, '#54301f']]) + rad(u + 'q', [[0, '#ffc0a8'], [.35, '#ff4a48'], [1, '#b20f2c']], .62, .3, .75) + rad(u + 'z', [[0, '#ff5a4a', .75], [1, '#ff5a4a', 0]]),
    line('M-13 -27C-16 -40 -20 -47 -28 -55M-18 -42C-25 -41 -30 -43 -35 -47M-15 -34C-20 -33 -24 -34 -28 -36M13 -27C16 -40 20 -47 28 -55M18 -42C25 -41 30 -43 35 -47M15 -34C20 -33 24 -34 28 -36', '#4c2a1c', 6.4) + line('M-13 -28C-16 -40 -20 -47 -28 -55.5M-18 -42.5C-25 -41.5 -30 -43.5 -35 -47.5M13 -28C16 -40 20 -47 28 -55.5M18 -42.5C25 -41.5 30 -43.5 35 -47.5M-15 -34.5C-20 -33.5 -24 -34.5 -28 -36.5M15 -34.5C20 -33.5 24 -34.5 28 -36.5', '#a9693f', 4.6) + line('M15 -33C17.5 -41 22 -48 28.5 -56M-11.5 -33C-14 -41 -18 -48 -26.5 -55', '#f2c08c', 1.5, .8)
    + `<path d="M-23 -22C-33 -30 -40 -27 -41 -21C-38 -16 -30 -14 -24 -17ZM23 -22C33 -30 40 -27 41 -21C38 -16 30 -14 24 -17Z" fill="url(#${u}k)"/><path d="M-26 -20C-32 -25 -36 -24 -38 -21C-35 -18 -31 -17 -26 -18ZM26 -20C32 -25 36 -24 38 -21C35 -18 31 -17 26 -18Z" fill="#ffb7a5"/>` + line('M-24 -17Q0 -39 24 -17', '#8e1230', 6.5) + line('M-24 -18.2Q0 -40 24 -18.2', '#ef3540', 5) + line('M2 -29.5Q13 -28 21 -21', '#ffb3a8', 1.7, .8)
    + `<circle cy="7" r="13" fill="url(#${u}z)"/><circle cy="7" r="6" fill="url(#${u}q)"/><ellipse cx="2" cy="4.7" rx="1.9" ry="1.4" fill="#fff"/>`],
  u => [lin(u + 'k', [[0, '#ff8a86'], [.45, '#ee3547'], [1, '#8b1030']]),
    line('M-27 -1C-32 -29 -18 -41 0 -41C18 -41 32 -29 27 -1', '#120c26', 7) + line('M-27 -1C-32 -29 -18 -41 0 -41C18 -41 32 -29 27 -1', '#46406e', 4) + line('M5 -41.5C16 -40.5 25 -34 27.5 -22', MOON, 1.8, .85) + line('M-14 -38.5Q0 -43.5 14 -38.5', '#ee3547', 6.5) + line('M-10 -41Q0 -44 10 -41', '#ffb3a8', 1.4, .8)
    + `<rect x="-27" y="-9" width="6.5" height="21" rx="3.2" fill="#120c26"/><rect x="20.5" y="-9" width="6.5" height="21" rx="3.2" fill="#120c26"/><rect x="-36" y="-11" width="12.5" height="25" rx="6.2" fill="url(#${u}k)"/><rect x="24.5" y="-12" width="12.5" height="25" rx="6.2" fill="${MOON}"/><rect x="23.5" y="-11" width="12.5" height="25" rx="6.2" fill="url(#${u}k)"/>` + line('M-32.5 -6V3M32 -6V3', '#fff', 2.2, .7)],
  u => [rad(u + 'k', [[0, '#ff4f97'], [.55, '#ff8cc0'], [1, '#ffd0e6']]) + rad(u + 'q', [[0, '#fff3a8'], [.6, '#ffc928'], [1, '#d98a0a']], .6, .35, .7),
    `<g transform="translate(17 -25)"><path d="M-9 6C-19 5 -23 11 -25 17C-16 19 -9 15 -5 9Z" fill="#2ea36b"/>${line('M-8 8C-13 9 -18 12 -22 15.5', '#0f6b45', 1.2, .8)}<g fill="#a92a68" opacity=".5" transform="translate(-.8 1.6)">${PETALS.map(a => `<ellipse cy="-9" rx="7" ry="8" transform="rotate(${a})"/>`).join('')}</g><g fill="url(#${u}k)">${PETALS.map(a => `<ellipse cy="-9" rx="6.7" ry="7.8" transform="rotate(${a})"/>`).join('')}</g>${line('M0 -5V-12M4.7 -1.5L11.5 -3.7M2.9 4L7 9.7M-2.9 4L-7 9.7M-4.7 -1.5L-11.5 -3.7', '#d63a80', 1.2, .6)}<circle r="5.6" fill="url(#${u}q)"/><circle cx="1.5" cy="-1.8" r="1.4" fill="#fff" opacity=".9"/></g>`],
];

/** Kopf um den Nullpunkt, etwa 60 breit und 90 hoch. */
export function headG(av) {
  const u = uid(), s = SKIN[av.skin], hc = HAIR[av.hairColor], h = hairFor(av), [hatDefs, hat] = hats[av.hat](u);
  const hi = mix(hc, '#ffe9c9', .3), lo = mix(mix(hc, '#8a2f2a', .3), NIGHT, .28), iris = IRIS[av.eyes ?? 0];
  return `<g class="head"><defs>${rad(u + 's', [[0, mix(s, '#fff4df', .5)], [.45, s], [.8, mix(s, '#b2436a', .17)], [1, mix(s, NIGHT, .36)]], .62, .32, .78)}${lin(u + 'l', [[0, mix(s, '#a83a5c', .2)], [1, s]])}
    <linearGradient id="${u}h" gradientUnits="userSpaceOnUse" x1="14" y1="-46" x2="-12" y2="34">${stops([[0, hi], [.35, hc], [1, lo]])}</linearGradient>${lin(u + 'b', [[0, mix(lo, NIGHT, .06)], [1, mix(lo, NIGHT, .26)]])}${rad(u + 'i', [[0, mix(iris, '#ffffff', .1)], [.55, iris], [1, mix(iris, '#0c0618', .55)]], .5, .8, .75)}
    ${rad(u + 'c', [[0, '#ff4f5e', .5], [1, '#ff4f5e', 0]])}${av.face === 3 ? lin(u + 'g', [[0, '#1b1642'], [.5, '#4a3b8f'], [.8, '#e8638a'], [1, '#ffb35c']]) : ''}${hatDefs}</defs>
    ${h.back ? lit(h.back, `url(#${u}${h.soft ? 'h' : 'b'})`, .7) : ''}
    <circle cx="-25.5" cy="4" r="6" fill="${mix(s, NIGHT, .22)}"/><circle cx="26.3" cy="3.4" r="6" fill="${MOON}" opacity=".9"/><circle cx="25.5" cy="4" r="6" fill="${s}"/>${line('M-27.5 1.5Q-24 3.5 -26 7M27.5 1.5Q24 3.5 26 7', mix(s, '#8a1f3c', .45), 1.5, .8)}
    <path d="${HEAD}" fill="url(#${u}s)"/><path d="M25.5 -3C25.5 6 24 13 19 19C16 22.6 12 25.5 7.5 27C15 22 21.5 13 22 -1Q23 -8 24 -11Q25.5 -7 25.5 -3Z" fill="${MOON}" opacity=".7"/><path d="M-25 3C-24 13 -19 21 -12 25C-7 28 0 28 4 27.6C-8 26 -19 17 -22 5Z" fill="#ff9a62" opacity=".4"/>
    <ellipse cx="-16.5" cy="11.5" rx="7" ry="5.5" fill="url(#${u}c)"/><ellipse cx="16.5" cy="11.5" rx="7" ry="5.5" fill="url(#${u}c)"/>
    ${h.front ? `<path d="${h.front}" fill="${mix(s, '#40102e', .6)}" opacity=".3" transform="translate(-.5 2.6)"/>${lit(h.front, `url(#${u}h)`, h.soft ? 0 : .85)}` : line('M7 -23Q14 -20 17 -14', '#fff', 3.6, .6)}
    ${h.dark ? line(h.dark, lo, 1.5, .55) : ''}${h.shine ? line(h.shine, mix(hc, '#ffffff', .72), 2.6, .65) : ''}${h.tie ? line(h.tie, '#ef3540', 4) : ''}
    ${faceG(av.face, u, s, av.skin, hc)}${COVER.includes(av.hat) ? '<path d="M-24 -10Q0 -16 24 -10L23 -6Q0 -12 -23 -6Z" fill="#40102e" opacity=".28"/>' : ''}${hat}</g>`;
}
export const headSvg = (av, cls = '') => `<svg class="${cls}" viewBox="-42 -68 84 104" aria-hidden="true">${headG(av)}</svg>`;

// Schal in Kontrastfarbe: Rot geht auf roten, orangen und rosa Flugzeugen unter.
const scarfColors = av => ([0, 4, 6].includes(av.color) ? ['#ffe9c2', '#3aa7a0'] : ['#ee3d49', '#ffd9b8']);

// ---------- Flugzeug ----------
const BODY = 'M9 76C8 70 14 67.5 22 68.5C48 72 70 76 88 77C93 89 108 93 123 93C139 93 152 88 157 74C168 67 184 63 200 64C212 65 217 78 217 93C217 110 211 121 196 124.5C160 132 104 129 70 117C40 107 14 94 9 76Z';
const FIN = 'M19 76C13 61 8 50 7 41C6 33 10 29 18 29H27C34 29 38 32 42 39C49 53 59 67 75 77Z';
const WING = 'M166 100C172 100 173 105 169 109.5L148 131C144 135.5 137 138 129 138H82C70 138 66 131.5 72 125.5L91 107.5C96 102.5 101 100 108 100Z';
const TAIL = 'M50 81C55 81.5 55.5 85 52 88L41 96C37 99 33 100.5 27 100.5H9C1 100.5 -1 96 4 92L15 84C18.5 81.5 22 80.5 27 80.5Z';

/** Propellerflugzeug mit offenem Cockpit, Nase rechts bei x=236 von 240. */
export function planeSvg(av, cls = '') {
  const u = uid(), [c, d] = PLANES[av.color], deep = mix(d, NIGHT, .5), hi = mix(c, '#ffffff', .5), white = av.color === 7;
  const trim = white ? '#e8505b' : '#fff8ea', trimLo = white ? '#a82c49' : mix('#c3b6dc', d, .25), [s1, s2] = scarfColors(av), s3 = mix(s1, NIGHT, .4);
  return `<svg class="plane ${cls}" viewBox="0 0 240 150" aria-hidden="true"><defs>
    ${lin(u + 'f', [[0, hi], [.2, c], [.55, mix(c, d, .55)], [.82, deep], [1, mix(deep, '#ff9a5c', .42)]])}${lin(u + 'v', [[0, deep], [.45, d], [1, mix(c, '#ffffff', .12)]], 0, .8, 1, .1)}${lin(u + 'w', [[0, mix(d, NIGHT, .2)], [.5, c], [1, hi]], .1, 1, .8, 0)}
    ${lin(u + 't', [[0, trim], [.5, trim], [1, trimLo]])}${lin(u + 'y', [[0, '#fff'], [.18, '#c9d3ea'], [.45, '#727da6'], [.7, '#39406b'], [1, '#c98a72']])}${lin(u + 'o', [[0, '#fff3b0'], [.35, '#ffcf3a'], [.75, '#d27d10'], [1, '#8a4a16']])}
    ${lin(u + 'x', [[0, '#fff', .85], [.4, '#9fd6ff', .42], [1, '#d8f0ff', .25]], 1, 0, 0, 1)}${rad(u + 'd', [[0, '#fff', .05], [.7, '#dfeaff', .2], [.93, '#fff', .42], [1, '#fff', 0]])}${lin(u + 'j', [[0, '#8f5a38'], [1, '#3d2020']])}${lin(u + 'r', [[0, s1], [1, s3]])}</defs>
    <path d="M110 82L134 61C138 57.5 143 56 150 56H179C187 56 188 61 183 66L166 82Z" fill="${deep}"/>${line('M139 58.5Q144 56.7 150 56.7H179', MOON, 1.6, .75)}
    <path d="M22 73L34 63H56L48 75Z" fill="${deep}"/>
    ${lit(FIN, `url(#${u}v)`)}<path d="M10 53L49 51.5L54.5 59.5L13 61.5Z" fill="url(#${u}t)" opacity=".95"/>${line('M22 30C21 45 24 62 30 76', NIGHT, 1.3, .4)}${line('M17 33.5H26C31 33.5 34 35 37 40', '#fff', 2.6, .55)}
    <path d="M85 78C90 65 152 63 159 75C152 92 141 95 123 95C106 95 92 91 85 78Z" fill="#170f2c"/>${line('M88 76C97 68.5 149 66.5 156 73', '#6b4029', 4)}
    <g class="pilot" transform="translate(122 52) scale(.92)">
      ${lit('M-27 46C-28 31 -18 25 0 25C18 25 28 31 27 46Z', `url(#${u}j)`, .8)}
      <g class="scarf"><path d="M-11 25C-24 17 -36 26 -47 20C-55 16 -62 19 -69 25C-60 26 -59 32 -65 39C-51 40 -41 34 -30 38C-21 41 -14 39 -10 36Z" fill="url(#${u}r)"/>${line('M-55 19.5C-52 26 -54 33 -57 38M-49 21C-46 27 -47 33 -50 37.5M-33 23.5C-31 29 -31 33 -33 37', s2, 3, .9)}${line('M-14 25C-25 19.5 -35 27.5 -45 23', '#fff', 1.6, .4)}</g>
      ${line('M-17 28Q0 38 17 28', s3, 13)}${line('M-17 27Q0 37 17 27', s1, 11)}${line('M-9 27.5L-11 36M3 29L2.5 38M14 25.5L17 33', s2, 3, .9)}<path d="M-21 24Q0 41 21 24Q12 35 0 35Q-12 35 -21 24Z" fill="${NIGHT}" opacity=".4"/>${headG(av)}
    </g>
    <circle cx="164" cy="135" r="8.5" fill="#110b22"/><circle cx="164" cy="135" r="3.5" fill="#4c5480"/>${line('M172 122L164 135', '#3b426c', 4)}
    ${lit(BODY, `url(#${u}f)`, .9, .8, -1.3)}
    <path d="M13 83.5C40 97 88 106.5 130 106.5C165 106.5 196 102 216.8 95.5C216.5 101 215.5 106 214 110C194 116.5 164 119.5 130 119.5C84 119 42 107 21 93C18 90 15 87 13 83.5Z" fill="url(#${u}t)"/>
    ${line('M20 73C44 76 66 80 84 81.5', '#fff', 3, .6)}${line('M163 76C172 71.5 180 70 187 69.5', '#fff', 3.4, .7)}${line('M170 82C176 79.5 180 79 184 79', '#fff', 1.6, .4)}
    ${line('M80 79C76 92 76 106 82 119M171 70C176 86 176 108 171 128M44 73C40 82 41 95 46 106', NIGHT, 1.1, .3)}${line('M76.5 82C73.5 93 73.5 105 78 116M167.5 74C172 88 172 108 168 127', NIGHT, 1.5, .4, 'stroke-dasharray="0 4.4"')}
    <g transform="translate(6 1)"><circle cx="61" cy="93" r="10.5" fill="${deep}"/><circle cx="61" cy="93" r="9" fill="${trim}"/><path d="M61 85.5L63.3 90.3L68.5 90.9L64.7 94.5L65.7 99.7L61 97.1L56.3 99.7L57.3 94.5L53.5 90.9L58.7 90.3Z" fill="${white ? '#ffffff' : d}"/></g>
    ${line('M88 78.5C94 91 108 95 123 95C140 95 152 89 157.5 75', '#3a1f1a', 5.5)}${line('M88 77.5C94 90 108 94 123 94C140 94 152 88 157.5 74', '#9a6240', 3.6)}${line('M93 83.5C100 91 112 92.6 123 92.6C134 92.6 146 90 152 82.5', '#e8b98a', 1.1, .7)}
    <path d="M152 80C152 64 161 52 175 47.5C179 55 178 66 173 72Z" fill="url(#${u}x)"/>${line('M152 80C152 64 161 52 175 47.5', '#fff', 2.4, .95)}${line('M175 47.5C179 55 178 66 173 72', '#aebbdc', 1.6, .9)}<path d="M160 71C161 63 165 57 170.5 53.5L173 57C168 60 165 65 164 69.5Z" fill="#fff" opacity=".55"/>
    <path d="M180 65C192 61.5 204 62.5 210 65C217 71 219 82 219 93C219 106 216 117 210 122C202 126.5 190 127.5 180 127C187 108 187 84 180 65Z" fill="url(#${u}f)"/><path d="M185 111C197 110 208 108 218 104.5C217 112 214 119 210 122C202 126.5 190 127.5 180 127C182.5 122 184 117 185 111Z" fill="${deep}" opacity=".35"/>
    ${line('M181 65.5C188 84 188 108 181 127', NIGHT, 1.6, .5)}${line('M190 67.5C196 66.5 202 66.8 206 68.5', '#fff', 4, .8)}${line('M187 71C191 85 191 107 187 122', '#fff', 1.7, .6, 'stroke-dasharray="0 5"')}
    ${line('M184 119C180 124 174 125 168 125', '#241b3c', 7)}${line('M184 117.8C180 122.5 174 123.5 168 123.5', '#8f99c0', 2.4)}<ellipse cx="166.5" cy="125" rx="2" ry="3.4" fill="#0d0818"/>
    <ellipse cx="211" cy="93" rx="8.5" ry="29.5" fill="url(#${u}y)"/><ellipse cx="212" cy="93" rx="6.4" ry="25" fill="#120b22"/>${line('M212 72V80M212 106V114M208 84L210 88M208 102L210 98', '#565f8e', 3.4)}
    ${line('M181 124L178 137', '#241b3c', 5.5)}${line('M182 124L179.2 134', '#9aa5cb', 1.6)}<circle cx="178" cy="138" r="10.5" fill="#171029"/>${line('M171 131A10 10 0 0 1 185 131', MOON, 1.8, .75)}<circle cx="178" cy="138" r="5.3" fill="url(#${u}y)"/><circle cx="178" cy="138" r="1.8" fill="#2a2347"/><path d="M165.5 137C165.5 127 171 124.5 179 124.5C187 124.5 192 130 191.5 136C186 130 172 130 165.5 137Z" fill="url(#${u}w)"/>
    <path d="M86 103L168 104L146 121L88 119Z" fill="${NIGHT}" opacity=".32"/><path d="${WING}" fill="${deep}" transform="translate(-.5 4.2)"/>${lit(WING, `url(#${u}w)`, .95, 1, -1)}
    <path d="M84.5 113.7L163.5 115L155.5 123.3L75.5 122.2Z" fill="url(#${u}t)"/>${line('M112 103H164C168 103 168.5 105 166.5 107.5', '#fff', 2.4, .75)}${line('M92 109L87 135M116 101L108 137', NIGHT, 1, .28)}${line('M95 110.5L147 111.3', NIGHT, 1.3, .3, 'stroke-dasharray="0 5"')}
    ${line('M112 121L124 98M136 122L144 98', '#2a2347', 4)}${line('M112.6 119.5L124.3 97.5M136.6 120.5L144.3 97.5', '#c9d3ea', 1.7)}
    <path d="${TAIL}" fill="${deep}" transform="translate(0 3)"/>${lit(TAIL, `url(#${u}w)`, .9)}${line('M22 83.5H48', '#fff', 1.8, .6)}
    <ellipse cx="229" cy="93" rx="7.5" ry="41" fill="url(#${u}d)"/>${line('M233.5 62C236 74 236.5 84 236.5 93', '#fff', 1.6, .55)}
    <g class="prop"><path d="M229 93C224.5 84 224 66 227 55C228.5 51 231.5 51.5 232.5 56C234.5 68 233 84 229 93Z" fill="#8f5a34"/><path d="M229 93C233.5 102 234 120 231 131C229.5 135 226.5 134.5 225.5 130C223.5 118 225 102 229 93Z" fill="#6d3f28"/><path d="M226.7 58C228 51.5 231.7 51.5 232.7 58ZM225.4 128C226.5 134.5 230.2 134.5 231.2 128Z" fill="#ffd23f"/>${line('M230.5 62C231.8 71 231.3 80 229.7 87', '#ffe0b8', 1.3, .8)}</g>
    <path d="M214 82C225 81.5 236.5 86.5 236.5 93C236.5 99.5 225 104.5 214 104C210.5 98 210.5 88 214 82Z" fill="url(#${u}o)"/>${line('M217 86.5C223 86.5 229 88 232 90.5', '#fff', 2.3, .9)}
  </svg>`;
}

// ---------- Ganze Figur ----------
/** Stehende Figur fürs Treppchen, Sohlen bei y=158. Mit cls 'cheer' sind beide Arme oben. */
export function figureSvg(av, cls = '') {
  const u = uid(), [c, d] = PLANES[av.color], deep = mix(d, NIGHT, .5), hi = mix(c, '#ffffff', .45), [s1, s2] = scarfColors(av), s3 = mix(s1, NIGHT, .4), cheer = /\bcheer\b/.test(cls);
  // Arme als dicke runde Striche: Ärmel, Lichtkante, Bündchen, Handschuh. m = -1 links, 1 rechts.
  const arm = m => {
    const p = cheer ? `M${22 * m} 46C${36 * m} 44 ${43 * m} 28 ${47 * m} 10` : `M${22 * m} 45C${33 * m} 52 ${38 * m} 66 ${37 * m} 82`;
    const [x, y, a] = cheer ? [48.5 * m, 0, 12 * m] : [36.5 * m, 91, 180 - 4 * m];
    return `<g class="arm${m < 0 ? 'L' : 'R'}" style="transform-origin:${22 * m}px 45px">${line(p, MOON, 16.5, .8, 'transform="translate(1 -1)"')}${line(p, deep, 16.5)}${line(p, m < 0 ? d : c, 14)}${line(p, hi, 3.5, .6, `transform="translate(${m < 0 ? 1 : 3} -2.5)"`)}
      <g transform="translate(${x} ${y}) rotate(${a})">${lit('M-7.5 5C-9.5 -3 -7 -10.5 0 -10.5C7 -10.5 9.5 -3 7.5 5Z', `url(#${u}j)`)}<ellipse cx="${-8 * m * (cheer ? 1 : -1)}" cy="-1" rx="3.6" ry="5.4" transform="rotate(${-24 * m * (cheer ? 1 : -1)} ${-8 * m * (cheer ? 1 : -1)} -1)" fill="#7a4a30"/><rect x="-9" y="3" width="18" height="7.5" rx="3.7" fill="#b9a68f"/><rect x="-9" y="2" width="18" height="7" rx="3.5" fill="#fff3dc"/></g></g>`;
  };
  const leg = m => `${line(`M${11.5 * m} 98L${12.5 * m} 128`, '#1b1740', 20)}${line(`M${11.5 * m} 98L${12.5 * m} 126`, '#343a78', 17)}${line(`M${11.5 * m + 5} 104L${12.5 * m + 5} 122`, '#8b98d8', 2, .6)}
    <g transform="translate(${13 * m} 0)">${lit(`M-10 126H10C11 136 11 141 ${m > 0 ? 17 : 11} 146C${m > 0 ? 21 : 13} 150 ${m > 0 ? 20 : 12} 156 ${m > 0 ? 17 : 10} 156H${m > 0 ? -10 : -17}C${m > 0 ? -12 : -20} 156 ${m > 0 ? -13 : -21} 150 ${m > 0 ? -11 : -17} 146C-11 141 -11 136 -10 126Z`, `url(#${u}j)`)}<path d="M${m > 0 ? -12 : -20} 152H${m > 0 ? 20 : 12}V155Q${m > 0 ? 20 : 12} 158 ${m > 0 ? 17 : 9} 158H${m > 0 ? -9 : -17}Q${m > 0 ? -12 : -20} 158 ${m > 0 ? -12 : -20} 155Z" fill="#1a1024"/><rect x="-12" y="122" width="24" height="9" rx="4.5" fill="#b9a68f"/><rect x="-12" y="121" width="24" height="8.5" rx="4.2" fill="#fff3dc"/>${line('M3 135Q8 143 12 146', '#e8b98a', 2, .7)}</g>`;
  return `<svg class="figure ${cls}" viewBox="-60 -72 120 232" aria-hidden="true"><defs>
    ${lin(u + 'f', [[0, hi], [.3, c], [.7, d], [1, deep]], .8, 0, .25, 1)}${lin(u + 'j', [[0, '#a86d44'], [.5, '#7a4a30'], [1, '#3d2020']])}${lin(u + 'r', [[0, s1], [1, s3]])}${rad(u + 'g', [[0, '#0d0a26', .55], [1, '#0d0a26', 0]])}</defs>
    <ellipse cy="157" rx="42" ry="5" fill="url(#${u}g)"/>${leg(-1)}${leg(1)}${cheer ? '' : arm(-1) + arm(1)}
    ${lit('M-18 34C-27 36 -31 44 -31 54L-29 98C-29 104 -25 106 -20 106H20C25 106 29 104 29 98L31 54C31 44 27 36 18 34Z', `url(#${u}f)`, .9, 1.2, -1)}
    ${line('M0 48V94', deep, 3)}${line('M1 48V94', '#ffe9a8', 1.5, .9, 'stroke-dasharray="1.5 2.5"')}${line('M-24 74Q-17 77 -10 74M10 74Q17 77 24 74', deep, 2.4, .7)}${line('M25 48C27 60 26 76 25 88', '#fff', 3, .45)}
    ${line('M-26 101Q0 105 26 101', '#b9a68f', 10)}${line('M-26 99.5Q0 103.5 26 99.5', '#fff3dc', 9)}${line('M-26 98Q0 102 26 98', '#fff', 4, .9, 'stroke-dasharray="0 5"')}
    <circle cx="-16" cy="62" r="6.5" fill="${deep}"/><circle cx="-16" cy="61.5" r="5.6" fill="#ffd23f"/>${line('M-20 61.5H-12M-16 58.5V65', '#a85a10', 1.8)}
    ${cheer ? arm(-1) + arm(1) : ''}
    ${line('M-19 34Q0 46 19 34', '#b9a68f', 14)}${line('M-19 33Q0 45 19 33', '#fff3dc', 12.5)}
    <path d="M6 36L18 34C21 46 20 58 23 68L10 71C8 60 7 48 6 36Z" fill="url(#${u}r)"/>${line('M9 53L20 51M10 60L21 58', s2, 3, .9)}${line('M12 70L12.5 74M16.5 69L17 73M21 68L21.8 72', s1, 2)}
    ${line('M-17 31Q0 42 17 31', s3, 12)}${line('M-17 30Q0 41 17 30', s1, 10.5)}${line('M-9 31L-10 39M5 32.5L5 40', s2, 3, .9)}<path d="M-20 25Q0 42 20 25Q12 36 0 36Q-12 36 -20 25Z" fill="${NIGHT}" opacity=".4"/>
    ${headG(av)}</svg>`;
}
