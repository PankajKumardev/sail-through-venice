// Scalzi (1934, a single thin arch of Istrian stone), Accademia (timber arch, 1933) and Costituzione (Calatrava, 2008).
// Same local frame as the Rialto: origin at mid-span on the water line, +x across the canal, +z along it.
import { Geo, MAT } from '../../core/kit.js';
import { balustrade, steps, lampPost, archBand, clean } from './bridges_util.js';
const PALE = 0xe6dfce, range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
const pave = (g, x0, x1, y, w) => g.mat(MAT.paving, 0xb4ab9d).quad([x0, y, w / 2], [x1, y, w / 2], [x1, y, -w / 2], [x0, y, -w / 2]);
/** flights following a deck curve from xa (uphill) outwards to xb on side s */
function flight(deck, inv, s, y0, y1, rise) { const n = Math.round((y0 - y1) / rise), T = []; for (let i = 1; i < n; i++) { const y = y0 - ((y0 - y1) * i) / n; T.push([s * inv(y + (y0 - y1) / n), s * inv(y), y]); } return T; }

// ---------------------------------------------------------------------------------------------- Scalzi
const S = { h: 21.3, y0: .35, C: 6.95, top: 7.95, fl: 2.2, L: 27.6, W: 7.2 }; S.R = (S.h ** 2 / (S.C - S.y0) + (S.C - S.y0)) / 2; S.cy = S.C - S.R;
export const scalziDeck = (x) => { const a = Math.abs(x); return a > S.L ? 1.1 : a < S.fl ? S.top : 1.1 + (S.top - 1.1) * (1 - ((a - S.fl) / (S.L - S.fl)) ** 1.25); };
export const scalziSoffit = (x) => (Math.abs(x) < S.h ? S.cy + Math.sqrt(S.R ** 2 - x * x) : null);
const scalziInv = (y) => S.fl + (S.L - S.fl) * (1 - (y - 1.1) / (S.top - 1.1)) ** .8;
export function buildScalzi(lod = 0) {
  const g = new Geo(), n = lod ? 14 : 44, m = lod ? 16 : 40, hw = S.W / 2, arch = range(-S.h, S.h, n).map((x) => [x, scalziSoffit(x) ?? S.y0]); arch[0][1] = arch[n][1] = S.y0;
  const top = range(S.L, -S.L, m).map((x) => [x, scalziDeck(x) - .22]);
  g.push().translate(0, 0, -hw).mat(MAT.ashlar, 0xdcd3bf, { a: .85 }); g.extrude([[-S.L, -.8], [-S.h, -.8], ...arch, [S.h, -.8], [S.L, -.8], ...top], S.W); g.pop();
  const A = Math.asin(S.h / S.R); for (const s of [1, -1]) { g.push(); if (s < 0) g.rotateY(Math.PI); g.translate(0, 0, hw).mat(MAT.stone, PALE, { a: .8 }); archBand(g, 0, S.cy, S.R, -A, A, lod ? 20 : 61, [[0, 0], [0, .10], [.52, .10], [.58, .15], [.70, .15], [.74, 0]], { joint: lod ? 0 : .012 });
    // moulded string course under the balustrade, and shallow panels in the spandrels
    const P = range(-S.L, S.L, m).map((x) => [x, scalziDeck(x) - .30, 0]); g.mat(MAT.stone, PALE, { a: .7 }); g.sweep([[0, 0], [.10, .03], [.16, .10], [.27, .16], [.27, .26], [0, .28]], P); g.pop(); }
  pave(g, -S.fl, S.fl, S.top, S.W - .5); for (const s of [1, -1]) steps(g, flight(scalziDeck, scalziInv, s, S.top, 1.1, .165), -hw + .3, hw - .3, { yEnd: 1.1, lod });
  for (const s of [1, -1]) balustrade(g, range(-S.L + .3, S.L - .3, lod ? 14 : 40).map((x) => [x, scalziDeck(x) + .02, s * (hw - .16)]), { lod, every: 3.1, pitch: .32, h: 1.02, newel: true, col: PALE });
  for (const s of [1, -1]) for (const t of [1, -1]) g.at(s * (S.L + .5), 1.1, t * (hw - .1), () => lampPost(g, { lod, h: 4.1 }));
  return clean(g);
}

// ---------------------------------------------------------------------------------------------- Accademia
const A = { h: 25.4, y0: .9, C: 7.35, top: 8.75, fl: 2, end: 26.6, ye: 5.15, L: 37.6, W: 6 }; A.R = (A.h ** 2 / (A.C - A.y0) + (A.C - A.y0)) / 2; A.cy = A.C - A.R;
export const accademiaDeck = (x) => { const a = Math.abs(x); if (a > A.L) return 1.1; if (a < A.fl) return A.top; if (a < A.end) return A.ye + (A.top - A.ye) * (1 - ((a - A.fl) / (A.end - A.fl)) ** 1.55); return a < A.end + 1.6 ? A.ye : A.ye + (1.1 - A.ye) * (a - A.end - 1.6) / (A.L - A.end - 1.6); };
export const accademiaSoffit = (x) => (Math.abs(x) < A.h ? A.cy + Math.sqrt(A.R ** 2 - x * x) : null);
export function buildAccademia(lod = 0) {
  const g = new Geo(), hw = A.W / 2, wood = (k = 1) => g.mat(MAT.oldWood, [.150 * k, .100 * k, .062 * k].reduce((c, v) => (c << 8) | Math.round(255 * Math.min(1, v) ** (1 / 2.2)), 0), { a: .9 });
  /** bent beam: polyline [x,y] thickened by d (vertical), w wide, centred on z */
  const beam = (P, d, w, z, up = 0) => { g.push().translate(0, 0, z - w / 2); const o = [...P.map(([x, y]) => [x, y + up - d]), ...P.slice().reverse().map(([x, y]) => [x, y + up])]; g.extrude(o, w, { crease: .3 }); g.pop(); };
  const bar = (a, b, t, w, z) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), nx = -dy / l * t / 2, ny = dx / l * t / 2; g.push().translate(0, 0, z - w / 2); g.extrude([[a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], [b[0] + nx, b[1] + ny], [a[0] + nx, a[1] + ny]], w); g.pop(); };
  const nA = lod ? 14 : 36, arch = range(-A.h, A.h, nA).map((x) => [x, accademiaSoffit(x) ?? A.y0]), deck = range(-A.end, A.end, nA).map((x) => [x, accademiaDeck(x)]);
  for (const z of lod ? [-2.75, 0, 2.75] : [-2.75, -1.0, 1.0, 2.75]) { wood(.95); beam(arch, -.34, .34, z); beam(arch.map(([x, y]) => [x, y + (lod ? .7 : .62)]), -.2, .3, z); wood(.85); beam(deck, .26, .22, z, -.16); }
  // lattice between the arch rib and the deck beam, crossing diagonals as in the original trestles
  const N = lod ? 12 : 26; for (const z of [-2.75, 2.75]) for (let i = 0; i < N; i++) { const xa = -A.h + .5 + (i / N) * (2 * A.h - 1), xb = xa + (2 * A.h - 1) / N, ya = accademiaSoffit(xa) + .3, yb = accademiaSoffit(xb) + .3, ta = accademiaDeck(xa) - .3, tb = accademiaDeck(xb) - .3; wood(1.05); bar([xa, ya], [xa, ta], .17, .2, z); if (ta - ya > .7 || tb - yb > .7) { wood(.9); bar(xa < 0 ? [xa, ta] : [xa, ya], xa < 0 ? [xb, yb] : [xb, tb], .13, .15, z + .05); if (!lod) bar(xa < 0 ? [xa, ya] : [xa, ta], xa < 0 ? [xb, tb] : [xb, yb], .11, .12, z - .06); } }
  if (!lod) { for (let i = 0; i <= 44; i++) { const x = -A.end + .3 + (i / 44) * (2 * A.end - .6); wood(.8); g.box(.18, .24, A.W + 1.1, { x, y: accademiaDeck(x) - .40, bevel: .02 }); } for (let i = 1; i < 24; i++) { const x = -A.h + (i / 24) * 2 * A.h; wood(.75); g.box(.16, .16, 5.6, { x, y: accademiaSoffit(x) + .36 }); if (i % 2) for (const s of [1, -1]) g.tube([[x, accademiaSoffit(x) + .3, -2.6 * s], [x + 2.1, accademiaSoffit(Math.min(A.h - .1, x + 2.1)) + .3, 2.6 * s]], .05, 4, { caps: false }); } }
  // stepped timber deck
  const M = lod ? 26 : 96; for (let i = 0; i < M; i++) { const xa = -A.end + (i / M) * 2 * A.end, xb = xa + (2 * A.end) / M, y = Math.min(accademiaDeck(xa), accademiaDeck(xb)); wood(i % 3 ? 2.0 : 1.75); g.box(xb - xa - (lod ? 0 : .012), .12, A.W, { x: (xa + xb) / 2, y: y - .08, skip: lod ? 'u' : '' }); }
  // rail: heavy posts carried down outside the deck, five rails
  const posts = lod ? 20 : 40; for (const s of [1, -1]) { const z = s * (hw + .12); for (let i = 0; i <= posts; i++) { const x = -A.end + (i / posts) * 2 * A.end, y = accademiaDeck(x); wood(1.15); g.box(.15, 1.75, .15, { x, y: y - .5, z, bevel: lod ? 0 : .015 }); if (!lod) { wood(1); g.push().translate(x, y - .42, z + s * .18).rotateX(s * .5); g.box(.1, .85, .1, { y: 0 }); g.pop(); } } for (const [o, d] of lod ? [[1.2, .15], [.8, .13], [.42, .13]] : [[1.24, .10], [1.0, .12], [.74, .11], [.48, .11], [.22, .11]]) { wood(1.2); beam(deck, d, o > 1.2 ? .22 : .06, z - s * (o > 1.2 ? 0 : .09), o); } }
  // brick and stone abutments with the stairs down to the campi
  for (const s of [1, -1]) { const e = A.end, o = [[A.h - .4, -.8], [A.L, -.8], [A.L, 1.0], [e + 1.6, A.ye - .12], [A.h - .4, A.ye - .12]]; g.push(); if (s < 0) g.rotateY(Math.PI); g.push().translate(0, 0, -hw - .35); g.mat(MAT.brick, 0xf2d9c8, { a: 1 }); g.extrude(o, A.W + .7); g.pop(); g.mat(MAT.stone, PALE, { a: .8 }); g.box(.7, A.y0 + 1.2, A.W + 1.1, { x: A.h - .35, y: -.8, bevel: .05 }); pave(g, e, e + 1.6, A.ye, A.W); const n = 27, T = []; for (let i = 1; i < n; i++) { const L = A.L - e - 1.6; T.push([e + 1.6 + ((i - 1) / (n - 1)) * L, e + 1.6 + (i / (n - 1)) * L, A.ye - ((A.ye - 1.1) * i) / n]); } steps(g, T, -hw + .05, hw - .05, { yEnd: 1.1, lod });
    for (const t of [1, -1]) { const p = [[A.h - .2, A.ye, t * (hw + .15)], [e + 1.6, A.ye, t * (hw + .15)], [A.L, 1.1, t * (hw + .15)]]; g.mat(MAT.brick, 0xf2d9c8, { a: .9 }); g.sweep([[.17, -.1], [.17, .86], [-.17, .86], [-.17, -.1]], p); g.mat(MAT.stone, PALE, { a: .7 }); g.sweep([[.23, .86], [.23, .98], [-.23, .98], [-.23, .86], [.23, .86]], p, { caps: false }); } g.pop(); }
  for (const x of [-15, 15]) for (const s of [1, -1]) g.at(x, accademiaDeck(x) - .1, s * (hw + .12), () => lampPost(g, { lod, h: 4.6 }));
  return clean(g);
}

// ---------------------------------------------------------------------------------------------- Costituzione
const K = { top: 9.35, L: 49, h: 39 }; const kw = (x) => 4.7 - 1.7 * (Math.abs(x) / K.L) ** 2; // half width
export const costituzioneDeck = (x) => { const a = Math.abs(x); return a > K.L ? 1.1 : 1.1 + (K.top - 1.1) * (1 - (a / K.L) ** 1.9); };
export const costituzioneSoffit = (x) => (Math.abs(x) < 40 ? costituzioneDeck(x) - 2.05 + .7 * (Math.abs(x) / K.L) : null);
export function buildCostituzione(lod = 0) {
  const g = new Geo(), n = lod ? 16 : 48, X = range(-K.L, K.L, n), D = costituzioneDeck, XR = range(-K.h - 2, K.h + 2, n), F = (x) => costituzioneDeck(x) - 1.75 + .7 * (Math.abs(x) / K.L); const red = (k = 0) => g.mat(MAT.metal, [0x7c1f18, 0x8f2a20, 0x641712][k], { a: .25 });
  red(1); g.tube(XR.map((x) => [x, F(x), 0]), .30, lod ? 6 : 14); for (const s of [1, -1]) { g.tube(XR.map((x) => [x, F(x) + .55, s * kw(x) * .5]), .16, lod ? 5 : 9); red(0); g.tube(X.map((x) => [x, D(x) - .38, s * (kw(x) - .1)]), .17, lod ? 5 : 9); }
  const m = lod ? 26 : 64; for (let i = 0; i <= m; i++) { const x = -K.h + (i / m) * 2 * K.h, y = D(x), f = F(x); for (const s of [1, -1]) { const w = kw(x); red(i % 2 ? 0 : 2); const P = [[0, f - .2], [w * .5, f + .36], [w - .05, y - .5], [w - .05, y - .2], [0, y - .2]].map(([z, h]) => [z * s, h]); g.push().translate(x, 0, 0).rotateY(-Math.PI / 2); g.extrude(P, .05, { z0: -.025, holes: lod ? [] : [[[s * w * .16, f + .25], [s * w * .5, f + .72], [s * w * .74, y - .46], [s * w * .16, y - .42]]] }); g.pop(); } }
  // stone and glass treads
  const M = lod ? 34 : 110; for (let i = 0; i < M; i++) { const xa = -K.L + (i / M) * 2 * K.L, xb = xa + (2 * K.L) / M, y = Math.max(1.12, Math.min(D(xa), D(xb))), w = Math.min(kw(xa), kw(xb)); g.mat(MAT.stone, 0xe9e4d8, { a: .4 }); g.box(xb - xa, .2, w * 2 - .3, { x: (xa + xb) / 2, y: y - .2 }); if (!lod) for (const s of [1, -1]) { g.mat(MAT.lacquer, 0x9fc4bb, { a: .6, glow: .25 }); g.box(xb - xa - .05, .012, w * .34, { x: (xa + xb) / 2, y: y, z: s * w * .74 }); } }
  for (const s of [1, -1]) { g.mat(MAT.gold, 0xc9a26a, { a: .55, glow: .05 }); g.tube(X.map((x) => [x, D(x) + 1.16, s * (kw(x) - .12)]), .06, lod ? 5 : 9); const q = lod ? 24 : 66; for (let i = 0; i <= q; i++) { const x = -K.L + (i / q) * 2 * K.L; g.mat(MAT.metal, 0xb9b6ac, { a: .7 }); g.box(.035, 1.15, .05, { x, y: D(x), z: s * (kw(x) - .12) }); } g.mat(MAT.metal, 0xb9c9c6, { a: .8 }); if (!lod) for (const h of [.08, .62]) g.tube(X.map((x) => [x, D(x) + h, s * (kw(x) - .12)]), .012, 4, { caps: false }); }
  for (const s of [1, -1]) { g.push(); if (s < 0) g.rotateY(Math.PI); g.push().translate(0, 0, -4.3); g.mat(MAT.ashlar, 0xe2dccd, { a: .8 }); const x0 = 32.5; g.extrude([[x0, -.8], [K.L, -.8], [K.L, .98], ...range(K.L - 1, x0 + 3.4, 8).map((x) => [x, Math.min(D(x) - .32, 4.4)]), [x0, 2.3]], 8.6); g.pop(); g.pop(); }
  return clean(g);
}
