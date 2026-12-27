// Shared sculpting vocabulary for the great monuments: orders, entablatures, statues, ribbed domes, windows.
// DOM-free. Every helper takes the target Geo first; `L` is the lod (0 full detail, 1 distant silhouette).
// "Face frame": x to the right, y up, +z out of the wall toward the viewer.
import { Geo, MAT, TAU, archOutline, foilOutline } from '../../core/kit.js';

export const COL = {
  istria: 0xf1ece0, istriaOld: 0xd9d2c3, stucco: 0xeee3cc, lead: 0x99a3aa, leadDark: 0x7f898f, bronze: 0x3f5a50, iron: 0x23262a,
  brick: 0xffffff, brickPale: 0xf3c9ad, wood: 0x4a3524, dark: 0x14120f,
};
export const stone = (g, a = 0.42, c = COL.istria) => g.mat(MAT.stone, c, { a: a * .7 });
export const ashlar = (g, a = 0.5, c = COL.istria) => g.mat(MAT.ashlar, c, { a });
export const stucco = (g, a = 0.4, c = COL.stucco) => g.mat(MAT.plaster, c, { a: a * .12 });
export const lead = (g, a = 0.45, c = COL.lead) => g.mat(MAT.stone, c, { a });
export const bronze = (g) => g.mat(MAT.copper, 0x8fa89a);
export const iron = (g) => g.mat(MAT.plain, COL.iron, { a: 0.35 });
export const gold = (g) => g.mat(MAT.gold, 0xffffff, { a: 0.75 });
export const glass = (g) => g.mat(MAT.glass, 0xffffff);
export const dark = (g) => g.mat(MAT.plain, COL.dark, { a: 0 });

const cache = new Map();
/** build once, reuse with add() */
export const memo = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
export const clearMemo = () => cache.clear();

/** run fn in the frame of a wall that faces direction `ang` (0 = +z, PI/2 = +x) at distance d */
export function face(g, ang, d, fn, x = 0, y = 0) { g.push().rotateY(ang).translate(x, y, d); fn(g); return g.pop(); }
export const sh = (o, x, y) => o.map((p) => [p[0] + x, p[1] + y]);
/** regular polygon ring as a closed sweep path (first side centred on +z), counter-clockwise seen from above so `out` is outward */
export function ngon(n, apothem, y = 0, off = 0) {
  const R = apothem / Math.cos(Math.PI / n), o = [];
  for (let k = 0; k < n; k++) { const a = off + (k - 0.5) * (TAU / n); o.push([Math.sin(a) * R, y, Math.cos(a) * R]); }
  return o;
}
export const rectPath = (w, d, y = 0, x = 0, z = 0) => [[x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2]];

// ---- mouldings ---------------------------------------------------------------------------------
const scl = (P, p, h) => P.map((q) => [q[0] * p, q[1] * h]);
const ENT0 = [[-.4, 0], [0, 0], [.10, 0], [.10, .12], [.16, .12], [.16, .27], [.28, .30], [.28, .34], [.10, .36], [.10, .60], [.32, .64], [.36, .71], [.80, .72], [.80, .84], [.88, .86], [1, .97], [1, 1], [0, 1.03]];
const ENT1 = [[-.4, 0], [0, 0], [.14, 0], [.14, .33], [.1, .6], [.36, .70], [.85, .72], [1, 1], [0, 1.03]];
const COR0 = [[-.3, 0], [0, 0], [.16, 0], [.22, .16], [.38, .28], [.38, .38], [.84, .42], [.84, .68], [.92, .74], [1, .94], [1, 1], [0, 1.06]];
const COR1 = [[-.3, 0], [0, 0], [.36, .3], [.86, .42], [1, 1], [0, 1.06]];
export const entablature = (p, h, L = 0) => scl(L ? ENT1 : ENT0, p, h);
export const cornice = (p, h, L = 0) => scl(L ? COR1 : COR0, p, h);
/** plinth moulding: broad at the foot, returning to the wall */
export const baseMould = (p, h, L = 0) => scl(L ? [[1, 0], [1, .6], [0, 1]] : [[1, 0], [1, .62], [.8, .68], [.72, .82], [.3, .9], [.24, 1], [0, 1]], p, h);
export const string = (p, h) => [[0, 0], [p * .7, h * .2], [p, h * .35], [p, h * .8], [p * .8, h], [0, h * 1.05]];

/** a row of modillions / dentils hanging under a corona, front face at z+d */
export function dentils(g, x0, x1, y, z, { w = .22, h = .24, d = .3, step = .55, end = true } = {}) {
  const n = Math.max(1, Math.round((x1 - x0) / step)), s = (x1 - x0) / n;
  for (let k = end ? 0 : 1; k <= (end ? n : n - 1); k++) g.box(w, h, d, { x: x0 + k * s, y, z: z + d / 2, skip: 'bt' });
  return g;
}
export function dentilRing(g, R, y, n, { w = .22, h = .24, d = .3, a0 = 0, a1 = TAU } = {}) {
  for (let k = 0; k < n; k++) face(g, a0 + (a1 - a0) * (k + .5) / n, R, () => g.box(w, h, d, { y, z: d / 2, skip: 'bt' }));
  return g;
}

// ---- classical orders ----------------------------------------------------------------------------
/** acanthus leaf standing at z=0, curling out along +z */
function leaf(g, w, h, out) {
  const P = [[0, 0, 1], [.10, .38, 1.05], [.34, .74, .95], [.92, .98, .55], [1.05, .82, .18]];
  g.grid(2, 4, (u, v) => { const q = P[Math.round(v * 4)], s = u * 2 - 1; return [s * w / 2 * q[2], q[1] * h, out * (q[0] + .16 * (1 - Math.abs(s)))]; });
}
/** Corinthian capital: radius r at the neck, height h, base at y=0 */
export function capital(g, r, h, L = 0) {
  if (L) { g.lathe([[r, 0], [r * 1.12, h * .5], [r * 1.5, h * .86], [r * 1.5, h], [0, h]], 6); return g; }
  g.lathe([[r * 1.1, 0], [r * 1.1, h * .05], [r * .96, h * .08], [r * .98, h * .6], [r * 1.18, h * .86], [0, h * .87]], 14);
  for (let k = 0; k < 8; k++) {
    g.push().rotateY(k * TAU / 8).translate(0, h * .05, r * .95); leaf(g, r * .78, h * .42, r * .36); g.pop();
    g.push().rotateY((k + .5) * TAU / 8).translate(0, h * .12, r * .95); leaf(g, r * .72, h * .62, r * .44); g.pop();
  }
  for (let k = 0; k < 4; k++) { // corner volutes
    g.push().rotateY((k + .5) * TAU / 4).translate(0, 0, r * .98);
    const T = []; for (let i = 0; i <= 9; i++) { const t = i / 9, a = -.6 + t * 5.2, q = r * .27 * (1 - t * .62); T.push(i < 2 ? [0, h * (.55 + .13 * i), r * (.12 + .16 * i)] : [0, h * .79 + Math.sin(a) * q, r * .48 + Math.cos(a - 1.2) * q * .8]); }
    g.tube(T, (t) => r * .11 * (1 - t * .35), 5, { squash: 1.6 }); g.pop();
  }
  const A = []; for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) { const t = i / 4, s = t * 2 - 1, q = r * (1.42 - .30 * (1 - s * s)), a = (k * TAU) / 4, x = s * r * 1.42; A.push([x * Math.cos(a) - q * Math.sin(a), x * Math.sin(a) + q * Math.cos(a)].map((v) => v)); }
  // A runs clockwise-agnostic: extrude fixes winding
  g.push().translate(0, h * .87, 0).rotateX(-Math.PI / 2); g.extrude(A, h * .13, { bevel: r * .05 }); return g.pop();
}
/** free-standing column with attic base, entasis and Corinthian (default) or simple capital. Total height h, shaft radius r */
export function column(g, h, r, L = 0, { seg = L ? 7 : 18, cap = 'corinthian', plinth = true, shaftMat = null } = {}) {
  const ch = r * (cap === 'corinthian' ? 2.35 : .9);
  if (L) {
    g.lathe([[r * 1.35, 0], [r * 1.3, r * .7], [r, r * .8], [r * .86, h - ch]], seg, { crease: .9 });
    g.at(0, h - ch, 0, () => (cap === 'corinthian' ? capital(g, r * .86, ch, 1) : g.lathe([[r * .86, 0], [r * 1.4, ch * .7], [r * 1.4, ch], [0, ch]], seg)));
    return g;
  }
  if (plinth) g.box(r * 2.8, r * .32, r * 2.8);
  g.lathe([[r * 1.38, r * .32], [r * 1.42, r * .46], [r * 1.34, r * .62], [r * 1.12, r * .68], [r * 1.1, r * .78], [r * 1.24, r * .88], [r * 1.18, r * 1.0], [r * 1.02, r * 1.06]], seg, { crease: .9 });
  if (shaftMat) { g.push(); shaftMat(g); }
  g.lathe([[r, r * 1.06], [r, h * .34], [r * .955, h * .62], [r * .86, h - ch - r * .14], [r * .94, h - ch - r * .1], [r * .94, h - ch]], seg, { crease: .5 });
  if (shaftMat) g.pop();
  g.at(0, h - ch, 0, () => {
    if (cap === 'corinthian') capital(g, r * .86, ch, 0);
    else { g.lathe([[r * .86, 0], [r * .92, ch * .2], [r * 1.25, ch * .5], [r * 1.32, ch * .62], [0, ch * .62]], seg); g.box(r * 2.7, ch * .38, r * 2.7, { y: ch * .62 }); }
  });
  return g;
}
/** flat pilaster on a wall face: width w, total height h, projection d */
export function pilaster(g, w, h, d, L = 0, { cap = 'corinthian', x = 0, y = 0, z = 0 } = {}) {
  g.push().translate(x, y, z);
  const ch = cap === 'corinthian' ? w * 1.12 : w * .42, bh = w * .42;
  if (L) { g.box(w, h - ch, d, { z: d / 2, skip: 'btu' }); g.box(w * 1.3, ch * .6, d * 1.5, { y: h - ch * .6, z: d * .75, skip: 'bt' }); if (cap === 'corinthian') g.box(w * 1.12, ch * .4, d * 1.25, { y: h - ch, z: d * .62, skip: 'btu' }); return g.pop(); }
  g.box(w * 1.26, bh * .4, d * 1.55, { z: d * .775, skip: 'bu' }); g.box(w * 1.16, bh * .3, d * 1.4, { y: bh * .4, z: d * .7, skip: 'bu' }); g.box(w * 1.08, bh * .3, d * 1.2, { y: bh * .7, z: d * .6, skip: 'bu' });
  g.box(w, h - ch - bh, d, { y: bh, z: d / 2, skip: 'btu' });
  if (cap === 'corinthian') {
    g.box(w * 1.06, ch * .07, d * 1.2, { y: h - ch, z: d * .6, skip: 'b' });
    g.box(w * .98, ch * .8, d * .98, { y: h - ch * .93, z: d * .49, skip: 'btu' });
    for (let k = 0; k < 3; k++) g.at((k - 1) * w * .335, h - ch * .94, d * .96, () => leaf(g, w * .33, ch * .42, w * .17));
    for (let k = 0; k < 4; k++) g.at((k - 1.5) * w * .31, h - ch * .9, d * .94, () => leaf(g, w * .30, ch * .66, w * .2));
    for (const s of [-1, 1]) { g.at(s * w * .5, h - ch * .94, d * .5, () => leaf(g, d * .9, ch * .6, w * .16), s * Math.PI / 2); g.at(s * w * .52, h - ch * .3, d * 1.02, () => g.sphere(w * .115, 7, 5, { sz: .8 })); }
    g.box(w * 1.3, ch * .14, d * 1.6, { y: h - ch * .14, z: d * .8, skip: 'b' });
  } else {
    g.box(w * 1.1, ch * .25, d * 1.25, { y: h - ch, z: d * .62, skip: 'b' }); g.box(w, ch * .4, d, { y: h - ch * .75, z: d / 2, skip: 'btu' }); g.box(w * 1.22, ch * .35, d * 1.6, { y: h - ch * .35, z: d * .8, skip: 'b' });
  }
  return g.pop();
}

// ---- pediments -------------------------------------------------------------------------------------
/** gable of width w and rise h standing on y=0 at wall plane z=0. t = raking cornice thickness, p = projection */
export function pediment(g, w, h, { t = .7, p = .8, L = 0, step = .55, back = .3, recess = .12, dent = true, tymp = null } = {}) {
  const W = w / 2, k = Math.hypot(W, h) / W, chev = (o0, o1, z1, over = 0) => { // band between two offsets measured perpendicular to the slope
    const a = o0 * k, b = o1 * k, x = W + over, y0 = -over * h / W;
    g.extrude([[-x, y0 + a], [0, h + a], [x, y0 + a], [x, y0 + b], [0, h + b], [-x, y0 + b]], z1 + back, { z0: -back, back: false });
  };
  g.push(); if (tymp) tymp(g); g.extrude([[-W, 0], [W, 0], [0, h]], .1, { z0: -recess - .1, back: false }); g.pop();
  if (L) { chev(-t * .5, t * .35, p, p * .8); return g; }
  chev(-t * .55, -t * .2, p * .3); chev(-t * .2, 0, p * .42);
  chev(0, t * .24, p * .86, p * .7); chev(t * .24, t * .42, p, p * .85);
  if (dent) { const n = Math.max(2, Math.round(Math.hypot(W, h) / step)), ang = Math.atan2(h, W);
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const q = (i + .5) / n; g.push().translate(s * W * (1 - q), h * q, 0).rotateZ(-s * ang); g.box(step * .42, t * .2, p * .42, { y: -t * .2, z: p * .4 + p * .21, skip: 'bt' }); g.pop(); } }
  return g;
}
/** segmental (curved) gable band */
export function segPediment(g, w, h, { t = .4, p = .5, L = 0, back = .2 } = {}) {
  const n = L ? 4 : 10, R = (w * w / 4 + h * h) / (2 * h), a = Math.asin(w / 2 / R), arc = (o) => { const q = []; for (let i = 0; i <= n; i++) { const s = -a + 2 * a * i / n; q.push([Math.sin(s) * (R + o), h - R + Math.cos(s) * (R + o)]); } return q; };
  g.extrude([...arc(0)].reverse(), .1, { z0: -.1, back: false });
  const band = (o0, o1, z) => g.extrude([...arc(o0), ...arc(o1).reverse()], z + back, { z0: -back, back: false });
  if (L) band(-t * .4, t * .4, p); else { band(-t * .5, 0, p * .4); band(0, t * .45, p); }
  return g;
}

// ---- walls and openings --------------------------------------------------------------------------------
/** wall slab with holes, front face at z=0 */
export const wall = (g, outline, holes, d = .5, o = {}) => g.extrude(outline, d, { z0: -d, back: false, holes, ...o });
export const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** U-shaped or full moulded surround of an arched opening: outline between arch(w,hs) and arch(w+2b) */
export function archBand(g, w, hs, b, d, { seg = 12, x = 0, y = 0, z = 0, bevel = 0, legs = true, back = false } = {}) {
  const a = archOutline(w, hs, seg).slice(2), o = archOutline(w + 2 * b, hs, seg).slice(2), q = legs ? [[w / 2, 0], ...a, [-w / 2, 0], [-w / 2 - b, 0], ...o.reverse(), [w / 2 + b, 0]] : [...a, ...o.reverse()];
  g.push().translate(x, y, z); g.extrude(q, d, { bevel, back }); return g.pop();
}
/** dark glazing with iron or stone bars filling an outline-shaped opening */
export function glazing(g, outline, z, { bars = null, L = 0 } = {}) {
  g.push(); glass(g).extrude(outline, .03, { z0: z - .03, back: false }); g.pop();
  if (bars && !L) { const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); g.push(); iron(g);
    const inside = (x, y) => { let c = false; for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) { const a = outline[i], b = outline[j]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
    const span = (f, lo, hi) => { let a = null, b = null; for (let i = 0; i <= 40; i++) { const t = lo + (hi - lo) * i / 40; if (f(t)) { if (a === null) a = t; b = t; } } return a === null ? null : [a, b]; };
    const t = bars[2] || .06;
    for (let i = 1; i < bars[0]; i++) { const x = x0 + (x1 - x0) * i / bars[0], s = span((y) => inside(x, y), y0 + .01, y1 - .01); if (s) g.box(t, s[1] - s[0], .05, { x, y: s[0], z: z + .025, skip: 'btu' }); }
    for (let i = 1; i < bars[1]; i++) { const y = y0 + (y1 - y0) * i / bars[1], s = span((x) => inside(x, y), x0 + .01, x1 - .01); if (s) g.box(s[1] - s[0], t, .05, { x: (s[0] + s[1]) / 2, y: y - t / 2, z: z + .025, skip: 'blr' }); } g.pop(); }
  return g;
}
/** semicircular-headed niche hollow (needs a matching hole in the wall) */
export function niche(g, w, hs, x, y, L = 0) {
  const r = w / 2, n = L ? 4 : 8; g.push().translate(x, y, 0);
  g.grid(n, 1, (u, v) => [-r * Math.cos(Math.PI * u), v * hs, -r * .8 * Math.sin(Math.PI * u)]);
  g.grid(n, L ? 2 : 4, (u, v) => { const f = v * Math.PI / 2; return [-r * Math.cos(Math.PI * u) * Math.cos(f), hs + r * Math.sin(f), -r * .8 * Math.sin(Math.PI * u) * Math.cos(f)]; });
  g.quad([-r, 0, 0], [r, 0, 0], [r, 0, -r * .8], [-r, 0, -r * .8]); return g.pop();
}

// ---- balustrade -------------------------------------------------------------------------------------------
const baluster = (h) => memo('bal' + h.toFixed(2), () => { const g = new Geo(); stone(g); const r = h * .16; g.lathe([[r * .9, 0], [r * .55, h * .1], [r, h * .32], [r * .8, h * .5], [r * .42, h * .7], [r * .7, h * .9], [r * .9, h]], 6, { crease: 1.2 }); return g; });
/** straight balustrade run in a face frame from x0 to x1 (posts at both ends), standing on y */
export function balustrade(g, x0, x1, y, z, h, L = 0, { step = .42, post = .5, posts = 0, t = .34 } = {}) {
  g.push(); stone(g); const len = x1 - x0, xc = (x0 + x1) / 2, bh = h * .17, th = h * .16;
  g.box(len, bh, t, { x: xc, y, z, skip: 'u' }); g.box(len, th, t * 1.15, { x: xc, y: y + h - th, z });
  const P = [x0, x1]; for (let i = 1; i <= posts; i++) P.push(x0 + len * i / (posts + 1)); P.sort((a, b) => a - b);
  if (post) for (const x of P) g.box(post, h * 1.04, t * 1.35, { x, y, z, bevel: L ? 0 : .02, skip: 'u' });
  if (L) { stone(g, .8, 0xa9a294).box(len, h - bh - th, t * .35, { x: xc, y: y + bh, z, skip: 'ut' }); return g.pop(); }
  const b = baluster(h - bh - th);
  for (let i = 0; i < P.length - 1; i++) { const a = P[i] + post / 2, c = P[i + 1] - post / 2, n = Math.max(1, Math.round((c - a) / step)); for (let k = 0; k < n; k++) g.at(a + (c - a) * (k + .5) / n, y + bh, z, () => g.add(b)); }
  return g.pop();
}

// ---- figures ---------------------------------------------------------------------------------------------------
/** Draped standing figure, 2.6 m tall including its small plinth, facing +z. opt: wings, staff, book, raise, crown, halo, mat */
export function statue(g, v = 0, L = 0, opt = {}) {
  const key = 'st' + v + L + JSON.stringify(opt), m = memo(key, () => figure(v, L, opt)); return g.add(m);
}
function figure(v, L, { wings = false, staff = false, book = false, raise = 0, crown = false, cross = false, metal = null } = {}) {
  const g = new Geo(); const M = () => (metal === 'gold' ? gold(g) : metal === 'bronze' ? bronze(g) : stone(g, .55, 0xe9e3d6)); M();
  const f = (a) => { const x = Math.sin((v + 1) * 12.9898 + a * 78.233) * 43758.5453; return x - Math.floor(x); }, sx = f(1) > .5 ? 1 : -1, lean = sx * .05;
  g.box(.74, .12, .66, { skip: 'u' });
  const R = [[.12, .33, .28, .16, 0], [.35, .31, .27, .17, .02], [.75, .29, .25, .16, .05], [1.12, .30, .25, .12, .07], [1.4, .255, .2, .08, .05], [1.66, .29, .2, .06, .01], [1.88, .33, .19, .05, -.01], [2.03, .27, .16, .02, 0], [2.1, .10, .1, 0, 0], [2.2, .075, .085, 0, 0]];
  const rows = L ? [0, 2, 4, 6, 9] : R.map((_, i) => i), nu = L ? 6 : 16, k1 = 5 + Math.floor(f(2) * 3), ph = f(3) * 6;
  g.grid(nu, rows.length - 1, (u, w) => { const q = R[rows[Math.round(w * (rows.length - 1))]], t = u * TAU, fo = L ? 1 : 1 + q[3] * (Math.cos(t * k1 + ph + q[0] * 1.6) + .5 * Math.cos(t * (k1 + 4) - ph + q[0] * .7)) * .75;
    return [lean * q[4] * 14 + Math.sin(t) * q[1] * fo, q[0], Math.cos(t) * q[2] * fo + q[4] * .6]; }, { wrapU: true });
  const hx = f(5) * .06 - .03; g.sphere(1, L ? 5 : 9, L ? 4 : 7, { sx: .125, sy: .165, sz: .145, x: hx, y: 2.33, z: .03 });
  if (!L) { g.sphere(1, 7, 5, { sx: .15, sy: .15, sz: .15, x: hx, y: 2.38, z: -.025 }); if (f(6) > .5) g.sphere(1, 7, 5, { sx: .08, sy: .13, sz: .07, x: hx, y: 2.2, z: .13 }); }
  const arm = (s, up) => { const sh0 = [s * .28, 1.9, 0], el = up ? [s * .52, 1.86 + .1 * up, .1] : [s * (.40 + .06 * f(7 + s)), 1.5, .06], ha = up ? [s * (.62 + .1 * f(8)), 2.05 + .5 * up, .2] : [s * (.12 + .2 * f(9 + s)), 1.45 + .25 * f(10 + s), .32]; g.tube(L ? [sh0, el, ha] : [sh0, [(sh0[0] + el[0]) / 2 + s * .03, (sh0[1] + el[1]) / 2, .02], el, [(el[0] + ha[0]) / 2, (el[1] + ha[1]) / 2 - .02, (el[2] + ha[2]) / 2], ha], (t) => .1 - .05 * t, L ? 4 : 7); return ha; };
  const h1 = arm(sx, raise), h2 = arm(-sx, 0);
  if (!L) { // mantle thrown over the shoulder and falling behind
    g.tube([[-sx * .3, 1.95, .05], [-sx * .1, 1.72, .22], [sx * .16, 1.42, .27], [sx * .34, 1.15, .12], [sx * .38, .75, -.06], [sx * .33, .4, -.12]], (t) => .075 + .045 * Math.sin(t * Math.PI), 6, { squash: 1.5 });
    g.tube([[-sx * .27, 1.92, -.1], [-sx * .36, 1.4, -.17], [-sx * .33, .8, -.2], [-sx * .3, .2, -.2]], (t) => .08 + .06 * t, 6);
  }
  if (staff) { g.push(); if (metal !== 'gold') M(); g.tube([[h1[0], .12, h1[2] + .02], [h1[0], 2.75, h1[2] - .04]], .028, L ? 3 : 5); if (cross) g.box(.42, .05, .05, { x: h1[0], y: 2.5, z: h1[2] - .03 }); g.pop(); }
  if (book && !L) { g.push().translate(h2[0], h2[1] + .05, h2[2] + .05).rotateX(-.4); g.box(.26, .34, .08, { cy: true }); g.pop(); }
  if (crown) g.lathe([[.13, 2.46], [.19, 2.6], [.12, 2.52]], L ? 5 : 10);
  if (wings) for (const s of [-1, 1]) { g.push().translate(s * .1, 1.75, -.16).rotateY(s * -.5);
    const W = L ? [[0, -.1], [.45, .5], [.85, .7], [.9, .1], [.5, -.9]] : [[0, -.12], [.14, .28], [.36, .62], [.62, .8], [.86, .78], [.97, .52], [.98, .2], [.93, -.08], [.86, -.02], [.84, -.36], [.75, -.28], [.72, -.62], [.62, -.52], [.58, -.86], [.47, -.7], [.4, -.95], [.28, -.6]];
    g.extrude(s > 0 ? W : W.map((p) => [-p[0], p[1]]), .07, { bevel: L ? 0 : .02 }); g.pop(); }
  return g;
}
/** seated / walking winged lion, about 3 m long, facing -x when side=1 (head to the left); built around the origin, paws at y=0 */
export function lion(g, L = 0, metal = 'bronze', { wings = true, book = true } = {}) { return g.add(memo('lion' + L + metal + wings + book, () => lionGeo(L, metal, wings, book))); }
function lionGeo(L, metal, wings, book) {
  const g = new Geo(); if (metal === 'gold') gold(g); else if (metal === 'bronze') bronze(g); else stone(g, .5, 0xeee8da); const n = L ? 6 : 14;
  // body loft along x from rump (+) to chest (-)
  const B = [[1.18, 1.12, .10, .16], [1.08, 1.12, .27, .34], [.8, 1.12, .33, .40], [.4, 1.08, .30, .35], [0, 1.08, .31, .36], [-.42, 1.14, .35, .45], [-.75, 1.24, .35, .5], [-1.0, 1.4, .28, .42], [-1.12, 1.55, .2, .3]], rw = L ? [0, 2, 4, 6, 8] : B.map((_, i) => i);
  g.loft(rw.map((i) => { const [x, y, a, b] = B[i], s = []; for (let k = 0; k < n; k++) { const t = -(k / n) * TAU; s.push([x, y + Math.cos(t) * b, Math.sin(t) * a]); } return s; }), { capStart: true, capEnd: true, flip: true });
  const leg = (P, r) => g.tube(P, (t) => r * (1 - .52 * Math.min(1, t * 1.5)) + (t > .9 ? r * .22 : 0), L ? 4 : 8);
  leg([[-.72, 1.1, .24], [-.8, .72, .27], [-.84, .35, .27], [-1.02, .08, .27], [-1.2, .07, .27]], .21); leg([[-.6, 1.1, -.24], [-.5, .72, -.27], [-.42, .38, -.27], [-.5, .08, -.27], [-.66, .07, -.27]], .21);
  leg([[.85, 1.0, .24], [.98, .7, .28], [.72, .4, .28], [.7, .08, .28], [.52, .07, .28]], .26); leg([[.9, 1.0, -.24], [1.12, .72, -.28], [1.02, .4, -.28], [1.1, .08, -.28], [.92, .07, -.28]], .26);
  // mane and head
  g.sphere(1, L ? 7 : 16, L ? 5 : 11, { sx: .42, sy: .5, sz: .43, x: -1.12, y: 1.72, z: 0 });
  if (!L) for (let k = 0; k < 16; k++) { const a = k / 16 * TAU, q = k % 2 ? .4 : .46; g.sphere(.14, 6, 5, { sx: 1.1, x: -1.24, y: 1.76 + Math.cos(a) * q * 1.05, z: Math.sin(a) * q * .92 }); }
  g.sphere(1, L ? 6 : 12, L ? 4 : 9, { sx: .3, sy: .29, sz: .25, x: -1.45, y: 1.84, z: 0 }); g.sphere(1, L ? 5 : 10, L ? 3 : 7, { sx: .2, sy: .15, sz: .16, x: -1.68, y: 1.74, z: 0 });
  if (!L) for (const s of [-1, 1]) { g.sphere(.07, 6, 5, { x: -1.36, y: 2.12, z: s * .2 }); }
  g.tube([[1.1, 1.3, 0], [1.42, 1.1, .02], [1.72, 1.12, .04], [2.02, 1.32, .02], [2.36, 1.34, 0]], (t) => .06 + (t > .85 ? .07 : 0), L ? 4 : 7);
  if (wings) for (const s of [-1, 1]) { g.push().translate(-.55, 1.42, s * .26).rotateX(s * .5).rotateY(0);
    const W = [[0, 0], [-.12, .4], [-.02, .8], [.22, 1.12], [.6, 1.3], [1.05, 1.34], [1.5, 1.25], [1.32, 1.1], [1.52, .98], [1.24, .88], [1.36, .7], [1.05, .64], [1.1, .46], [.78, .42], [.7, .2], [.4, .1]]; g.extrude(L ? W.filter((_, i) => i % 3 === 0 || i === 6) : W, .09, { z0: -.045, bevel: L ? 0 : .02 }); g.pop(); }
  if (book) { g.push().translate(-1.2, .16, .27).rotateZ(.35); g.box(.42, .07, .5); g.pop(); }
  return g;
}
export function obelisk(g, h, w, L = 0) {
  if (L) return g.push().rotateY(Math.PI / 4).cyl(w * .7, w * .12, h, 4).pop();
  g.box(w * 1.4, h * .07, w * 1.4, { skip: 'u' }); g.box(w * 1.1, h * .16, w * 1.1, { y: h * .07 }); g.box(w * 1.35, h * .04, w * 1.35, { y: h * .23 });
  g.push().translate(0, h * .27, 0).rotateY(Math.PI / 4); g.lathe([[w * .62, 0], [w * .26, h * .64], [0, h * .7]], 4, { crease: .1 }); g.pop(); return g.sphere(w * .19, 8, 6, { y: h * .985 });
}
/** wrought-iron / gilded cross with ball, total height h; arms along x */
export function cross(g, h, L = 0, { stars = false } = {}) {
  g.sphere(h * .1, L ? 5 : 10, L ? 4 : 7, { y: h * .1 }); const t = h * .035; g.box(t, h * .85, t, { y: h * .15 }); g.box(h * .46, t, t, { y: h * .66 });
  if (!L) { for (const [x, y] of [[-.23, .675], [.23, .675], [0, 1]]) g.sphere(h * .045, 6, 5, { x: x * h, y: y * h }); if (stars) for (const s of [-1, 1]) { g.push().translate(0, h * .675, 0).rotateZ(s * .785); g.box(h * .32, t * .6, t * .6, { cy: true }); g.pop(); } }
  return g;
}

// ---- domes -------------------------------------------------------------------------------------------------------------
/** Sheeted dome with raised standing seams. prof: [[r,y]...] bottom to top. ribs = number of seams (0 none), hoops = horizontal lap joints */
export function ribbed(g, prof, ribs, L = 0, { w = .13, h = .1, seg = 0 } = {}) {
  const S = seg || (L ? Math.min(24, Math.max(10, Math.round(ribs / 3))) : Math.max(24, ribs)); const P = L ? prof.filter((_, i) => i % 2 === 0 || i === prof.length - 1) : prof;
  g.lathe(P, S, { crease: .9 }); if (L || !ribs) return g;
  const N = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
  for (let k = 0; k < ribs; k++) { g.push().rotateY((k + .5) / ribs * TAU);
    for (const s of [-1, 1]) g.grid(1, P.length - 1, (u, v) => { const i = Math.round(v * (P.length - 1)), [r, y] = P[i], [nr, ny] = N[i], ww = Math.min(w, r * .05 + .02), q = s > 0 ? 1 - u : u, hh = q * h; return [s * (1 - q) * ww / 2, y + ny * (hh - .01), r + nr * (hh - .01)]; });
    g.pop(); }
  return g;
}
/** elliptical dome profile from radius R at y=0 to radius r1 at y=H, with a small bell-cast kick at the foot */
export function domeProfile(R, H, r1 = 0, n = 16, kick = .03) {
  const c = r1 / R, s = Math.sqrt(1 - c * c), B = H / s, o = [], end = Math.acos(c); if (kick) o.push([R * (1 + kick), 0], [R * (1 + kick * .3), H * .025]);
  for (let i = 0; i <= n; i++) { const t = end * i / n; o.push([R * Math.cos(t) * (1 - kick * .2 * (1 - i / n)), H * .045 * (kick ? 1 - i / n : 0) + B * Math.sin(t)]); }
  return o;
}
/** onion cap used on San Marco's domes and small finials. R = max radius */
export const onionProfile = (R, H) => [[R * .55, 0], [R * .86, H * .07], [R, H * .19], [R * .95, H * .31], [R * .74, H * .44], [R * .45, H * .56], [R * .24, H * .68], [R * .12, H * .82], [R * .05, H]];

/** ring of small columns/piers carrying a lantern. returns nothing; y0 base, h height */
export function colonnette(g, n, R, y0, h, r, L = 0, o = {}) { for (let k = 0; k < n; k++) face(g, (k + (o.half ? .5 : 0)) / n * TAU, R, () => column(g, h, r, L, { seg: L ? 5 : 10, cap: 'simple', plinth: false, ...o }), 0, y0); return g; }

export { foilOutline };
