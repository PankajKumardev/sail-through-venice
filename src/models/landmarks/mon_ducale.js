// Palazzo Ducale. South front on the Molo (17 bays, 73.8 m) and west front on the Piazzetta (18 bays, 77.1 m), measured
// from the OSM footprint and rectified photographs. Working frame: origin at the SW corner, +x east along the Molo, +z to the water.
import { Geo, MAT, TAU, ogeeOutline, foilOutline } from '../../core/kit.js';
import * as K from './mon_common.js';
const { stone, ashlar, stucco, lead, iron, glass, face, wall, rect, sh } = K, PI = Math.PI;

const G0 = 1.1, SPR = 4.4, STR = 7.15, FL = 7.7, LCAP = 11.05, TRA = 14.45, WALL = 15.1, TOP = 25.7; // levels
const LEN_S = 73.8, LEN_W = 77.1;

/** two-centred pointed opening: same point order as archOutline */
export function pointed(w, hs, rise, seg = 10) {
  const r = w / 2, R = (rise * rise + r * r) / (2 * r), th = Math.asin(Math.min(1, rise / R)), a = []; for (let k = 0; k <= seg; k++) { const t = th * k / seg; a.push([r - R + R * Math.cos(t), hs + R * Math.sin(t)]); } a[seg] = [0, hs + rise];
  return [[-r, 0], [r, 0], ...a, ...a.slice(0, -1).reverse().map((p) => [-p[0], p[1]])];
}
/** U-shaped moulding between two outlines that share the archOutline point order */
export const ubandOutline = (i, o) => [i[1], ...i.slice(2), i[0], o[0], ...o.slice(2).reverse(), o[1]];
export const uband = (g, i, o, d, opt = {}) => g.extrude(ubandOutline(i, o), d, { back: false, ...opt });

/** Gothic capital: bell with crisp foliage under an octagonal abacus */
function gothCap(g, r, h, L) {
  if (L) return g.lathe([[r, 0], [r * 1.45, h * .8], [r * 1.5, h], [0, h]], 6);
  g.lathe([[r * 1.12, 0], [r * 1.12, h * .06], [r * .98, h * .1], [r * 1.02, h * .5], [r * 1.4, h * .84]], 12);
  for (let k = 0; k < 8; k++) for (const [o, y, s] of [[0, .1, .42], [.5, .34, .5]]) face(g, (k + o) * TAU / 8, r * (o ? 1.02 : .99), () => { const w = r * .8, H = h * s; g.grid(2, 2, (u, v) => { const q = [[0, 0, 1], [.16, .62, 1.0], [.56, .95, .4]][Math.round(v * 2)], e = u * 2 - 1; return [e * w / 2 * q[2], H * q[1], r * .62 * (q[0] + .14 * (1 - Math.abs(e)))]; }); }, 0, h * y);
  return g.push().translate(0, h * .84, 0).lathe([[r * 1.42, 0], [r * 1.58, h * .05], [r * 1.58, h * .16], [0, h * .161]], 8, { a0: PI / 8, a1: PI / 8 + TAU, crease: .1 }).pop();
}
const groundCol = (L, r = .52) => K.memo('dgc' + L + r, () => { const g = new Geo(); stone(g, .8, 0xe6dfcf); const h = SPR - G0, c = .92; g.lathe(L ? [[r, 0], [r * .96, h - c]] : [[r * 1.08, 0], [r * 1.08, .16], [r, .2], [r, h * .5], [r * .95, h - c - .06], [r * 1.05, h - c - .04], [r * 1.05, h - c]], L ? 7 : 14, { crease: .5 }); stone(g, .5); g.at(0, h - c, 0, () => gothCap(g, r * .96, c, L)); return g; });
const loggiaCol = (L, r = .2) => K.memo('dlc' + L + r, () => { const g = new Geo(); stone(g, .4); const h = LCAP - FL, c = .56; if (!L) g.box(r * 3, .16, r * 3, { skip: 'u' }); g.lathe(L ? [[r, 0], [r * .92, h - c]] : [[r * 1.45, .16], [r * 1.35, .26], [r * 1.05, .32], [r, .4], [r * .92, h - c]], L ? 5 : 9, { crease: .7 }); g.at(0, h - c, 0, () => gothCap(g, r * .92, c, L)); if (!L) g.box(r * 3.1, .09, r * 3.1, { y: h - .09 }); return g; });

/** raised moulded ring on a wall face: three bands only, much lighter than a bevelled extrusion */
function ring(g, x, y, r0, r1, d, n) { const P = [[r0, -.02], [r0 + (r1 - r0) * .3, d], [r0 + (r1 - r0) * .7, d], [r1, -.02]]; g.grid(n, 3, (u, v) => { const t = u * TAU, [r, z] = P[Math.round(v * 3)]; return [x + Math.cos(t) * r, y + Math.sin(t) * r, z]; }, { wrapU: true, flip: true }); }
/** loggia tracery, one period centred over a column: two half ogee arches and the pierced quatrefoil roundel. side: 0 both, +1/-1 only that half */
const tracery = (L, p, side) => K.memo('dtr' + L + p.toFixed(3) + side, () => {
  const g = new Geo(), hw = .24, a = p / 2 - hw, H = TRA - LCAP, yc = 2.28, seg = L ? 3 : 6; stone(g, .38);
  const og = ogeeOutline(a * 2, .12, 1.42, seg), half = og.slice(2, 2 + seg * 2 + 1); // from the right shoulder to the point
  const cusp = (q, i) => (L || i !== seg - 1 ? q : [q[0] - .17, q[1] - .05]);
  const curve = half.map(cusp).map(([x, y]) => [p / 2 - x, y]); // boundary to the right of the column
  const R = [[0, 0], [hw, 0], ...curve, [p / 2, H], [0, H]], Lh = R.slice(1, -1).reverse().map(([x, y]) => [-x, y]);
  const out = side > 0 ? R : side < 0 ? [[0, H], ...Lh, [0, 0]] : [[-hw, 0], ...R.slice(1, -1), ...Lh.slice(0, -1)];
  const qf = foilOutline(.66, 4, L ? 8 : 24, 0, yc, .46);
  g.extrude(out, .5, { z0: -.5, holes: side ? [] : [qf], bevel: L ? 0 : .035, back: false });
  if (!L) {
    if (!side) { ring(g, 0, yc, .86, 1.03, .1, 18); }
    for (const s of side ? [side] : [-1, 1]) g.tube(curve.filter((_, i) => i !== seg - 1).map(([x, y]) => [s * Math.max(.05, x - .1), y + .1, .03]), .066, 3, { caps: false });
    for (const s of side ? [side] : [-1, 1]) g.box(.09, .3, .14, { x: s * (p / 2 - .045), y: 1.62, z: .06, skip: 'b' });
  }
  return g;
});
/** ground arcade, one period centred over a column */
const arcade = (L, p, side) => K.memo('dar' + L + p.toFixed(3) + side, () => {
  const g = new Geo(), hw = .5, a = p / 2 - hw, H = STR - SPR, seg = L ? 4 : 9; stone(g, .5);
  const po = pointed(a * 2, 0, 2.2, seg).slice(2, 3 + seg), cur = (o) => po.map(([x, y]) => [p / 2 - x * o, y * (1 + (o - 1) * .8)]), c = cur(1);
  const R = [[0, 0], ...c, [p / 2, H], [0, H]], Lh = R.slice(1, -1).reverse().map(([x, y]) => [-x, y]);
  g.extrude(side > 0 ? R : side < 0 ? [[0, H], ...Lh, [0, 0]] : [...R.slice(1, -1), ...Lh], .95, { z0: -.95, bevel: L ? 0 : .05, back: false });
  if (!L) for (const s of side ? [side] : [-1, 1]) { for (const [o, r] of [[1.13, .075], [1.27, .05]]) g.tube(cur(o).map(([x, y]) => [s * Math.max(.04, x), y, .02]).filter((q) => q[1] < H), r, 3, { caps: false }); }
  return g;
});
const smallBal = K.memo('dbal', () => { const g = new Geo(); stone(g, .4); g.lathe([[.075, 0], [.05, .1], [.05, .58], [.078, .68]], 5, { crease: 1.4 }); return g; });

/** great pointed window with moulded frame, responds and glazing. (x,y) = sill centre */
function bigWindow(g, x, y, w, hs, rise, L, { tr = false } = {}) {
  const o = pointed(w, hs, rise, L ? 4 : 10), o2 = pointed(w + .62, hs, rise + .36, L ? 4 : 10), o3 = pointed(w + .9, hs, rise + .52, L ? 4 : 10);
  K.glazing(g, sh(o, x, y), -.62, { bars: [6, 9, .07], L }); g.push().translate(x, y, 0); stone(g, .35);
  if (L) { uband(g, o, o3, .14); g.box(w + 1.2, .3, .3, { y: -.3, z: .1, skip: 'b' }); return g.pop(); }
  g.push().translate(0, 0, -.6); g.extrude(ubandOutline(o, pointed(w + .1, hs, rise + .05, 10)), .7, { back: false }); g.pop();
  uband(g, o, o2, .1, { bevel: .04 }); uband(g, o2, o3, .17, { bevel: .05 });
  for (const s of [-1, 1]) { g.at(s * (w / 2 + .12), 0, .06, () => g.lathe([[.12, 0], [.1, .12], [.09, hs - .3], [.16, hs - .02], [.16, hs + .1], [0, hs + .1]], 7)); }
  g.box(w + 1.25, .16, .42, { y: -.16, z: .12, bevel: .04, skip: 'b' }); g.box(w + 1.0, .18, .28, { y: -.34, z: .08, skip: 'b' });
  if (tr) { stone(g, .35); for (const x0 of [-w / 6, w / 6]) g.box(.13, hs + rise * .35, .16, { x: x0, z: -.45 }); g.push().translate(0, hs, -.5); g.extrude([...pointed(w, 0, rise, 10).slice(2)], .14, { holes: [foilOutline(.36, 4, 20, 0, rise * .62), foilOutline(.3, 4, 20, -w * .25, rise * .24), foilOutline(.3, 4, 20, w * .25, rise * .24)], back: false }); g.pop(); }
  return g.pop();
}
function oculus(g, x, y, r, L) { K.glazing(g, foilOutline(r, 0, L ? 8 : 18, x, y), -.4, { L }); stone(g, .35); if (L) return; g.extrude(foilOutline(r * 1.36, 0, 20, x, y), .13, { holes: [foilOutline(r, 0, 20, x, y)], bevel: .04, back: false }); g.extrude(foilOutline(r * 1.02, 0, 20, x, y), .1, { z0: -.36, holes: [0, 1, 2, 3].map((k) => foilOutline(r * .27, 0, 10, x + Math.cos(k * PI / 2) * r * .5, y + Math.sin(k * PI / 2) * r * .5)), back: false }); }

/** the ornate central balcony window (Dalle Masegne 1404 / Scarpagnino) */
function balcony(g, L) {
  const w = 3.5, sill = 16.6, W = 3.32; stone(g, .35); g.push().translate(0, 0, .02);
  wall(g, rect(-W, WALL + .5, W, 26.6), [sh(pointed(w, 2.6, 2.1, L ? 4 : 10), 0, sill)], .6); K.glazing(g, sh(pointed(w, 2.6, 2.1, L ? 4 : 10), 0, sill), -.55, { bars: [6, 8, .07], L }); stone(g, .32);
  g.push().translate(0, sill, 0); uband(g, pointed(w, 2.6, 2.1, L ? 4 : 10), pointed(w + .7, 2.6, 2.55, L ? 4 : 10), .25, { bevel: L ? 0 : .07 }); g.pop();
  if (!L) { g.push().translate(0, sill + 4.55, .1); g.extrude([[-1.9, -.9], [-1.0, -.1], [-.42, .45], [0, 1.25], [.42, .45], [1.0, -.1], [1.9, -.9], [0, .1]], .22, { bevel: .05, back: false }); g.pop(); }
  // projecting balcony on brackets
  g.box(5.4, .35, 1.6, { y: sill - .75, z: .7, bevel: L ? 0 : .08 }); for (const x of [-2.2, -.75, .75, 2.2]) g.box(.38, .8, 1.15, { x, y: sill - 1.5, z: .5, bevel: L ? 0 : .12, skip: 'b' });
  g.box(5.3, 1.0, .16, { y: sill - .4, z: 1.38 }); for (const s of [-1, 1]) g.box(.16, 1.0, 1.3, { x: s * 2.6, y: sill - .4, z: .72 }); g.box(5.6, .14, .36, { y: sill + .6, z: 1.38, bevel: L ? 0 : .03 }); if (!L) for (let k = 0; k < 11; k++) g.at(-2.35 + k * .47, sill + .08, 1.46, () => g.sphere(.15, 7, 5, { sz: .4 }));
  // flanking piers, each a stack of niches with saints, ending in tall pinnacles
  for (const s of [-1, 1]) { g.push().translate(s * 2.86, 0, .28); g.push().rotateY(PI / 8).lathe([[.5, WALL + .4], [.62, WALL + .9], [.55, WALL + 1.1], [.5, 17.9], [.64, 18.0], [.64, 18.25], [.48, 18.35], [.48, 20.9], [.62, 21.0], [.62, 21.25], [.45, 21.35], [.45, 23.9], [.6, 24.0], [.6, 24.3], [.4, 24.45], [.4, 26.2], [.55, 26.3], [.55, 26.6], [.3, 26.75], [.05, 29.6]], L ? 5 : 8, { crease: .1 }).pop(); if (!L) { for (const y of [18.4, 21.4]) { g.at(0, y, .5, () => { g.scale(.72); K.statue(g, s + y, 0, {}); }); g.push().translate(0, y + 2.02, .52); g.extrude([[-.42, 0], [.42, 0], [0, .72]], .36, { z0: -.18, bevel: .03 }); g.pop(); } g.at(0, 24.45, .42, () => { g.scale(.6); K.statue(g, 8 + s, 0, {}); }); } g.sphere(.14, 6, 5, { y: 29.65 }); g.pop(); }
  // relief of the doge kneeling to the lion, then the curved crowning with Justice
  g.sweep(K.cornice(.35, .4, L), [[-2.3, 21.75, 0], [2.3, 21.75, 0]]); g.at(.35, 22.3, .22, () => { g.scale(L ? .74 : .74, .74, .5); K.lion(g, L, 'stone'); }); if (!L) g.at(-1.75, 22.2, .3, () => { g.scale(.52); K.statue(g, 3, 0, {}); }, .9);
  g.sweep(K.cornice(.45, .5, L), [[-2.5, 24.3, 0], [2.5, 24.3, 0]]);
  const C = [[-2.35, 24.8]]; for (let k = 0; k <= 8; k++) { const t = k / 8; C.push([-2.35 + 2.05 * t, 25.9 + 2.1 * t * t]); } const O = [...C, ...C.slice().reverse().map(([x, y]) => [-x, y])]; g.extrude(O.reverse(), .8, { z0: -.6, bevel: L ? 0 : .08 });
  g.box(.8, .7, .8, { y: 27.95, z: -.1, bevel: L ? 0 : .06 }); g.at(0, 28.6, -.1, () => { g.scale(.95); K.statue(g, 21, L, { staff: true, crown: true, raise: .3 }); }); g.pop();
}
const merlon = (L) => K.memo('dmer' + L, () => { const g = new Geo(); stone(g, .45, 0xf4f0e6); const h = [[.52, 0], [.52, .16], [.36, .26], [.42, .42], [.55, .56], [.5, .74], [.34, .82], [.36, .98], [.24, 1.12], [.27, 1.24], [.12, 1.42], [0, 1.86]], q = L ? [h[0], h[4], h[8], h[11]] : h, o = [...q, ...q.slice(0, -1).reverse().map(([x, y]) => [-x, y])];
  g.extrude(o, .2, { z0: -.1, holes: L ? [] : [[[0, .12], [.17, .3], [.13, .5], [.25, .66], [.1, .76], [0, 1.05], [-.1, .76], [-.25, .66], [-.13, .5], [-.17, .3]]] }); return g; });
const spike = (L) => K.memo('dspk' + L, () => { const g = new Geo(); stone(g, .5, 0xe6c9b4); g.push().rotateY(PI / 4).lathe([[.17, 0], [.15, .3], [.02, 1.75]], 4, { crease: .1 }).pop(); return g; });

/** a complete principal front in a face frame centred on x=0 */
function front(g, L, n, len, south) {
  const p = len / n, q = p / 2, x0 = -len / 2, D = 5.0;
  // ground arcade
  for (let i = 0; i <= n; i++) { const side = i === 0 ? 1 : i === n ? -1 : 0; g.at(x0 + i * p, SPR, 0, () => g.add(arcade(L, p, side))); if (side) { if (south || i === 0) g.at(x0 + i * p + side * .3, G0, -.5, () => { g.scale(1.25, 1, 1.25); g.add(groundCol(L)); }); } else g.at(x0 + i * p, G0, -.5, () => g.add(groundCol(L))); }
  stone(g, .5).sweep([[-.4, 0], [.05, 0], [.12, .1], [.12, .2], [.32, .3], [.36, .45], [.3, .55], [-.5, .56]], [[x0, STR, 0], [-x0, STR, 0]]); if (!L) K.dentils(g, x0 + .1, -x0 - .1, STR + .06, .1, { step: .36, w: .16, h: .12, d: .13 });
  // loggia
  for (let i = 0; i <= n * 2; i++) { const side = i === 0 ? 1 : i === n * 2 ? -1 : 0; g.at(x0 + i * q, LCAP, .02, () => g.add(tracery(L, q, side))); if (side) { if (south || i === 0) g.at(x0 + i * q + side * .24, FL, -.3, () => { g.scale(1.5, 1, 1.5); g.add(loggiaCol(L)); }); } else g.at(x0 + i * q, FL, -.24, () => g.add(loggiaCol(L))); }
  stone(g, .4); g.box(len - .6, .17, .3, { y: FL, z: -.22, skip: 'u' }); g.box(len - .6, .13, .32, { y: FL + .88, z: -.22 }); if (L) stone(g, .9, 0xb0a898).box(len - .6, .7, .08, { y: FL + .17, z: -.22, skip: 'ut' });
  else for (let i = 0; i < n * 2; i++) for (let k = 0; k < 6; k++) g.at(x0 + i * q + .3 + (q - .6) * (k + .5) / 6, FL + .18, -.22, () => g.add(smallBal));
  // galleries behind: vaulted portico wall, loggia wall, floors and beamed ceiling
  g.mat(MAT.plaster, 0xcdbd9e, { a: .12 }); g.quad([x0, G0, -D], [-x0, G0, -D], [-x0, STR, -D], [x0, STR, -D]); g.mat(MAT.plaster, 0xc2b294, { a: .12 }); g.quad([x0, FL, -D], [-x0, FL, -D], [-x0, TRA, -D], [x0, TRA, -D]);
  g.mat(MAT.oldWood, 0x6d523c); g.quad([x0, TRA - .1, -D], [-x0, TRA - .1, -D], [-x0, TRA - .1, -.4], [x0, TRA - .1, -.4]); g.mat(MAT.plaster, 0xc4b69c, { a: .1 }); g.quad([x0, STR - .05, -D], [-x0, STR - .05, -D], [-x0, STR - .05, -.9], [x0, STR - .05, -.9]); g.mat(MAT.paving, 0xa89f90).quad([x0, FL - .02, -.3], [-x0, FL - .02, -.3], [-x0, FL - .02, -D], [x0, FL - .02, -D]);
  g.push().translate(0, 0, -D + .02); for (let i = 0; i < n; i++) { const x = x0 + (i + .5) * p, o = sh(K.memo('dgw' + L, () => pointed(1.5, 2.2, 1.0, L ? 2 : 6)), x, G0 + (i % 5 === 2 ? 0 : 1.1)); K.glazing(g, o, .06, { bars: [4, 7, .05], L }); if (!L) { stone(g, .5); g.push().translate(x, G0 + (i % 5 === 2 ? 0 : 1.1), 0); uband(g, pointed(1.5, 2.2, 1.0, 6), pointed(1.95, 2.2, 1.25, 6), .12); g.pop(); g.mat(MAT.oldWood, 0x5a432f); for (const s of [-.25, .25]) g.box(.22, .28, D - .5, { x: x + s * p, y: TRA - .4, z: D / 2, skip: 'tbf' }); } if (i % 2) { const w = rect(x - .65, FL + .05, x + .65, FL + 2.9); K.glazing(g, w, .05, { L }); if (!L) { stone(g, .5); g.extrude(rect(x - .85, FL, x + .85, FL + 3.1), .1, { holes: [rect(x - .65, FL + .05, x + .65, FL + 2.9)], back: false }); } } } g.pop();
  // cornice between tracery and the great wall: rope mould, dog-tooth and frieze of rosettes
  stone(g, .42).sweep([[-.3, 0], [.08, 0], [.14, .08], [.08, .16], [.08, .3], [.24, .42], [.3, .52], [.24, .62], [0, .7]], [[x0, TRA, 0], [-x0, TRA, 0]]); if (!L) { const m = Math.round(len / .42); for (let k = 0; k < m; k++) g.sphere(.1, 4, 3, { x: x0 + (k + .5) * len / m, y: TRA + .28, z: .12 }); }
  // the diapered wall
  const c = south ? 0 : 0, wins = [], oc = [];
  const add = (x, y, w, hs, r, t) => wins.push([x, y, w, hs, r, t]);
  for (const s of [-1, 1]) for (const [d, k] of [[8.9, 0], [18.8, 1], [28.7, 2]]) { const low = south ? s > 0 && k > 0 : s < 0 && k > 1; add(c + s * d, low ? 16.4 : 17.2, 3.3, 2.35, 1.95, low); }
  const sm = south ? 1 : 1; for (const d of [-1.95, 1.95]) add(c + sm * 8.9 + d, 21.9, 1.15, 1.45, .95, 0);
  for (const s of [-1, 1]) for (const d of [5.05, 13.85, 23.7, 33.2]) oc.push([c + s * d, 23.5]); oc.push([c + sm * 8.9, 23.6]);
  const seg = L ? 4 : 10; g.mat(MAT.diaper, 0xffffff, { a: .4 }); g.push().translate(0, 0, -.05);
  wall(g, rect(x0, WALL, -x0, TOP), [rect(-3.0, WALL + .7, 3.0, TOP - .2), ...wins.map(([x, y, w, hs, r]) => sh(pointed(w, hs, r, seg), x, y)), ...oc.map(([x, y]) => foilOutline(.72, 0, L ? 8 : 18, x, y))], .7);
  for (const [x, y, w, hs, r, t] of wins) bigWindow(g, x, y, w, hs, r, L, { tr: !!t }); for (const [x, y] of oc) oculus(g, x, y, .72, L); g.pop();
  g.at(c, 0, 0, () => balcony(g, L));
  // crowning
  stone(g, .45).sweep([[-.6, 0], [0, 0], [.08, .1], [.2, .16], [.24, .28], [.2, .38], [-.8, .4]], [[x0, TOP, 0], [-x0, TOP, 0]]); const nm = Math.round(len / 1.72);
  for (let k = 0; k < nm; k++) { const x = x0 + (k + .5) * len / nm; if (Math.abs(x - c) < 3.1) continue; g.at(x, TOP + .38, -.12, () => g.add(merlon(L))); if (k && Math.abs(x - len / nm / 2 - c) > 3.4) g.at(x - len / nm / 2, TOP + .38, -.12, () => g.add(spike(L))); }
  if (!L) for (let k = 1; k < 7; k++) { const x = x0 + k * len / 7; if (Math.abs(x - c) > 4) g.box(.28, .28, 1.0, { x, y: TOP - .15, z: .45, skip: 'b' }); } // spouts
}
/** corner: twisted colonnettes, sculpture groups and the tabernacle pinnacle. Frame: diagonal, +z pointing out of the corner */
function corner(g, L, seed) {
  stone(g, .4); const rope = (y0, y1, r, z) => { if (L) return g.box(r * 2, y1 - y0, r * 2, { y: y0, z, skip: 'ut' }); g.at(0, y0, z, () => { const H = y1 - y0, n = Math.round(H / .22); g.grid(10, n, (u, v) => { const t = u * TAU, rr = r * (1 + .16 * Math.cos(2 * (t - v * H * 7))); return [Math.sin(t) * rr, v * H, Math.cos(t) * rr]; }, { wrapU: true }); }); };
  rope(WALL, TOP + .3, .19, .02); if (!L) for (const y of [18.6, 22.2]) g.at(0, y, .02, () => g.lathe([[.2, 0], [.3, .08], [.3, .2], [.2, .28]], 8));
  g.at(0, SPR + .15, .1, () => { g.scale(1.0); K.statue(g, seed, L, {}); }); if (!L) { g.at(-.75, SPR + .1, -.45, () => { g.scale(.95); K.statue(g, seed + 1, 0, { raise: .5 }); }); g.at(.75, SPR + .1, -.45, () => { g.scale(.95); K.statue(g, seed + 2, 0, {}); }); g.tube([[0, SPR, -.1], [.05, 5.6, .0], [-.05, 6.6, .05]], .2, 7); g.sphere(.62, 9, 6, { y: 6.95, z: -.05, sy: .45 }); }
  g.at(0, LCAP + .1, .08, () => { g.scale(1.05); K.statue(g, seed + 3, L, { wings: true, staff: true, raise: .3 }); });
  g.push().translate(0, TOP - .5, .1); g.lathe([[.2, 0], [.75, .55], [.82, .7], [.82, .95], [0, 1.0]], L ? 5 : 8); for (let k = 0; k < 6; k++) face(g, k * TAU / 6, .6, () => g.box(.12, 1.7, .12, { y: 1, skip: 'ut' })); if (!L) g.at(0, 1.0, 0, () => { g.scale(.6); K.statue(g, seed + 5, 0, {}); }); g.lathe([[.72, 2.6], [.8, 2.7], [.8, 2.9], [.55, 3.0], [.42, 3.3], [.06, 5.0], [.13, 5.12], [0, 5.3]], L ? 5 : 8, { crease: .3 }); g.pop();
}

/** Renaissance canal front (Antonio Rizzo) on the Rio di Palazzo: rusticated base, four window storeys */
function canalFront(g, L, len) {
  ashlar(g, .6); g.quad([-len / 2, -1.2, 0], [len / 2, -1.2, 0], [len / 2, 28.4, 0], [-len / 2, 28.4, 0]); stone(g, .5); const X = len / 2, n = Math.round(len / 4.1), s = len / n;
  for (const [y, h, p] of [[6.4, .45, .3], [13.2, .5, .35], [20.4, .5, .35], [27.6, 1.0, .8]]) g.sweep(K.cornice(p, h, L), [[-X, y, 0], [X, y, 0]]); if (!L) { K.dentils(g, -X, X, 27.82, .3, { step: .6 }); for (let k = 1; k < 9; k++) g.box(len, .045, .09, { y: .4 + k * .68, z: .02, skip: 'b' }); }
  for (let i = 0; i < n; i++) { const x = -X + (i + .5) * s; for (const [y, w, h, a] of [[2.6, 1.0, 1.4, 0], [8.0, 1.5, 2.6, 1], [15.0, 1.6, 2.9, 1], [22.2, 1.5, 2.6, 1]]) { const o = a ? K.sh(arc(w, h, L), x, y) : rect(x - w / 2, y, x + w / 2, y + h); K.glazing(g, o, .05, { bars: a ? [4, 7, .05] : [5, 6, .06], L }); if (L) continue; stone(g, .42); if (a) { K.archBand(g, w, h, .26, .16, { x, y, seg: 8 }); g.box(w + .9, .2, .3, { x, y: y - .2, z: .1, skip: 'b' }); g.box(.3, .5, .26, { x, y: y + h + w / 2 - .05, z: .1, skip: 'b' }); } else g.extrude(rect(x - w / 2 - .22, y - .22, x + w / 2 + .22, y + h + .22), .12, { holes: [o], back: false }); }
    if (!L) { stone(g, .5); for (const [y0, h] of [[6.9, 6.2], [13.7, 6.6], [20.9, 6.6]]) g.box(.42, h, .16, { x: x - s / 2, y: y0, z: .06, skip: 'btu' }); } }
}
const arc = (w, h, L) => { const r = w / 2, o = [[-r, 0], [r, 0]], n = L ? 4 : 8; for (let k = 0; k <= n; k++) { const t = k / n * PI; o.push([Math.cos(t) * r, h + Math.sin(t) * r]); } return o; };
/** quieter courtyard elevation: arcade + loggia as relief with openings */
function court(g, L, len, H = 25) {
  stucco(g, .5, 0xe6d8c2); g.quad([-len / 2, G0, 0], [len / 2, G0, 0], [len / 2, H, 0], [-len / 2, H, 0]); if (L) return; const n = Math.max(1, Math.round(len / 4)), s = len / n; stone(g, .5); for (const y of [7.1, 14.2, H - .6]) g.sweep(K.cornice(.4, .5, 1), [[-len / 2, y, 0], [len / 2, y, 0]]);
  for (let i = 0; i < n; i++) { const x = -len / 2 + (i + .5) * s; K.dark(g); g.extrude(sh(arc(2.7, 3.2, 1), x, G0), .04, { back: false }); g.extrude(sh(arc(1.1, 3.4, 1), x - .85, 8), .04, { back: false }); g.extrude(sh(arc(1.1, 3.4, 1), x + .85, 8), .04, { back: false }); K.glazing(g, sh(arc(1.5, 2.6, 1), x, 17), .04, { L: 1 }); stone(g, .5); K.archBand(g, 2.7, 3.2, .25, .12, { x, y: G0, seg: 5 }); K.archBand(g, 1.5, 2.6, .22, .1, { x, y: 17, seg: 5 }); }
}
/** lead roof slab over a rectangular wing, hipped on chosen ends */
function wing(g, x0, x1, z0, z1, y, h, { hx0 = 0, hx1 = 0, hz0 = 0, hz1 = 0, L = 0 } = {}) { // z0 = south (larger z)
  const W = x1 - x0, D = z0 - z1, alongX = W > D; lead(g, .4, 0xb4bcc2); let a, b; if (alongX) { a = [x0 + hx0, y + h, (z0 + z1) / 2]; b = [x1 - hx1, y + h, (z0 + z1) / 2]; g.quad([x0, y, z0], [x1, y, z0], b, a); g.quad([x1, y, z1], [x0, y, z1], a, b); g.tri([x1, y, z0], [x1, y, z1], b); g.tri([x0, y, z1], [x0, y, z0], a); }
  else { a = [(x0 + x1) / 2, y + h, z0 - hz0]; b = [(x0 + x1) / 2, y + h, z1 + hz1]; g.quad([x1, y, z0], [x1, y, z1], b, a); g.quad([x0, y, z1], [x0, y, z0], a, b); g.tri([x0, y, z0], [x1, y, z0], a); g.tri([x1, y, z1], [x0, y, z1], b); }
  if (!L) { const n = Math.round((alongX ? W : D) / 1.3); for (let k = 1; k < n; k++) { const t = k / n; if (alongX) { const x = x0 + W * t, f = Math.min(1, (x - x0) / Math.max(.01, hx0 || .01), (x1 - x) / Math.max(.01, hx1 || .01)); for (const [zz, s] of [[z0, -1], [z1, 1]]) g.tube([[x, y + .03, zz], [x, y + .03 + h * f, zz + s * D / 2 * f]], .05, 4, { caps: false }); } else { const z = z1 + D * t, f = Math.min(1, (z - z1) / Math.max(.01, hz1 || .01), (z0 - z) / Math.max(.01, hz0 || .01)); for (const [xx, s] of [[x0, 1], [x1, -1]]) g.tube([[xx, y + .03, z], [xx + s * W / 2 * f, y + .03 + h * f, z]], .05, 4, { caps: false }); } } }
}
/** Porta della Carta between the palace and the basilica (faces the Piazzetta) */
function portaCarta(g, L) {
  stone(g, .38); g.box(7.6, 13.6, 1.2, { y: G0, z: -.6, skip: 'ub' }); const o = pointed(3.4, 3.4, 1.9, L ? 3 : 8); K.dark(g).extrude(rect(-1.5, G0, 1.5, 5.4), .05, { back: false }); K.glazing(g, sh(pointed(3.2, .2, 3.0, L ? 3 : 8), 0, 8.6), .05, { bars: [5, 6, .12], L }); stone(g, .35);
  g.push().translate(0, G0, 0); uband(g, rect(-1.5, 0, 1.5, 4.3).map((q) => q), rect(-1.95, 0, 1.95, 4.75), .3); g.pop(); g.push().translate(0, 8.6, 0); uband(g, pointed(3.2, .2, 3.0, L ? 3 : 8), pointed(4.0, .2, 3.6, L ? 3 : 8), .35, { bevel: L ? 0 : .08 }); g.pop();
  const c = []; for (let k = 0; k <= 8; k++) { const t = k / 8; c.push([3.0 * (1 - t) ** 1.5, 14.7 + 5.2 * t ** 1.4]); } g.extrude([[-3.0, 14.2], [3.0, 14.2], ...c, ...c.slice(0, -1).reverse().map(([x, y]) => [-x, y])], .5, { z0: -.5, bevel: L ? 0 : .08 }); g.at(0, 19.7, -.2, () => { g.scale(.95); K.statue(g, 91, L, { staff: true }); });
  for (const s of [-1, 1]) { g.push().translate(s * 3.3, 0, .1); g.push().rotateY(PI / 8).lathe([[.75, G0], [.7, 6], [.82, 6.1], [.82, 6.4], [.62, 6.5], [.62, 14.6], [.8, 14.8], [.8, 15.1], [.45, 15.3], [.05, 20.6]], L ? 5 : 8, { crease: .1 }).pop(); if (!L) for (const y of [6.6, 10.2]) g.at(0, y, .6, () => K.statue(g, y + s, 0, {})); g.pop(); } if (!L) g.at(.2, 6.05, .35, () => { g.scale(.62, .62, .45); K.lion(g, 0, 'stone'); });
}

export function buildDucale(L = 0) {
  const g = new Geo(); g.push().translate(-39.7, 0, 71.2);
  g.at(LEN_S / 2, 0, 0, () => front(g, L, 17, LEN_S, true)); face(g, -PI / 2, 0, () => g.at(-LEN_W / 2, 0, 0, () => front(g, L, 18, LEN_W, false)), 0, 0);
  g.at(.05, 0, -.05, () => corner(g, L, 100), -PI / 4); g.at(LEN_S - .05, 0, -.05, () => corner(g, L, 110), PI / 4); g.at(.05, 0, -LEN_W + .05, () => corner(g, L, 120), -PI * 3 / 4);
  // east end of the south wing (over the rio), canal front, courtyard and rear elevations
  face(g, PI / 2, LEN_S, () => { g.push().translate(13, 0, 0); g.mat(MAT.brick, 0xffffff); g.quad([-13, -1.2, 0], [13, -1.2, 0], [13, TOP, 0], [-13, TOP, 0]); for (const [x, y] of [[-8, 17], [-1, 17], [5.5, 17], [-8, 9], [-1, 9], [5.5, 9]]) bigWindow(g, x, y, y > 12 ? 2.4 : 1.5, 2.1, y > 12 ? 1.5 : 1.0, L); stone(g, .5); g.sweep(K.cornice(.35, .5, L), [[-13, 14.4, 0], [13, 14.4, 0]]); g.sweep(K.cornice(.5, .6, L), [[-13, TOP, 0], [13, TOP, 0]]); g.pop(); });
  { const A = [75.2, -20.5], B = [79.6, -142.3], d = Math.hypot(B[0] - A[0], B[1] - A[1]), a = Math.atan2(-(B[1] - A[1]), B[0] - A[0]); g.push().translate((A[0] + B[0]) / 2, 0, (A[1] + B[1]) / 2).rotateY(a); canalFront(g, L, d); g.pop(); ashlar(g, .5).quad([LEN_S, -1.2, -20.5], [75.2, -1.2, -20.5], [75.2, 28.4, -20.5], [LEN_S, 28.4, -20.5]); }
  face(g, PI, 26.4, () => g.at(-35.4, 0, 0, () => court(g, L, 35.2))); face(g, PI / 2, 18, () => g.at(51.7, 0, 0, () => court(g, L, 50.6))); face(g, -PI / 2, -53, () => g.at(-84.2, 0, 0, () => court(g, L, 116, 28)));
  g.at(0, 0, -LEN_W, () => { stucco(g, .5, 0xe6d8c2); g.box(18, TOP - G0, .1, { x: 9, y: G0, z: .05 }); }); stucco(g, .5, 0xe6d8c2); g.quad([79.6, G0, -142.3], [53, G0, -142.3], [53, 28.4, -142.3], [79.6, 28.4, -142.3]);
  wing(g, .7, LEN_S - .3, -.7, -26.4, TOP + .2, 4.6, { hx0: 13, hx1: 12, L }); wing(g, .7, 18, -13, -LEN_W + .3, TOP + .2, 3.4, { hz0: 0, hz1: 8, L }); wing(g, 52.6, 77.2, -14, -142.2, 28.5, 3.6, { hz0: 8, hz1: 8, L });
  // infill ranges beside the basilica, Porta della Carta
  stucco(g, .5, 0xe2d2ba); g.box(12.6, 15.9, 7.6, { x: 11.9, y: G0, z: -80.9, skip: 'u' }); g.box(12, 10.9, 8.7, { x: 24.3, y: G0, z: -80.3, skip: 'u' }); g.box(8, 15.9, 9.8, { x: 34.3, y: G0, z: -79.8, skip: 'u' }); g.box(14.6, 26, 34, { x: 45.6, y: G0, z: -125, skip: 'u' });
  lead(g, .4, 0xb4bcc2); wing(g, 38, 53.4, -107.8, -142.2, 27.2, 2.6, { hz0: 4, hz1: 4, L: 1 }); face(g, -PI / 2, -5.6, () => g.at(-81, 0, .1, () => portaCarta(g, L)));
  return g.pop();
}
