// The working boats of the lagoon: vaporetto, varnished water taxi, topa, plus the moored craft that line every canal.
// Bow toward -z, starboard +x, y = 0 on the water line.
import { Geo, MAT, TAU } from '../core/kit.js';
import { Hull } from './model_hull.js';
import { mix, smooth, cushion, packFine } from './model_util.js';
import { GH, FORE, AFT, deck, parts } from './model_gondola.js';
import { buildPerson } from './people.js';
import { meshFrom } from '../render/shaders.js';
import * as THREE from 'three';

function hullOf({ L, B, draft, bow, mid, stern, rake = .9, tb = .86, entry = .42, cb = .74, n = 13 }) {
  const rows = []; for (let i = 0; i < n; i++) { const t = i / (n - 1), z = -L / 2 + L * t, b = B * (t < entry ? Math.sin(Math.PI / 2 * (t / entry) ** .82) : mix(1, tb, smooth(entry + .1, 1, t))); rows.push([z, t < .45 ? mix(mid, bow, ((.45 - t) / .45) ** 2) : mix(mid, stern, ((t - .45) / .55) ** 2), z + rake * (1 - t) ** 6, -draft + (t < .25 ? (bow * .6 + draft) * ((.25 - t) / .25) ** 2.3 : 0), Math.max(.05, b), 0, Math.max(.03, b * cb * Math.min(1, t / .3) ** .7), .045 * B / 2]); }
  return new Hull(rows);
}
const transom = (g, H) => { const a = H.sheer(1, -1), b = H.sheer(1, 1), c = H.chine(1, 1), d = H.chine(1, -1); return g.quad(d, c, b, a); };
const deckAt = (g, H, u0, u1, dy, nu, inset = .02) => g.grid(4, nu, (a, b) => { const u = mix(u0, u1, b), p = H.sheer(u, -1, inset, dy), q = H.sheer(u, 1, inset, dy); return [mix(p[0], q[0], a), p[1] + .035 * (1 - (2 * a - 1) ** 2), p[2]]; }, { flip: true });
/** four-sided cabin with real pillars and recessed glass. h: sill and head heights above y0 */
function cabin(g, { z0, z1, w, y0, y1, sill, head, n = 5, nf = 2, col = 0xf2efe6, wear = .7, mat = MAT.plain, taper = .06, front = true, back = true, t = .07 }) {
  const side = (L, m) => { const wall = () => g.mat(mat, col, { a: wear }); wall(); g.box(L, sill, t, { bevel: .012 }); g.box(L, y1 - y0 - head, t, { y: head, bevel: .012 }); for (let i = 0; i <= m; i++) g.box(i % m ? .07 : .12, head - sill, t, { x: -L / 2 + .06 + (i / m) * (L - .12), y: sill, bevel: .008 }); g.mat(MAT.glass, 0xffffff).quad([-L / 2, sill, -.01], [L / 2, sill, -.01], [L / 2, head, -.01], [-L / 2, head, -.01]); };
  const L = z1 - z0, zc = (z0 + z1) / 2; for (const s of [1, -1]) g.at(s * w / 2, y0, zc, () => { g.push().rotateX(-taper); side(L, n); g.pop(); }, s * Math.PI / 2);
  if (back) g.at(0, y0, z1, () => side(w, nf)); if (front) g.at(0, y0, z0, () => { g.push().rotateX(-taper * 2.5); side(w, nf); g.pop(); }, Math.PI);
}
const person = (g, x, y, z, ry, kind, pose, a, b, lod = 1) => { const p = buildPerson({ pose, kind, lod }), e = (h) => [16, 8, 0].map((q) => Math.round(255 * Math.sqrt(((h >> q & 255) / 255) ** 2.2))); const A = e(a), Bc = e(b); for (let k = 0; k < p.vertexCount; k++) { const t = p.a[k * 4 + 3]; if (t) { const c = t === 1 ? A : Bc; p.c[k * 4] = c[0]; p.c[k * 4 + 1] = c[1]; p.c[k * 4 + 2] = c[2]; p.a[k * 4 + 3] = 0; } } g.at(x, y, z, () => g.add(p), ry); };
const TOPS = [0xf1ece0, 0xb9493a, 0x3e5f86, 0xe3b95c, 0x7d9a85, 0xdedbd2, 0x2f3b4d, 0xd98f7d], LEGS = [0x3b4256, 0xc9b896, 0x57493a, 0x7f8a94, 0x22262e];
const KIND = ['man', 'woman', 'hat', 'elder'];
const wrap = (g, spec, extra) => { const group = new THREE.Group(), m = meshFrom(packFine(g)); group.add(m); return { group, update: extra || (() => {}), ...spec }; };
const once = new Map(), memo = (k, f) => { if (!once.has(k)) once.set(k, f()); return once.get(k); };
const share = (k, f, spec) => { const geo = memo(k, () => meshFrom(packFine(f())).geometry), group = new THREE.Group(), m = meshFrom(new Geo()); m.geometry = geo; group.add(m); return { group, update() {}, ...spec }; };

// ------------------------------------------------------------------------------------------------ vaporetto
export function buildVaporetto(seed = 0) {
  const g = new Geo(), L = 23.6, B = 4.25, H = hullOf({ L, B, draft: .95, bow: 1.95, mid: 1.12, stern: 1.2, rake: 1.6, tb: .82, entry: .30, cb: .8, n: 15 }), D = .98;
  g.mat(MAT.lacquer, 0x15231f, { a: .4 }); H.skin(g, 70, 6, { v0: 0, v1: .62 }); g.mat(MAT.plain, 0xf0eee6, { a: .75 }); H.skin(g, 70, 4, { v0: .62, v1: 1, bottom: false }); transom(g, H);
  g.mat(MAT.plain, 0xe5ae1c, { a: .7 }); for (const s of [1, -1]) H.strake(g, s, .16, [[0, -.05], [.03, -.05], [.03, .05], [0, .05]], { n: 60 }); g.mat(MAT.lacquer, 0x16181a, { a: .2 }); for (const s of [1, -1]) H.strake(g, s, .36, [[0, -.07], [.09, -.05], [.09, .05], [0, .07]], { n: 60 });
  g.mat(MAT.plain, 0x6f7a78, { a: .3 }); deckAt(g, H, .01, .995, -.12, 40);
  const w = 3.55, y1 = 3.18; cabin(g, { z0: -7.2, z1: -1.6, w, y0: D, y1, sill: .82, head: 1.92, n: 5, nf: 3, front: false }); cabin(g, { z0: 1.7, z1: 9.0, w, y0: D, y1, sill: .82, head: 1.92, n: 7, nf: 3 });
  // wheelhouse
  cabin(g, { z0: -9.3, z1: -7.1, w: 2.7, y0: D, y1: 3.42, sill: 1.15, head: 2.2, n: 2, nf: 3, taper: .10 }); g.mat(MAT.plain, 0xf0eee6, { a: .7 }); g.box(3.0, .12, 2.75, { y: 3.42, z: -8.2, bevel: .05 }); g.mat(MAT.metal, 0xd6d9da, { a: .7 }); g.tube([[0, 3.5, -8], [0, 4.6, -7.9]], .035, 6); g.box(.9, .06, .06, { y: 4.1, z: -7.9 }); g.mat(MAT.lamp, 0xfff2d8).sphere(.07, 8, 6, { y: 4.66, z: -7.9 }); g.mat(MAT.lamp, 0xff3322); g.sphere(.07, 8, 6, { x: -1.42, y: 3.2, z: -9.0 }); g.mat(MAT.lamp, 0x33ff66); g.sphere(.07, 8, 6, { x: 1.42, y: 3.2, z: -9.0 });
  // long roof with rounded edge, vents and the yellow destination band
  g.push().translate(0, y1, -7.3); const R = [[-w / 2 - .18, 0], [w / 2 + .18, 0], [w / 2 + .2, .07], [w / 2 + .1, .15], [w / 4, .21], [0, .23], [-w / 4, .21], [-w / 2 - .1, .15], [-w / 2 - .2, .07]]; g.mat(MAT.plain, 0xeceae2, { a: .65 }); g.extrude(R, 17.1, { bevel: .04, crease: .5 }); g.pop(); g.mat(MAT.plain, 0xd9d7ce, { a: .5 }); for (const z of [-5, -3, 3, 5, 7]) g.at(0, y1 + .2, z, () => { g.box(.7, .12, .9, { bevel: .04 }); }); g.mat(MAT.plain, 0xe5ae1c, { a: .7, glow: .10 }); for (const s of [1, -1]) g.box(.03, .20, 16.2, { x: s * (w / 2 + .04), y: y1 - .24, z: 1.2 });
  // open boarding platform: posts, rails, passengers
  g.mat(MAT.metal, 0xdadddd, { a: .6 }); for (const s of [1, -1]) for (const z of [-1.5, .1, 1.6]) g.tube([[s * (w / 2 - .02), D, z], [s * (w / 2 - .02), y1, z]], .035, 7); for (const z of [-1.4, 1.5]) g.tube([[-w / 2, D + 1.05, z], [w / 2, D + 1.05, z]], .025, 6); for (const s of [1, -1]) { const P = []; for (let i = 0; i <= 16; i++) { const p = H.sheer(mix(.012, .17, i / 16), s, .08); P.push([p[0], p[1] + .72, p[2]]); } g.tube(P, .025, 6); for (let i = 0; i <= 16; i += 4) g.tube([[P[i][0], P[i][1] - .75, P[i][2]], P[i]], .02, 5); const Q = []; for (let i = 0; i <= 8; i++) { const p = H.sheer(mix(.89, .995, i / 8), s, .08); Q.push([p[0], p[1] + .8, p[2]]); } g.tube(Q, .025, 6); for (let i = 0; i <= 8; i += 2) g.tube([[Q[i][0], Q[i][1] - .85, Q[i][2]], Q[i]], .02, 5); }
  g.mat(MAT.plain, 0xe2582a, { a: .5 }); for (const [x, z] of [[1, 2.9], [-1, 2.9], [1, -4.4], [-1, -4.4]]) { const c = []; for (let i = 0; i < 18; i++) c.push([x * (w / 2 + .1), D + .42 + Math.sin(i / 18 * TAU) * .27, z + Math.cos(i / 18 * TAU) * .27]); g.tube(c, .055, 7, { closed: true }); }
  let k = seed * 3; const P = [[-1.1, -.9, .4], [-.4, -.4, 2.4], [.6, -.8, -.6], [1.2, .1, 1.5], [.1, .6, 3.6], [-1.2, .8, -1.5], [.9, 1.0, 2.9], [-.5, 9.9, .3], [.7, 10.2, 2.2], [.1, 10.6, 3.1], [-.7, -10.2, -.3], [.4, -10.4, .4]]; for (const [x, z, r] of P) { k++; person(g, x, D + (z < -9 ? .32 : 0), z, r, KIND[k % 4], k % 3 ? 'stand' : 'lean', TOPS[(k * 5) % 8], LEGS[k % 5]); } person(g, .5, D + .1, -7.9, 0, 'man', 'steer', 0x27364e, 0x1f2836);
  return g;
}
export const createVaporetto = (seed = 0) => share('vap' + (seed % 2), () => buildVaporetto(seed % 2), { type: 'vaporetto', length: 23.6, beam: 4.25, draft: .95, max: 3.3 });

// ------------------------------------------------------------------------------------------------ water taxi
export function buildTaxi(seed = 0, crew = true) {
  const g = new Geo(), L = 9.3, B = 2.28, H = hullOf({ L, B, draft: .42, bow: 1.02, mid: .72, stern: .60, rake: 1.15, tb: .88, entry: .44, cb: .78 });
  g.mat(MAT.plain, 0xf0ece0, { a: .85 }); H.skin(g, 56, 4, { v0: 0, v1: .44 }); g.mat(MAT.mahogany, 0xcfa684, { a: 1 }); H.skin(g, 56, 5, { v0: .44, v1: 1, bottom: false }); transom(g, H); g.mat(MAT.metal, 0xe8e6de, { a: .9 }); for (const s of [1, -1]) H.strake(g, s, .05, [[0, -.02], [.035, 0], [0, .02]], { n: 60 });
  g.mat(MAT.mahogany, 0xe0b893, { a: 1 }); deckAt(g, H, .005, .30, .0, 22, .01); g.mat(MAT.plain, 0xf2eee2, { a: .7 }); for (let i = -3; i <= 3; i++) if (i) g.tube([[i * .10, .985, -4.2 + Math.abs(i) * .16], [i * .13, .80, -1.95]], .006, 4, { caps: false });
  g.mat(MAT.oldWood, 0xb08a5c, { a: .6 }); deckAt(g, H, .28, .995, -.52, 20, .06);
  // windscreen, helm, cabin with curtained windows and lacquered roof, open stern lounge
  g.mat(MAT.metal, 0xe8e6de, { a: .9 }); g.tube([[-.88, .78, -1.55], [-.78, 1.30, -1.30], [.78, 1.30, -1.30], [.88, .78, -1.55]], .018, 6); g.mat(MAT.glass, 0xffffff).quad([-.86, .78, -1.54], [.86, .78, -1.54], [.77, 1.29, -1.305], [-.77, 1.29, -1.305]); g.mat(MAT.mahogany, 0xcfa684, { a: 1 }); g.box(1.9, .34, .5, { y: .48, z: -1.45, bevel: .06 });
  cabin(g, { z0: -.25, z1: 2.35, w: 1.84, y0: .22, y1: 1.62, sill: .62, head: 1.17, n: 3, nf: 2, mat: MAT.mahogany, col: 0xcfa684, wear: 1, taper: .10, t: .05 }); g.mat(MAT.plain, 0xf4f0e4, { a: .9 }); g.push().translate(0, 1.60, -.45); g.extrude([[-1.0, 0], [1.0, 0], [1.0, .05], [.8, .10], [0, .15], [-.8, .10], [-1.0, .05]], 3.0, { bevel: .03, crease: .6 }); g.pop(); g.mat(MAT.plain, 0xe5ae1c, { a: .6, glow: .3 }).box(.5, .13, .10, { y: 1.75, z: -.3, bevel: .02 }); g.mat(MAT.lamp, 0xfff0d2); g.sphere(.045, 8, 6, { y: 1.95, z: 1 }); g.mat(MAT.metal, 0xe8e6de, { a: .9 }); g.tube([[0, 1.74, 1], [0, 1.93, 1]], .012, 5);
  g.mat(MAT.cloth, 0xf3ecdb, { a: .9 }); g.at(0, .30, 3.95, () => cushion(g, 1.5, .24, .5, { r: .06 })); for (const s of [1, -1]) g.at(s * .72, .30, 3.2, () => cushion(g, .42, .24, 1.2, { r: .06 })); g.at(0, .55, 4.24, () => { g.push().rotateX(Math.PI / 2 - .2); cushion(g, 1.5, .12, .42, { r: .05 }); g.pop(); });
  g.mat(MAT.cloth, 0xc93a2e, { flex: .5, a: .5 }); g.quad([0, 1.15, 4.6], [0, 1.15, 5.15], [0, 1.45, 5.15], [0, 1.45, 4.6]); g.quad([0, 1.15, 5.15], [0, 1.15, 4.6], [0, 1.45, 4.6], [0, 1.45, 5.15]); g.mat(MAT.metal, 0xe8e6de, { a: .9 }); g.tube([[0, .6, 4.6], [0, 1.5, 4.6]], .012, 5);
  if (crew) { person(g, .38, .22, -.72, 0, 'man', 'steer', 0xf3f1ea, 0x27303f, 0); if (seed % 3) { person(g, -.35, .08, 3.95, .1, 'woman', 'sit', 0xe2d5c0, 0xb86b58, 0); person(g, .32, .08, 3.95, -.2, 'hat', 'sit', 0x6f8fae, 0xd9ccb0, 0); } } return g;
}
export const createTaxi = (seed = 0) => share('taxi' + (seed % 3), () => buildTaxi(seed % 3), { type: 'taxi', length: 9.3, beam: 2.28, draft: .42, max: 4.2 });

// ------------------------------------------------------------------------------------------------ topa
const TOPA = [[0x2c5d73, 0xe9dfc6], [0x3f6b4f, 0xf0e6cd], [0x8c3a2c, 0xeadfc8], [0xd9d2bf, 0x31566d], [0x2d3f52, 0xd9b45c]];
export function buildTopa(seed = 0, { crew = true, lod = 0, cover = false } = {}) {
  const g = new Geo(), L = 7.8, B = 1.95, H = hullOf({ L, B, draft: .26, bow: .98, mid: .50, stern: .56, rake: .7, tb: .80, entry: .50, cb: .66 }), [c, d] = TOPA[seed % 5], n = lod > 1 ? 9 : lod ? 18 : 44;
  g.mat(MAT.paintedWood, c, { a: .55 }); H.skin(g, n, lod ? 2 : 5); transom(g, H); if (lod < 2) { g.mat(MAT.paintedWood, d, { a: .5 }); for (const s of [1, -1]) H.strake(g, s, .07, [[0, -.05], [.045, -.04], [.045, .04], [0, .05]], { n }); H.skin(g, n, lod ? 1 : 3, { inset: .05, inner: true, bottom: false }); g.mat(MAT.oldWood, 0xb7a17e, { a: .7 }); deckAt(g, H, .20, .99, -.44, lod ? 6 : 14, .07); } g.mat(MAT.paintedWood, d, { a: .5 }); deckAt(g, H, .004, .27, .0, lod ? 5 : 14, .01); if (lod < 2) for (const u of [.52, .74]) { const p = H.sheer(u, 1, .05); g.box(p[0] * 2, .045, .26, { y: p[1] - .14, z: p[2], bevel: .01 }); }
  if (cover) { g.mat(MAT.cloth, 0xffffff, { tint: 1, a: .8 }); g.grid(lod ? 4 : 10, lod > 1 ? 4 : lod ? 7 : 18, (a, b) => { const u = mix(.26, .97, b), s = a * 2 - 1, p = H.sheer(u, 1, -.05); return [s * p[0], p[1] + .02 + .24 * (1 - Math.abs(s) ** 1.7) * Math.min(1, b * 6, (1 - b) * 6 + .3) - (Math.abs(s) > .98 ? .12 : 0) + .012 * Math.sin(b * 40) * (1 - s * s), p[2]]; }, { flip: true }); }
  if (lod < 2) { const z = L / 2; g.mat(MAT.lacquer, 0x22262a, { a: .4 }); g.box(.32, .42, .46, { y: .66, z: z + .16, bevel: .08 }); g.box(.14, .75, .18, { y: -.08, z: z + .16, bevel: .03 }); g.mat(MAT.metal, 0x9aa0a2, { a: .3 }); g.tube([[0, .84, z - .06], [.05, .92, z - .65]], .02, 5); }
  if (crew) { person(g, .12, .10, L / 2 - 1.05, -.15, 'elder', 'steer', 0xb9b3a4, 0x3a4657, 0); const R = [[-.35, -.9, .52, .40], [.32, -1.0, .5, .34], [-.05, -.2, .8, .45], [.3, .5, .46, .30]]; if (seed % 5 < 3) for (const [x, z, w, h] of R) { g.mat(MAT.oldWood, [0xc49a62, 0xa97f4d, 0xd6b27c][Math.abs(Math.round(z * 7)) % 3], { a: .5 }); g.box(w, h, w * .8, { x, y: .09, z, bevel: .015 }); } else { g.mat(MAT.cloth, 0x5c7a4b); for (let i = 0; i < 7; i++) g.sphere(.24, 9, 6, { x: Math.sin(i * 2.4) * .4, y: .24, z: -1 + i * .28, sy: .7 }); } } return g;
}
export const createTopa = (seed = 0) => share('topa' + (seed % 5), () => buildTopa(seed), { type: 'topa', length: 7.8, beam: 1.95, draft: .26, max: 2.6 });

// ------------------------------------------------------------------------------------------------ moored craft (instanced; tint 1 = tarpaulin)
export function buildGondolaMoored(lod = 0) {
  const g = new Geo(); if (lod === 0) for (const k of ['hull', 'foredeck', 'afterdeck', 'ferro']) parts[k](g, .22); else { g.mat(MAT.lacquer, 0x0b0b0d, { a: .5 }); GH.skin(g, lod > 1 ? 12 : 34, lod > 1 ? 1 : 3); g.grid(2, lod > 1 ? 10 : 24, (a, b) => deck(mix(-5.05, 5.2, b), a * 2 - 1), { flip: true }); g.mat(MAT.metal, 0xdfe3e6, { a: .8 }); const F = [[-5.30, .30], [-5.44, .75], [-5.50, 1.20], [-5.66, 1.52], [-5.45, 1.62], [-5.24, 1.45], [-5.22, 1.0], [-5.12, .5]]; g.push().rotateY(-Math.PI / 2); g.extrude(F.map(([z, y]) => [z, y]), .03, { z0: -.015 }); g.pop(); }
  g.mat(MAT.cloth, 0xffffff, { tint: 1, a: .8 }); g.grid(lod ? 4 : 12, lod > 1 ? 4 : lod ? 8 : 26, (a, b) => { const z = mix(FORE - .35, AFT + .3, b), s = a * 2 - 1, p = deck(z, s * 1.05), e = Math.min(1, b * 7, (1 - b) * 7); return [p[0], p[1] + .02 + e * (.20 * (1 - Math.abs(s) ** 1.6) + .012 * Math.sin(b * 55 + s * 2)) - (Math.abs(s) > .97 ? .13 : 0), z]; }, { flip: true }); return g;
}
export const buildMotorboatMoored = (lod = 0) => buildTopa(3, { crew: false, lod, cover: true });
export const buildTopaMoored = (lod = 0) => buildTopa(0, { crew: false, lod });
export const buildTaxiMoored = () => buildTaxi(0, false);
export function previewFleet() { const g = new Geo(); g.at(0, 0, -9, () => g.add(buildVaporetto(0)), 1.2); g.at(-6, 0, 1, () => g.add(buildTaxi(1)), 1.0); g.at(4, 0, .5, () => g.add(buildTopa(0)), .9); g.at(-3.5, 0, 6, () => g.add(buildGondolaMoored(0)), 1.2); g.at(7, 0, 5, () => g.add(buildMotorboatMoored(0)), 1.2); for (const [n, f] of [['vap', buildVaporetto], ['taxi', buildTaxi], ['topa', buildTopa]]) console.log(n, f().triangleCount); console.log('moored', [0, 1, 2].map((l) => buildGondolaMoored(l).triangleCount), [0, 1, 2].map((l) => buildMotorboatMoored(l).triangleCount)); return g; }
