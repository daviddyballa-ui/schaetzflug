// Schreibt supabase/02_questions.sql aus questions.js
import { writeFileSync } from 'node:fs';
import { questions } from '../questions.js';
// Was in keiner anderen Sprache Sinn ergibt, steht in public/lang/en.js nicht drin.
const { questions: en } = await import('../public/lang/en.js');
const deOnly = new Set(questions.filter(q => q.active && (q.de || !en[q.id])).map(q => q.id));
const s = v => `'${String(v).replaceAll("'", "''")}'`;
writeFileSync(new URL('../supabase/02_questions.sql', import.meta.url), `-- Erzeugt mit: npm run seed
insert into schaetzflug.questions (id, ord, cat, q, a, u, i, year, active, de_only) values
${questions.map((q, n) => `(${s(q.id)}, ${n + 1}, ${s(q.cat)}, ${s(q.q)}, ${q.a}, ${s(q.u)}, ${s(q.i)}, ${!!q.year}, ${q.active}, ${deOnly.has(q.id)})`).join(',\n')}
on conflict (id) do update set ord = excluded.ord, cat = excluded.cat, q = excluded.q, a = excluded.a, u = excluded.u, i = excluded.i, year = excluded.year, active = excluded.active, de_only = excluded.de_only;
`);
