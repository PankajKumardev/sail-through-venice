// Loads the game's own world data and logic in Node (workers and WebGL are not needed for navigation).
import { registerHooks } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
registerHooks({ resolve(s, c, n) { return s.endsWith('?worker') ? { url: 'data:text/javascript,export default class{postMessage(){}}', shortCircuit: true } : n(s, c); } });
globalThis.document ||= { baseURI: 'http://local/' }; const real = globalThis.fetch;
globalThis.fetch = async (u) => { const s = String(u); if (!s.startsWith('http://local/')) return real(u); const f = path.join(root, 'public', decodeURIComponent(new URL(s).pathname)); return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response(null, { status: 404 }); };
export const { World } = await import('../src/world/world.js'); export const nav = await import('../src/game/nav.js'); export const { Player, Autopilot } = await import('../src/game/player.js');
export async function world() { const w = new World(); await w.load(); return w; }
