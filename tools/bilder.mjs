// Schreibt public/bilder.html: Nachweis für jedes Foto (Urheber, Lizenz, Fundstelle).
import { writeFileSync } from 'node:fs';
import { questions } from '../questions.js';
const e = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), pics = questions.filter(q => q.img);
writeFileSync(new URL('../public/bilder.html', import.meta.url), `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Schätzflug: Bildnachweise</title><link rel="icon" href="./icon.svg"><link rel="stylesheet" href="./base.css">
<style>body { overflow: auto; background: var(--paper); padding: 24px clamp(16px, 5vw, 64px); } h1 { margin-bottom: .4em; } p { max-width: 65ch; margin-bottom: 1.2em; } ul { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; } li { display: grid; grid-template-columns: 84px 1fr; gap: 12px; align-items: center; font-size: 14px; overflow-wrap: anywhere; } img { width: 84px; height: 64px; object-fit: cover; border-radius: 8px; background: var(--line); } a { color: #1f4fa8; }</style></head>
<body><h1>Bildnachweise</h1><p>Alle Fotos stammen von Wikimedia Commons und sind für das Spiel verkleinert worden. Vielen Dank an alle, die sie frei zur Verfügung stellen.</p>
<ul>${pics.map(q => `<li><img src="./${e(q.img)}" alt="" loading="lazy"><span><a href="${e(q.imgUrl)}">${e(q.pic)}</a><br>${e(q.credit)}${q.licUrl ? ` (<a href="${e(q.licUrl)}">Lizenz</a>)` : ''}</span></li>`).join('\n')}</ul></body></html>
`);
console.log(pics.length, 'Bildnachweise');
