import { readdirSync } from 'node:fs';
export const LANGS = readdirSync(new URL('../public/lang/', import.meta.url)).filter(f => f.endsWith('.js')).map(f => f.slice(0, -3));
