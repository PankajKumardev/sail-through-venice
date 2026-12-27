// Campanile di San Marco (98.6 m) with Sansovino's Loggetta at its foot, and the two granite columns of the Piazzetta.
import { Geo, MAT, TAU, archOutline } from '../../core/kit.js';
import * as K from './mon_common.js';
const { stone, stucco, face, wall, rect, sh } = K, PI = Math.PI, G0 = 1.1;

const brick = (g) => g.mat(MAT.brick, 0xffe2d2);
const redMarble = (g) => g.mat(MAT.stone, 0xb9705c, { a: .3 });

export function buildCampanile(L = 0) {
  const g = new Geo(), W = 12.2, h = W / 2, y = (v) => v + G0;
  // stepped base
  stone(g, .6); for (const [w, a, b] of [[14.0, 0, .35], [13.5, .35, .7], [13.1, .7, 1.25]]) g.box(w, b - a, w, { y: y(a), bevel: L ? 0 : .05, skip: 'u' });
  // brick shaft with lesene: core slightly recessed, strips proud, joined by round blind arches under the belfry
  brick(g).box(W - .7, 49.6, W - .7, { y: y(1.2), skip: 'ut' });
  const lw = 1.45, m = 3, mw = .95, gap = (W - 2 * lw - m * mw) / 4;
  for (let k = 0; k < 4; k++) face(g, k * PI / 2, h, () => {
    brick(g); const top = 50.2, holes = [], O = [[-h, y(1.2)]]; // one panel whose lower edge carries the channels
    for (let c = 0; c < 4; c++) { const x0 = -h + lw + c * (gap + mw), x1 = x0 + gap, r = gap / 2, s = L ? 3 : 8; O.push([x0, y(1.2)]); for (let i = 0; i <= s; i++) { const t = PI - PI * i / s; O.push([x0 + r + Math.cos(t) * r, y(47.6) + Math.sin(t) * r]); } O.push([x1, y(1.2)]); }
    O.push([h, y(1.2)], [h, y(top)], [-h, y(top)]); wall(g, O, holes, .36);
    if (!L) for (let c = 0; c < 4; c++) { const x0 = -h + lw + c * (gap + mw) + gap / 2; stone(g, .5); g.push().translate(x0, y(47.6), -.02); K.archBand(g, gap - .02, 0, .22, .1, { seg: 8, legs: false }); g.pop(); }
    if (k !== 1) for (let i = 0; i < 8; i++) { const x0 = -h + lw + (k === 0 ? 1 : 2) * (gap + mw) + gap / 2, o = sh(archOutline(.5, .85, 4), x0, y(6 + i * 5.2)); g.push().translate(0, 0, -.35); K.glazing(g, o, .06, { L: 1 }); if (!L) { stone(g, .5); K.archBand(g, .5, .85, .16, .12, { x: x0, y: y(6 + i * 5.2), seg: 4 }); } g.pop(); }
  });
  // white crown of the shaft
  stone(g, .45); g.sweep(K.entablature(.55, 1.5, L), K.rectPath(W, W, y(50)), { closed: true }); if (!L) for (let k = 0; k < 4; k++) face(g, k * PI / 2, h, () => K.dentils(g, -h, h, y(50.92), .16, { step: .62, w: .26, h: .3, d: .3 }));
  g.box(W - .1, 3.2, W - .1, { y: y(51.4), skip: 'ut' }); g.sweep(K.cornice(.75, .95, L), K.rectPath(W - .1, W - .1, y(54.4)), { closed: true });
  if (!L) for (let k = 0; k < 4; k++) face(g, k * PI / 2, h - .05, () => { for (let i = 0; i < 5; i++) { g.push().translate((i - 2) * 2.25, y(51.9), 0); g.extrude(rect(-.95, 0, .95, 2.1), .08, { holes: [rect(-.78, .17, .78, 1.93)], back: false }); g.pop(); } K.dentils(g, -h, h, y(54.62), .26, { step: .5, w: .2, h: .2, d: .3 }); });
  // belfry: four arches a side on slender columns
  const b = 11.7, hb = b / 2, py = y(55.4), aw = 1.72, pt = 2.24, hs = 4.1;
  for (let k = 0; k < 4; k++) face(g, k * PI / 2, hb, () => {
    stone(g, .38); const o = archOutline(aw, hs, L ? 5 : 11), H = []; for (let i = 0; i < 4; i++) H.push(sh(o, (i - 1.5) * pt, py + 1.05)); wall(g, rect(-hb, py, hb, y(63.2)), H, .8);
    for (let i = 0; i < 4; i++) { const x = (i - 1.5) * pt; if (!L) { K.archBand(g, aw, hs, .24, .14, { x, y: py + 1.05, seg: 11, bevel: .03 }); g.box(.34, .55, .3, { x, y: py + 1.05 + hs + aw / 2 - .06, z: .1, skip: 'b' }); K.balustrade(g, x - aw / 2, x + aw / 2, py + 1.05, -.4, .95, 0, { post: 0, step: .34, t: .2 }); } }
    for (let i = 0; i < 5; i++) g.at((i - 2) * pt, py + .95, .22, () => { (i % 2 ? redMarble : stone)(g, .4); K.column(g, hs + .15, .2, L, { seg: L ? 5 : 11, cap: 'simple' }); }); stone(g, .4); for (const s of [-1, 1]) K.pilaster(g, 1.0, 7.6, .3, L, { cap: 'plain', x: s * (hb - .52), y: py + .1 }); g.box(b, .95, .5, { y: py, z: .15, skip: 'bu' }); });
  g.push(); K.dark(g).box(b - 1.7, .1, b - 1.7, { y: py + .9 }); g.box(b - 1.7, .1, b - 1.7, { y: y(62.8) }); g.box(1.2, 7, b - 2, { y: py + .9 }); g.box(b - 2, 7, 1.2, { y: py + .9 }); g.pop();
  if (!L) { K.bronze(g); for (const [x, z] of [[-3, 3], [3, 3], [3, -3], [-3, -3]]) g.at(x, py + 2.6, z, () => g.lathe([[1.0, 0], [.86, .3], [.66, 1.1], [.5, 1.5], [0, 1.65]], 14)); }
  stone(g, .45); g.sweep(K.entablature(.9, 1.75, L), K.rectPath(b, b, y(63.1)), { closed: true }); g.box(b + .6, .2, b + .6, { y: y(64.7) }); if (!L) for (let k = 0; k < 4; k++) face(g, k * PI / 2, hb, () => K.dentils(g, -hb, hb, y(64.18), .3, { step: .62, w: .28, h: .3, d: .42 }));
  // arcaded parapet and the attic cube with its reliefs
  for (let k = 0; k < 4; k++) face(g, k * PI / 2, hb - .12, () => K.balustrade(g, -hb + .12, hb - .12, y(64.85), 0, 1.35, L, { posts: 3, post: .55, step: .4 }));
  const c = 10.3, hc = c / 2, c0 = y(64.8), c1 = y(73.3); stone(g, .4).box(c, c1 - c0, c, { y: c0, skip: 'ut' });
  for (let k = 0; k < 4; k++) face(g, k * PI / 2, hc, () => { brick(g).box(c - 2.0, 5.1, .06, { y: y(67.1), z: .03, skip: 'b' }); stone(g, .4); g.push().translate(0, 0, 0); g.extrude(rect(-hc + .7, y(66.8), hc - .7, y(72.5)), .2, { holes: [rect(-hc + 1.05, y(67.15), hc - 1.05, y(72.15))], bevel: L ? 0 : .05, back: false }); g.pop(); for (const s of [-1, 1]) g.box(.62, c1 - c0, .16, { x: s * (hc - .31), y: c0, z: .06, skip: 'btu' });
    if (k % 2 === 0) g.at(.25, y(67.75), .2, () => { g.scale(1.42, 1.42, .75); K.lion(g, L, 'stone'); }); else { g.at(0, y(67.6), .22, () => { g.scale(1.5, 1.5, .9); K.statue(g, 60 + k, L, { staff: true, crown: true }); }); if (!L) for (const s of [-1, 1]) g.at(s * 1.55, y(67.6), .3, () => { g.scale(s * .8, .8, .5); K.lion(g, 0, 'stone', { wings: false, book: false }); }); } });
  g.sweep(K.entablature(.7, 1.3, L), K.rectPath(c, c, y(73.2)), { closed: true }); if (!L) for (let k = 0; k < 4; k++) face(g, k * PI / 2, hc, () => K.dentils(g, -hc, hc, y(74.0), .22, { step: .55, w: .24, h: .24, d: .34 }));
  // copper spire with stone arrises
  const s0 = 5.15, y0 = y(74.45), y1 = y(94.2), t1 = .32; g.mat(MAT.copper, 0xffffff); const sl = Math.hypot(y1 - y0, s0);
  for (let k = 0; k < 4; k++) face(g, k * PI / 2, 0, () => { g.quad([-s0, y0, s0], [s0, y0, s0], [t1, y1, t1], [-t1, y1, t1], [[-s0, 0], [s0, 0], [t1, sl], [-t1, sl]]);
    if (!L) { for (let i = 1; i < 9; i++) { const t = i / 9.4, r = s0 + (t1 - s0) * t; g.box(r * 2 - .5, .06, .08, { y: y0 + (y1 - y0) * t, z: r + .02, skip: 'b' }); } for (const x of [-.5, -.17, .17, .5]) g.tube([[x * s0 * 1.0, y0, s0 + .02], [x * (s0 + (t1 - s0) * .86), y0 + (y1 - y0) * .86, s0 + (t1 - s0) * .86 + .02]], .05, 4, { caps: false });
      for (const [t, w] of [[.12, .5], [.42, .42], [.68, .34]]) { const r = s0 + (t1 - s0) * t; g.push().translate(0, y0 + (y1 - y0) * t, r); K.dark(g).box(w, w * 1.5, .16, { z: -.05 }); stone(g, .5); K.archBand(g, w, w * 1.1, .14, .28, { seg: 5 }); g.pop(); } }
    g.push(); stone(g, .5); g.tube([[s0 - .02, y0, s0 - .02], [t1, y1, t1]], (t) => .34 - .2 * t, L ? 4 : 6); g.pop(); });
  stone(g, .5); g.box(s0 * 2 + .5, .35, s0 * 2 + .5, { y: y0 - .1, bevel: L ? 0 : .08 }); g.lathe([[.55, y(93.9)], [.7, y(94.2)], [.7, y(94.5)], [.45, y(94.7)], [.3, y(95)], [0, y(95.05)]], L ? 6 : 14); K.gold(g); g.sphere(.36, L ? 6 : 12, L ? 4 : 8, { y: y(95.2) });
  g.at(0, y(95.45), 0, () => { g.scale(1.22); K.statue(g, 7, L, { wings: true, raise: .9, metal: 'gold' }); }, 1.2);
  // Loggetta del Sansovino on the east side
  face(g, PI / 2, h + .35, () => loggetta(g, L), .1);
  return g;
}

function loggetta(g, L) {
  const X = 7.3, D = 6.0, F = 1.9, CT = 6.9, AT = 7.9, TP = 10.6; stone(g, .5); g.box(X * 2 + .8, F - G0, D + 1.6, { y: G0, z: D / 2 + .5, skip: 'ub', bevel: L ? 0 : .05 }); for (const [w, y, d] of [[4.4, 0, 1.0], [4.0, .27, .65], [3.6, .54, .3]]) g.box(w, .27, d + .3, { y: G0 + y, z: D + 1.3 + d / 2, skip: 'ub' });
  redMarble(g); const o = archOutline(2.7, 3.1, L ? 5 : 12), cx = [-4.75, 0, 4.75]; g.push().translate(0, 0, D); const O = [[-X, F]]; for (const x of cx) { O.push([x - 1.35, F]); for (const p of o.slice(2).reverse()) O.push([x + p[0], F + p[1]]); O.push([x + 1.35, F]); } O.push([X, F], [X, CT], [-X, CT]); wall(g, O, [], .8);
  stone(g, .4); for (const x of cx) { if (!L) K.archBand(g, 2.7, 3.1, .3, .12, { x, y: F, seg: 12, bevel: .04 }); K.iron(g); g.push(); K.dark(g).box(2.7, 5, .1, { x, y: F, z: -3.6 }); g.pop(); stone(g, .4); }
  for (const x of [-6.75, -2.95, -1.8, 1.8, 2.95, 6.75]) { stone(g, .4); g.box(.75, .75, .75, { x, y: F, z: .5, bevel: L ? 0 : .04 }); g.at(x, F + .75, .5, () => K.column(g, CT - F - .75, .24, L, { seg: L ? 5 : 12, plinth: false })); }
  if (!L) for (const x of [-2.4, 2.4]) g.at(x, F + 1.2, .12, () => { g.scale(.68); K.statue(g, 30 + x, 0, { metal: 'bronze' }); });
  stone(g, .45); g.sweep(K.entablature(.55, AT - CT, L), [[-X, CT, -D], [-X, CT, .75], [X, CT, .75], [X, CT, -D]]); redMarble(g).box(X * 2 - .2, TP - AT - 1.1, .7, { y: AT, z: .2, skip: 'u' }); stone(g, .4); if (!L) for (const x of [-4.75, 0, 4.75]) { g.push().translate(x, AT + .2, .56); g.extrude(rect(-1.9, 0, 1.9, 1.3), .1, { holes: [rect(-1.7, .18, 1.7, 1.12)], back: false }); g.pop(); for (let k = -1; k <= 1; k++) g.at(x + k * .95, AT + .42, .55, () => { g.scale(.34, .34, .2); K.statue(g, 33 + k, 1, {}); }); }
  g.sweep(K.cornice(.35, .4, L), [[-X, TP - 1.3, -D], [-X, TP - 1.3, .5], [X, TP - 1.3, .5], [X, TP - 1.3, -D]]); K.balustrade(g, -X, X, TP - .9, .1, .95, L, { posts: 2, post: .5 }); g.pop();
  for (const s of [-1, 1]) { g.push().translate(s * X, 0, D / 2).rotateY(s * PI / 2); redMarble(g).quad([-D / 2, F, 0], [D / 2, F, 0], [D / 2, TP - .9, 0], [-D / 2, TP - .9, 0]); K.balustrade(g, -D / 2, D / 2, TP - .9, -.2, .95, L, { post: .4 }); g.pop(); } K.lead(g).box(X * 2 - .3, .1, D, { y: TP - .95, z: D / 2, skip: 'u' });
}

/** the two monolithic columns. kind: 'lion' | 'todaro' */
export function buildColonna(kind, L = 0) {
  const g = new Geo(), n = L ? 9 : 28; stone(g, .65, 0xddd5c4);
  for (const [r, a, b] of [[2.95, 0, .22], [2.7, .22, .44], [2.42, .44, .82]]) g.push().translate(0, G0 + a, 0).lathe([[r, 0], [r, b - a - .04], [r - .04, b - a], [0, b - a]], 8, { a0: PI / 8, a1: PI / 8 + TAU, crease: .1 }).pop();
  g.lathe([[2.0, G0 + .82], [2.0, G0 + 1.15], [1.9, G0 + 1.25], [1.62, G0 + 1.3], [1.6, G0 + 1.45], [1.72, G0 + 1.62], [1.6, G0 + 1.8], [1.36, G0 + 1.86], [1.3, G0 + 2.0]], n, { crease: .6 });
  g.mat(MAT.stone, kind === 'lion' ? 0x9d9a94 : 0xb08b7a, { a: .25 }); g.lathe([[1.2, G0 + 2.0], [1.2, 6], [1.17, 10], [1.07, 14.3], [1.15, 14.35], [1.15, 14.5]], n, { crease: .5 });
  stone(g, .5); g.at(0, 14.5, 0, () => { g.lathe([[1.08, 0], [1.12, .7], [1.5, 1.35], [0, 1.36]], n); if (!L) for (let k = 0; k < 4; k++) { face(g, k * PI / 2, 1.08, () => { for (const x of [-.55, 0, .55]) { g.push().translate(x, .08, -.06 - Math.abs(x) * .35); g.grid(2, 3, (u, v) => { const q = [[0, 0, 1], [.1, .45, 1], [.34, .85, .7], [.5, .75, .2]][Math.round(v * 3)], s = u * 2 - 1; return [s * .3 * q[2], q[1] * 1.0, q[0] * .7 + .05 * (1 - s * s)]; }); g.pop(); } }); face(g, (k + .5) * PI / 2, 1.5, () => g.sphere(.27, 8, 6, { y: 1.12, sz: .8 })); }
    g.box(3.2, .3, 3.2, { y: 1.35, bevel: L ? 0 : .06 }); g.box(3.75, .32, 3.75, { y: 1.65, bevel: L ? 0 : .1 }); g.box(4.2, .34, 4.2, { y: 1.97, bevel: L ? 0 : .08 }); });
  if (kind === 'lion') g.at(.1, 16.8, 0, () => { g.scale(1.22); K.lion(g, L, 'bronze'); });
  else { stone(g, .45, 0xe9e2d4); g.at(0, 16.8, 0, () => { g.box(2.6, .3, 1.5, { bevel: L ? 0 : .08 }); g.at(0, .85, 0, () => { g.scale(1.18); K.statue(g, 71, L, { staff: true }); g.push().translate(-.55, 1.5, .2).rotateY(-.4).rotateX(PI / 2); g.lathe([[.4, 0], [.36, .08], [0, .14]], L ? 6 : 14); g.pop(); });
    K.bronze(g); g.tube([[1.75, .45, .1], [1.3, .62, .0], [.7, .75, .05], [0, .78, .1], [-.7, .74, 0], [-1.2, .62, -.1], [-1.75, .72, -.05], [-2.15, .95, .05]], (t) => .12 + .2 * Math.sin(Math.min(1, t * 1.05) * PI) , L ? 5 : 9); if (!L) for (const [x, z] of [[-.8, .35], [-.8, -.35], [.8, .35], [.8, -.35]]) g.tube([[x, .7, z * .6], [x - .1, .5, z * 1.3], [x - .25, .34, z * 1.4]], .08, 5); }); }
  return g;
}
