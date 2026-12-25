// Zeichnet das Vorschaubild für geteilte Links (public/vorschau.png, 1200 x 630). Aufruf: node tools/vorschau.mjs, braucht Google Chrome.
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
globalThis.document = { documentElement: {}, querySelectorAll: () => [], querySelector: () => null };
const { setLang } = await import('../public/i18n.js'), { logoSvg } = await import('../public/logo.js'), { planeSvg } = await import('../public/art.js');
await setLang('en');
const pilot = { color: 0, skin: 1, hair: 1, hairColor: 1, eyes: 0, face: 1, hat: 2 };
// Der Schriftzug ohne das kleine Flugzeug mit Weihnachtsmütze: Das große im Bild reicht.
const logo = logoSvg().replace(/<g transform="translate\(\d+ -176\) rotate\(-14[\s\S]*?<\/svg><\/g>/, '');
const cloud = (x, y, s, o) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#fff" opacity="${o}"><circle cx="60" cy="60" r="42"/><circle cx="116" cy="42" r="54"/><circle cx="178" cy="62" r="40"/><rect x="24" y="56" width="190" height="46" rx="23"/></g>`;
const font = f => new URL(`../public/fonts/${f}`, import.meta.url).href;
const { readdirSync } = await import('node:fs'), fonts = readdirSync(new URL('../public/fonts/', import.meta.url)).filter(f => /^b612-\d+\.woff2$/.test(f));
const html = `<!doctype html><meta charset="utf-8"><style>${fonts.map(f => `@font-face{font-family:B612;font-weight:${/bold|700/i.test(f) ? 700 : 400};src:url('${font(f)}')}`).join('')}
*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;overflow:hidden;position:relative;font-family:B612,sans-serif;font-weight:700;color:#14213d;background:linear-gradient(#1d58b8,#4c9be8 60%,#a9dcff)}
.bg{position:absolute;inset:0}.logo{position:absolute;left:40px;top:14px;width:660px}h1{position:absolute;left:60px;top:226px;width:1080px;font-size:70px;line-height:1.1;color:#fff;text-shadow:0 4px 0 #14213d66}
.jet{position:absolute;left:330px;top:352px;width:250px;transform:rotate(-7deg)}.jet svg{width:100%;height:auto;display:block}.flag{position:absolute;left:112px;top:414px;background:#fff;border:5px solid #14213d;border-radius:18px;padding:8px 22px;font-size:40px}
.beam{position:absolute;left:940px;top:392px;width:10px;height:150px;background:#ffd23f;border-radius:5px;box-shadow:0 0 50px 16px #ffd23fb0}.aim{position:absolute;left:885px;top:366px;width:120px;height:120px;border-radius:60px;background:#ffd23f;border:6px solid #14213d;display:grid;place-items:center;font-size:78px}
.dots{position:absolute;left:612px;top:432px;width:250px;border-top:10px dotted #fff}p{position:absolute;left:0;right:0;bottom:0;padding:15px 60px 17px;background:#14213d;color:#fff;font-size:31px;text-align:center}</style>
<svg class="bg" viewBox="0 0 1200 630"><circle cx="1050" cy="110" r="66" fill="#ffd23f"/><circle cx="1050" cy="110" r="96" fill="#ffd23f" opacity=".25"/>${cloud(800, 70, 1, .9)}${cloud(20, 480, 1.3, .55)}${cloud(960, 470, 1.2, .55)}${cloud(560, 500, 1, .45)}</svg>
${logo}<h1>How many times does your heart beat in a day?</h1><div class="flag">40,000?</div><div class="jet">${planeSvg(pilot)}</div><div class="dots"></div><div class="beam"></div><div class="aim">?</div>
<p>Guess the number. The closer you are, the higher you fly.</p>`;
const dir = mkdtempSync(join(tmpdir(), 'vorschau-')), page = join(dir, 'v.html');
writeFileSync(page, html);
try { execFileSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--allow-file-access-from-files', '--virtual-time-budget=1500', `--user-data-dir=${join(dir, 'p')}`, '--window-size=1200,630', `--screenshot=${new URL('../public/vorschau.png', import.meta.url).pathname.replaceAll('%20', ' ')}`, 'file://' + page], { stdio: 'ignore', timeout: 40000 }); }
finally { rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }
