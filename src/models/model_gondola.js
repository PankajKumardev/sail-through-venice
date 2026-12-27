// Gondola boat geometry (everything except the gondolier). DOM-free. Offsets follow measured surveys of the
// contemporary squerariol hull: 10.85 m overall, 1.42 m beam, flat rockered bottom, hull bowed 12 cm to port of the
// line joining the two posts, so the port side is 24 cm wider than the starboard side at the master frame.
import { Geo, MAT, rng, TAU } from '../core/kit.js';
import { Hull } from './model_hull.js';
import { add, sub, mul, mad, dot, cross, norm, len, mix, mix3, clamp, smooth, spline, curve, sample, hue, sweep3, roundProfile, relief, Sculpt, surfaceNets, putMesh, polySDF, smoothOutline, cushion } from './model_util.js';

const K = .9945, ROWS = [ // zSheer ySheer zBottom yBottom beam centre bottomBeam bulge
  [-5.26, 1.120, -5.265, 1.09, .030, 0, .028, 0], [-5.02, 1.018, -5.325, .86, .150, 0, .030, .004], [-4.70, .908, -5.270, .64, .275, -.003, .034, .012],
  [-4.30, .805, -5.020, .45, .425, -.012, .046, .022], [-3.80, .712, -4.450, .275, .600, -.030, .100, .030], [-3.2, .628, -3.60, .105, .800, -.052, .270, .034],
  [-2.4, .548, -2.60, -.040, 1.030, -.083, .535, .036], [-1.4, .487, -1.50, -.125, 1.265, -.110, .790, .036], [-.3, .457, -.30, -.160, 1.412, -.120, .955, .036],
  [.7, .463, .70, -.145, 1.400, -.118, .945, .036], [1.7, .508, 1.75, -.085, 1.240, -.100, .800, .036], [2.6, .600, 2.75, .020, .985, -.073, .560, .034],
  [3.4, .730, 3.65, .195, .710, -.046, .300, .030], [4.1, .890, 4.40, .450, .450, -.022, .120, .024], [4.7, 1.075, 4.92, .750, .245, -.008, .055, .012],
  [5.15, 1.245, 5.25, 1.060, .105, -.001, .036, .004], [5.42, 1.370, 5.43, 1.345, .034, 0, .030, 0],
].map((r) => [r[0] * K, r[1], r[2] * K, ...r.slice(3)]);
export const GH = new Hull(ROWS);
export const FLOOR = .045, FORE = -1.92, AFT = 2.12;
const BLACK = 0x0b0b0d, BRASS = 0xffffff, STEEL = 0xdfe3e6, RED = 0x8e0f1a, VELVET = 0x7a0a15, STRIP = 0xe2d6b8;

// ---- pitched decks ---------------------------------------------------------------------------
const rise = (z) => (z < 0 ? mix(.016, .085, smooth(-5.2, -1.9, z)) : mix(.075, .018, smooth(2.0, 5.1, z)));
/** deck surface: s -1 port edge .. +1 starboard edge, ridge at 0 */
export function deck(z, s, lift = 0) {
  const u = GH.uz(z), h = GH.bs(u) / 2 - .014, y = GH.ys(u) + .004 + rise(z) * (1 - Math.sqrt(s * s + .0012)); const p = [GH.cx(u) + s * h, y, z];
  return lift ? mad(p, deckN(z, s), lift) : p;
}
export function deckN(z, s) { const e = .004, a = sub(deck(z, Math.min(1, s + e)), deck(z, Math.max(-1, s - e))), b = sub(deck(z + e, s), deck(z - e, s)); const n = norm(cross(b, a)); return n[1] < 0 ? mul(n, -1) : n; }
/** moulding laid along a polyline of [z, s] deck coordinates */
function deckLine(g, zs, prof, { closed = false, lift = 0, ...o } = {}) {
  const P = zs.map(([z, s]) => deck(z, s, lift)), N = zs.map(([z, s]) => deckN(z, s)), n = P.length;
  const O = P.map((p, i) => { const a = P[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = P[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]; return norm(cross(N[i], norm(sub(b, a)))); });
  return sweep3(g, P, O, N, prof, { closed, crease: 1.2, ...o });
}
const line = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => [mix(a[0], b[0], i / n), mix(a[1], b[1], i / n)]);
/** closed panel frame between two z lines and two s lines */
const frame = (z0, z1, s0, s1, nz, v = 0) => [...line([z0, s0], [z1 + v * (1 - Math.abs(s0)), s0], nz), ...line([z1 + v * (1 - Math.abs(s0)), s0], [z1 + v * (1 - Math.abs(s1)), s1], 5).slice(1), ...line([z1 + v * (1 - Math.abs(s1)), s1], [z0, s1], nz).slice(1), ...line([z0, s1], [z0, s0], 3).slice(1, -1)];

/** Acanthus rinceau: an undulating stem whose every wave throws off a coiling scroll with leaves and a rosette. */
export function rinceau(g, map, L, W, { a0 = 0, q = 1, h = .011, gold = 0, dir = 1, lobes = 40 } = {}) {
  const X = [], w0 = W(a0); let a = a0 + w0 * .42, k = 0; // lobe centres
  while (a < L - W(a) * .40 && k < lobes) { X.push([a, W(a)]); a += W(a) * .50 + W(Math.min(L, a + W(a) * .9)) * .45; k++; }
  if (!X.length) return;
  let ad = 1; const n = (v) => Math.max(4, Math.round(v * q * ad)), seg = q > .8 ? 4 : 2;
  const leaf = (p, ang, ln, wd, bend, hh = h) => { // tapering leaf that curls to one side
    const m = n(7), S = []; let x = p[0], y = p[1], t = ang; for (let i = 0; i <= m; i++) { S.push([x, y]); t += bend / m * (.4 + 1.6 * i / m); x += Math.cos(t) * ln / m; y += Math.sin(t) * ln / m; }
    relief(g, map, S, (v) => wd * Math.sin(Math.PI * Math.min(1, .10 + .90 * v) ** .75) + .0006, (v) => hh * (1 - .45 * v), { seg, groove: q > .8 ? .35 : 0 });
  };
  X.forEach(([cx, w], i) => {
    ad = clamp(w / .34, .55, 1); const sg = (i % 2 ? -1 : 1) * dir, R = w * .43, m = n(32), tw = w * .040, S = [];
    // wave stem into this lobe, springing off the previous one
    const pr = X[i - 1]; if (pr) { const A = [pr[0] + pr[1] * .43, 0], B = [cx - R, 0], pk = n(6), s2 = []; for (let j = 0; j <= pk; j++) { const t = j / pk; s2.push([mix(A[0], B[0], t), 0]); } if (B[0] > A[0] + .004) relief(g, map, s2, () => tw * 1.05, () => h * .9, { seg }); }
    // over the top, round and into the eye
    for (let j = 0; j <= m; j++) { const t = j / m, an = Math.PI - t * TAU * 1.62, r = R * (1 - .10 * t) * Math.pow(1 - t * .82, .92); S.push([cx + Math.cos(an) * r, sg * Math.sin(an) * r]); }
    relief(g, map, S, (t) => tw * (1.15 - .55 * t), (t) => h * (1.05 - .25 * t), { seg });
    // leaves thrown outward, one per ~50 degrees
    const LN = q > .8 ? (w > .16 ? 9 : 6) : 4; for (let j = 0; j < LN; j++) {
      const t = .06 + j / LN * .60, an = Math.PI - t * TAU * 1.62, r = R * (1 - .10 * t) * Math.pow(1 - t * .82, .92), p = [cx + Math.cos(an) * r, sg * Math.sin(an) * r], tan = Math.atan2(-Math.cos(an) * sg, Math.sin(an));
      const outw = j % 2 ? -1 : 1, room = t < .42 && outw > 0 ? .19 : .16; leaf(p, tan + sg * outw * .55, w * (room + .035) * (1 - t * .35), w * .046, sg * outw * 1.5, h * 1.15);
    }
    // corner sprays between lobes
    const cr = cx + w * .47; if (cr < L) for (const s of [1, -1]) { leaf([cr - w * .02, s * w * .06], s * 1.2, w * .36, w * .044, -s * .9); leaf([cr + w * .02, s * w * .08], s * 1.75, w * .32, w * .040, s * 1.0); }
    // rosette in the eye
    const e = S[m], pn = q > .8 ? 6 : 4; if (gold) { g.push(); g.mat(MAT.gold, BRASS, { a: .8 }); }
    for (let j = 0; j < pn; j++) { const an = j / pn * TAU + i; leaf([e[0] + Math.cos(an) * w * .012, e[1] + Math.sin(an) * w * .012], an, w * .092, w * .030, .25, h * 1.2); }
    const M = map(...e), rr = w * .024; g.push(); const c = mad(M.p, M.n, h * .7); g.translate(...c); g.sphere(rr, q > .8 ? 8 : 5, q > .8 ? 6 : 4); g.pop(); if (gold) g.pop();
  });
}
/** map a flat panel (a metres along +-z from z0, b metres across) onto the deck */
const panelMap = (z0, dz, sc) => (a, b) => { const z = z0 + a * dz, u = GH.uz(z), s = sc + b / (GH.bs(u) / 2 - .014); return { p: deck(z, s), n: deckN(z, s) }; };

function foredeck(g, q) {
  const zB = -5.19, V = .15, edge = (s) => FORE + V * (1 - Math.abs(s)), hi = q >= .8, nz = hi ? 46 : 18, ns = hi ? 16 : 6;
  g.mat(MAT.lacquer, BLACK); g.grid(ns, nz, (a, b) => { const s = a * 2 - 1; return deck(mix(zB, edge(s), 1 - (1 - b) ** 1.15), s); }, { flip: true });
  const S0 = .15, S1 = .80, zP = -4.72, zE = FORE - .20;
  for (const sd of [-1, 1]) {
    // border moulding along the sheer, sunk-panel frames and brass fillets
    g.mat(MAT.lacquer, BLACK); deckLine(g, line([zB, sd * .93], [FORE - .16, sd * .93], hi ? 44 : 12), roundProfile(.013, .013, hi ? 6 : 3), { closedProfile: false });
    deckLine(g, frame(zP, zE, sd * S0, sd * S1, hi ? 30 : 8, V), roundProfile(.010, .011, hi ? 6 : 3), { closed: true, closedProfile: false });
    if (hi) { g.mat(MAT.gold, BRASS, { a: .75 }); deckLine(g, frame(zP + .05, zE - .025, sd * (S0 + .045), sd * (S1 - .045), 30, V), roundProfile(.0026, .0030, 3), { closed: true, closedProfile: false }); }
    g.mat(MAT.lacquer, BLACK); const z0 = zE - .02 + V * .5, L = z0 - zP - .16, sc = sd * (S0 + S1) / 2; rinceau(g, panelMap(z0, -1, sc), L, (a) => { const u = GH.uz(z0 - a); return (GH.bs(u) / 2 - .014) * (S1 - S0) * .84; }, { q, h: .0140, gold: 1, dir: sd, a0: .03, lobes: hi ? 40 : 4 });
  }
  // ridge band
  g.mat(MAT.lacquer, BLACK); deckLine(g, line([zB + .1, 0], [edge(0) - .17, 0], hi ? 50 : 12), [[.020, -.004], [.020, .006], [.014, .011], [-.014, .011], [-.020, .006], [-.020, -.004]], { crease: .4 });
  if (hi) for (const s of [-1, 1]) { g.mat(MAT.gold, BRASS, { a: .75 }); const P = line([zB + .3, 0], [edge(0) - .17, 0], 50).map(([z]) => { const h = GH.bs(GH.uz(z)) / 2; return [z, s * .027 / h]; }); deckLine(g, P, roundProfile(.0026, .003, 3), { closedProfile: false }); }
  // the fiubon: raised carved cross-band with its apex toward the seats
  const bz = (s, t) => edge(s) - .17 * (1 - t), lift = .016;
  g.mat(MAT.lacquer, BLACK); g.grid(ns, 4, (a, b) => { const s = a * 1.98 - .99; return deck(bz(s, b), s, lift); }, { flip: true });
  for (const t of [0, 1]) { const P = sample((x) => { const s = x * 1.98 - .99; return [bz(s, t), s]; }, hi ? 28 : 10); g.mat(MAT.lacquer, BLACK); deckLine(g, P, roundProfile(.012, .010, hi ? 8 : 5, true), { lift: .012 }); if (hi) { g.mat(MAT.gold, BRASS, { a: .8 }); deckLine(g, P.map(([z, s]) => [z + (t ? -.021 : .021), s]), roundProfile(.0022, .003, 4), { lift, closedProfile: false }); } }
  g.mat(MAT.lacquer, BLACK); const W = () => .115;
  for (const sd of [-1, 1]) { const h = GH.bs(GH.uz(FORE)) / 2 - .014; rinceau(g, (a, b) => { const s = sd * clamp(.10 + a / h, 0, .985), z = bz(s, .5) + b; return { p: deck(z, s, lift), n: deckN(z, s) }; }, h * .86, W, { q: hi ? .81 : q * .8, h: .010, gold: 1, dir: sd, a0: .0, lobes: hi ? 9 : 2 }); }
  // drop face of the band above the cockpit, with a brass bead
  g.mat(MAT.lacquer, BLACK); g.grid(ns, 2, (a, b) => { const s = a * 1.9 - .95, p = deck(edge(s), s, lift); return [p[0], p[1] - .11 * b, p[2] + .002]; }, { flip: true });
  if (hi) { g.mat(MAT.gold, BRASS, { a: .8 }); g.tube(sample((x) => { const s = x * 1.8 - .9, p = deck(edge(s), s, lift); return [p[0], p[1] - .098, p[2] + .004]; }, 24), .0045, 5); }
}
function afterdeck(g, q) {
  const zE = 5.24, V = -.13, edge = (s) => AFT + V * (1 - Math.abs(s)), hi = q >= .8, nz = hi ? 36 : 14, ns = hi ? 14 : 6;
  g.mat(MAT.lacquer, BLACK); g.grid(ns, nz, (a, b) => { const s = a * 2 - 1; return deck(mix(edge(s), zE, b), s); }, { flip: true });
  for (const sd of [-1, 1]) {
    g.mat(MAT.lacquer, BLACK); deckLine(g, line([AFT + .15, sd * .92], [zE, sd * .92], hi ? 44 : 12), roundProfile(.012, .012, hi ? 8 : 4), { closedProfile: false });
    for (const [z0, z1, s1] of [[2.28, 2.68, .62], [3.86, 5.02, .78]]) {
      g.mat(MAT.lacquer, BLACK); deckLine(g, frame(z0, z1, sd * .17, sd * s1, hi ? 12 : 4), roundProfile(.009, .010, hi ? 7 : 4), { closed: true, closedProfile: false });
      rinceau(g, panelMap(z0, 1, sd * (.17 + s1) / 2), z1 - z0 - .02, (a) => (GH.bs(GH.uz(z0 + a)) / 2) * (s1 - .17) * .88, { q: hi ? .82 : q * .8, h: .012, gold: 1, dir: sd, a0: .015, lobes: hi ? 20 : 1 });
    }
  }
  g.mat(MAT.lacquer, BLACK); deckLine(g, line([AFT + .02, 0], [2.70, 0], 10), [[.017, -.004], [.017, .005], [.012, .009], [-.012, .009], [-.017, .005], [-.017, -.004]], { crease: .4 }); deckLine(g, line([3.78, 0], [5.15, 0], 10), [[.014, -.004], [.014, .005], [.010, .008], [-.010, .008], [-.014, .005], [-.014, -.004]], { crease: .4 });
  const P = sample((x) => { const s = x * 1.98 - .99; return [edge(s) + .008, s]; }, hi ? 24 : 8); deckLine(g, P, roundProfile(.013, .012, hi ? 8 : 5, true), { lift: .004 }); if (hi) { g.mat(MAT.gold, BRASS, { a: .8 }); deckLine(g, P.map(([z, s]) => [z + .024, s]), roundProfile(.0022, .003, 4), { closedProfile: false }); }
  g.mat(MAT.lacquer, BLACK); g.grid(ns, 2, (a, b) => { const s = a * 1.9 - .95, p = deck(edge(s), s); return [p[0], p[1] - .12 * b, p[2] - .002]; });
  // rowing platform with carpet, set to port; the pontapie wedge braces the forward foot
  platform(g, q);
}
/** The gondolier's stage: top height and extent are shared with the rower's feet. */
export const STAGE = { x: -.205, z: 3.23, w: .40, d: .98, y: .785 };
function platform(g, q) {
  const { x, z, w, d, y } = STAGE, hi = q >= .8; g.push(); g.translate(x, y, z);
  g.mat(MAT.mahogany, 0x5a3420, { a: .8 }); g.box(w, .020, d, { y: -.026, bevel: .005 });
  for (const sx of [-1, 1]) for (const e of [-.36, .0, .36]) g.box(.035, .11, .05, { x: sx * (w / 2 - .06), z: e, y: -.135 });
  g.mat(MAT.cloth, RED, { a: 1 }); g.grid(hi ? 10 : 2, hi ? 18 : 4, (a, b) => [(a - .5) * (w - .02), -.004 + .0016 * Math.sin(a * 9 + b * 14), (b - .5) * (d - .02)], { flip: true });
  g.mat(MAT.cloth, 0xc79a3c); for (const s of [-1, 1]) { g.box(.012, .0035, d - .05, { x: s * (w / 2 - .035), y: -.004 }); g.box(w - .058, .0035, .012, { z: s * (d / 2 - .035), y: -.004 }); }
  g.mat(MAT.mahogany, 0x6a3d22, { a: .8 }); g.push(); g.translate(-.09, -.004, -.40); g.rotateX(.42); g.box(.20, .018, .13, { bevel: .004 }); g.pop();
  g.pop();
}

// ---- hull with its mouldings -----------------------------------------------------------------
function hull(g, q) {
  const hi = q >= .8, nu = hi ? 140 : 46, n = hi ? 104 : 32, m = hi ? 6 : 3;
  g.mat(MAT.lacquer, BLACK); GH.skin(g, nu, hi ? 12 : 4, { nb: hi ? 3 : 1 });
  for (const s of [-1, 1]) {
    g.mat(MAT.metal, STRIP, { a: .78 }); GH.strake(g, s, .006, roundProfile(.0085, .0075, m), { u0: .004, u1: .992, n, off: .004, closedProfile: false }); // brass-and-steel sheer strip
    g.mat(MAT.lacquer, BLACK); GH.strake(g, s, .038, roundProfile(.013, .019, m), { u0: .010, u1: .985, n, off: 0, closedProfile: false });
    GH.strake(g, s, .105, roundProfile(.010, .013, m), { u0: .026, u1: .965, n, closedProfile: false });
    g.mat(MAT.metal, STRIP, { a: .72 }); GH.strake(g, s, .121, roundProfile(.0055, .0045, hi ? 6 : 3), { u0: .028, u1: .955, n, off: .001, closedProfile: false });
    if (hi) { g.mat(MAT.lacquer, BLACK); for (const v of [.32, .62]) { const N = 80, P = [], O = [], U = []; for (let i = 0; i <= N; i++) { const u = .05 + .9 * i / N; P.push(GH.side(u, s, v)); O.push(GH.nrm(u, s, v)); U.push([0, 1, 0]); } sweep3(g, P, O, U, roundProfile(.0022, .0035, 3), { closedProfile: false, crease: 9 }); } }
  }
}
function cockpit(g, q) {
  const hi = q >= .8, ua = GH.uz(FORE - .15), ub = GH.uz(AFT + .15), nz = hi ? 40 : 10;
  g.mat(MAT.lacquer, BLACK, { a: .6 }); GH.skin(g, nz, hi ? 6 : 2, { u0: ua, u1: ub, inset: .028, inner: true, bottom: false, v0: .05, v1: .98 });
  // floor boards (pagioli) and carpet
  const F = (z) => { const u = GH.uz(z), a = GH.chine(u, -1)[0], b = GH.chine(u, 1)[0]; return [a - .02, b + .02]; };
  const fy = (z) => Math.max(FLOOR, GH.yb(GH.uz(z)) + .045);
  g.mat(MAT.mahogany, 0x3a2418, { a: .6 }); g.grid(2, nz, (a, b) => { const z = mix(FORE - .1, AFT + .1, b), [p, r] = F(z); return [mix(p, r, a), fy(z), z]; }, { flip: true });
  const z0 = -1.80, z1 = .78, cw = (z, a) => { const [p, r] = F(z); return mix(p + .06, r - .06, a); };
  g.mat(MAT.cloth, RED); g.grid(hi ? 14 : 3, hi ? 40 : 8, (a, b) => { const z = mix(z0, z1, b); return [cw(z, a), fy(z) + .012 + .0025 * Math.sin(a * 11 + z * 7) * Math.sin(z * 5), z]; }, { flip: true });
  g.mat(MAT.cloth, 0xc08f36); for (const e of [.045, .955]) g.grid(1, hi ? 40 : 8, (a, b) => { const z = mix(z0 + .05, z1, b); return [cw(z, e) + (a - .5) * .022, fy(z) + .0165, z]; }, { flip: true });
  g.grid(hi ? 14 : 3, 1, (a, b) => [cw(z0 + .06, .045 + a * .91), fy(z0) + .0165, z0 + .05 + b * .022], { flip: true });
  // bulkheads closing the ends under the decks
  g.mat(MAT.lacquer, BLACK, { a: .5 }); for (const [z, f] of [[FORE - .10, false], [AFT + .12, true]]) { const u = GH.uz(z); g.grid(6, 5, (a, b) => { const v = .02 + b * .97, p = GH.side(u, -1, v, .02), r = GH.side(u, 1, v, .02); return [mix(p[0], r[0], a), p[1], z]; }, { flip: f }); }
  if (hi) for (let i = 0; i < 13; i++) { const z = -1.65 + i * .29, u = GH.uz(z); for (const s of [-1, 1]) { const P = [], O = [], U = []; for (let k = 0; k <= 6; k++) { const v = .06 + k / 6 * .86; P.push(GH.side(u, s, v, .03)); O.push(mul(GH.nrm(u, s, v), -1)); U.push([0, 0, 1]); } sweep3(g, P, O, U, [[0, -.012], [.024, -.010], [.028, 0], [.024, .010], [0, .012]], { closedProfile: false, crease: .5 }); } }
  // side decks (coverta laterale): 15 cm boards with a rolled inner edge, brass fillet
  const sd = (s, n) => { const P = [], O = [], U = []; for (let i = 0; i <= n; i++) { const z = mix(FORE - .16, AFT + .14, i / n), u = GH.uz(z); P.push(GH.sheer(u, s, .004, 0)); O.push([s, 0, 0]); U.push([0, 1, 0]); } return [P, O, U]; };
  for (const s of [-1, 1]) {
    const [P, O, U] = sd(s, hi ? 44 : 12); g.mat(MAT.lacquer, BLACK); sweep3(g, P, O, U, [[0, -.02], [0, .004], [-.006, .009], [-.140, .014], [-.152, .010], [-.156, 0], [-.150, -.012], [-.140, -.018]], { crease: .55 });
    if (hi) { g.mat(MAT.gold, BRASS, { a: .75 }); for (const e of [-.022, -.128]) sweep3(g, P.map((p, i) => [p[0] + O[i][0] * e, p[1] + .0095 + (e < -.1 ? .004 : 0), p[2]]), O, U, roundProfile(.0022, .0022, 4, true), { crease: 9 }); }
  }
}

// ---- iron work -------------------------------------------------------------------------------
/** bend the flat faces of a plate very slightly so polished steel catches a sliding highlight */
function dish(g, from, c, k) { for (let i = from; i < g.vertexCount; i++) if (Math.abs(g.n[i * 3]) > .98) { const s = Math.sign(g.n[i * 3]), n = norm([s, (g.p[i * 3 + 1] - c[1]) * k[1], (g.p[i * 3 + 2] - c[2]) * k[2]]); g.n[i * 3] = n[0]; g.n[i * 3 + 1] = n[1]; g.n[i * 3 + 2] = n[2]; } }
function plate(g, o, th, bevel, y) { const b = g.vertexCount; g.push(); g.rotateY(Math.PI / 2); g.extrude(o, th / 2, { bevel, back: false, crease: .6 }); g.scale(1, 1, -1); g.extrude(o, th / 2, { bevel, back: false, crease: .6 }); g.pop(); dish(g, b, y, [0, .55, .9]); }
export const FERRO_TOP = 1.60;
function ferro(g, q) {
  const hi = q >= .8, stem = (u) => [-GH.zb(u), GH.yb(u)], at = (u, d) => { const e = .002, a = stem(Math.max(0, u - e)), b = stem(u + e), t = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...t), n = [-t[1] / l, t[0] / l], p = stem(u); return [p[0] + n[0] * d, p[1] + n[1] * d]; };
  // u at which the stem passes a given height (stem descends from the tip)
  const uy = (y) => { let a = 0, b = .2; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (GH.yb(m) > y) a = m; else b = m; } return a; };
  const N = hi ? 22 : 9, uE = uy(.30), front = [], back = [], fw = (u) => .055 * mix(1, .35, smooth(uy(.62), uE, u)), F = (y) => at(uy(y), fw(uy(y)))[0];
  for (let i = 0; i <= N; i++) { const u = mix(uE, uy(.640), i / N); front.push(at(u, fw(u))); }
  for (let i = 0; i <= N + 4; i++) { const u = mix(uy(1.045), uE, i / (N + 4)); back.push(at(u, -.014)); }
  const tip = 5.4975 * K, o = [...front], r = .004;
  for (let i = 5; i >= 0; i--) { const t = 1.140 - .0865 * i, b = t - .050; o.push([F(b), b], [tip - r, b], [tip, b + r], [tip, t - r], [tip - r, t], [F(t), t]); }
  const L = .008, sm = (P, k) => sample(curve(P), k).map((p) => [p[0] * K, p[1] + L]);
  o.push(...sm([[5.332, 1.150], [5.345, 1.168], [5.368, 1.182], [5.400, 1.188], [5.434, 1.180], [5.458, 1.159], [5.467, 1.146]], hi ? 14 : 6));
  o.push(...sm([[5.473, 1.1425], [5.487, 1.147], [5.4955, 1.163]], 3)); o.push(...sm([[5.4965, 1.180], [5.4925, 1.29], [5.488, 1.387], [5.482, 1.48], [5.4755, 1.575]], hi ? 8 : 3));
  o.push(...sm([[5.473, 1.5885], [5.466, 1.592], [5.408, 1.578], [5.3435, 1.546], [5.279, 1.505], [5.223, 1.453], [5.186, 1.40], [5.164, 1.34], [5.156, 1.276], [5.162, 1.211], [5.174, 1.160], [5.176, 1.133]], hi ? 30 : 10));
  o.push(...[[5.046, 1.133], [5.042, 1.129], [5.042, 1.084], [5.046, 1.080], [5.190, 1.080], [5.205, 1.064]].map((p) => [p[0] * K, p[1] + L]), ...back);
  g.mat(MAT.metal, STEEL, { a: .97 }); plate(g, o.filter((p, i) => !i || Math.hypot(p[0] - o[i - 1][0], p[1] - o[i - 1][1]) > .0004), .026, .0085, [0, 1.15, -5.3]);
  if (hi) { // three little leaves between the teeth, engraved bosses at the neck
    for (const s of [-1, 1]) { g.mat(MAT.gold, BRASS, { a: .9 }); for (const [y, z] of [[1.20, -5.255], [1.028, -5.29], [.86, -5.335], [.70, -5.315]]) g.at(s * .0132, y, z * K, () => { g.rotateZ(-s * Math.PI / 2); g.lathe([[.009, 0], [.0085, .002], [.0045, .0055], [0, .0065]], 14); }); }
  }
  // stern iron: strip up the after post ending in the risso
  const v = (u) => [GH.zb(u), GH.yb(u)], ub = GH.uz(4.35), A = [], B = [], ns = hi ? 26 : 8, no = (u, d) => { const a = v(u - .002), b = v(Math.min(1, u + .002)), t = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...t), p = v(u); return [p[0] + t[1] / l * d, p[1] - t[0] / l * d]; };
  for (let i = 0; i <= ns; i++) { const u = mix(ub, .998, i / ns); A.push(no(u, mix(.010, .030, i / ns))); B.push(no(u, -.012)); }
  const T = [5.43 * K, 1.37], ris = curve([[T[0] + .035, T[1] - .02], [T[0] + .055, T[1] + .05], [T[0] + .052, T[1] + .105], [T[0] + .020, T[1] + .135], [T[0] - .018, T[1] + .122], [T[0] - .028, T[1] + .090], [T[0] - .008, T[1] + .072], [T[0] + .008, T[1] + .088]]), inn = curve([[T[0] + .004, T[1] + .094], [T[0] - .006, T[1] + .082], [T[0] - .018, T[1] + .092], [T[0] - .010, T[1] + .113], [T[0] + .016, T[1] + .120], [T[0] + .036, T[1] + .098], [T[0] + .034, T[1] + .05], [T[0] + .0, T[1] - .005]]);
  const so = [...A, ...sample(ris, hi ? 26 : 9), ...sample(inn, hi ? 22 : 7), ...B.reverse()].map((p) => [-p[0], p[1]]); g.mat(MAT.metal, STEEL, { a: .92 }); plate(g, so, .016, .004, [0, 1.2, 5.2]);
}
/** Walnut forcola: the intersection of the two published elevations (cm), rounded and polished. */
const F_SIDE = [[-8.6, 0], [8.7, 0], [9, 4.2], [7.7, 4.7, 1], [8.2, 8.7], [9.3, 13.5], [11, 19.3], [13, 24], [14, 27.4], [13.4, 30.3], [11.5, 33.7], [8.6, 38.5], [7.2, 43.3], [6.7, 48.6], [7, 52.9, 1], [5.8, 53.7, 1], [3.8, 52.2], [1.7, 51.7], [0, 52.8], [-.7, 55], [.3, 57.3], [2.1, 59.0, 1], [-1.4, 60.6], [-5.3, 61.1], [-8.6, 60], [-10.6, 57.2], [-11, 52.9], [-10.4, 48.1, 1], [-7.7, 48.5], [-5.1, 45.9], [-2.9, 41.8], [-.7, 37], [1.4, 32], [2.1, 28], [1.4, 24.6], [-1, 19.3], [-4.3, 12.6], [-8.6, 5.4]];
const F_FRONT = [[-3.9, 0], [6.6, 0], [6.6, 4], [12, 12.4], [17.8, 20], [23.5, 27], [24.9, 29.8], [24.7, 32.7], [22.6, 35.6], [13.5, 43.5], [2, 51.6], [1, 59.5], [-2.2, 60.7], [-4.3, 59.6], [-5.5, 56.7], [-5.7, 51.9], [-5.3, 47.4, 1], [-3.7, 47.3, 1], [-3.2, 39.8], [5.3, 35.8], [8.6, 33.2], [9.7, 30.3], [8.9, 27.7], [6.3, 24], [2, 20], [-2.7, 16.4], [-3.9, 14], [-4.2, 9.7]];
const FS = 1.06; // a tall gondolier's forcola
export const FORCOLA = { z: 2.80, lean: .10, crutch: [.017 * FS, .5475 * FS, -.019 * FS] }; // crutch: [aft, up, outboard] of the notch centre in forcola space
export function forcolaOrigin() { const u = GH.uz(FORCOLA.z), p = GH.sheer(u, 1, .035); return p; }
/** boat-space point the oar pivots on */
export function crutch() { const o = forcolaOrigin(), [a, u, v] = FORCOLA.crutch, c = Math.cos(FORCOLA.lean), s = Math.sin(FORCOLA.lean); return [o[0] + v * c + u * s, o[1] + u * c - v * s, o[2] + a]; }
let forcolaMesh = new Map();
export function forcola(g, q) {
  const cell = q >= .8 ? .0110 : .021; if (!forcolaMesh.has(cell)) {
    const A = polySDF(smoothOutline(F_SIDE, 3).map((p) => [p[0] / 100, p[1] / 100])), B = polySDF(smoothOutline(F_FRONT, 3).map((p) => [p[0] / 100, p[1] / 100])), k = .030;
    forcolaMesh.set(cell, surfaceNets((x, y, z) => { const a = A(z, y), b = B(x, y), h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * .25 - .001; }, [-.07, -.0, -.125], [.26, .62, .15], cell));
  }
  const o = forcolaOrigin(); g.push(); g.translate(...o); g.rotateZ(-FORCOLA.lean); g.push(); g.scale(FS); g.mat(MAT.plain, 0x7d4f2c, { a: .80 }); putMesh(g, forcolaMesh.get(cell), (p) => { const t = p[0] * 60 + p[2] * 22 + p[1] * 9 + 2.2 * Math.sin(p[1] * 17 + p[2] * 9), w = .5 + .5 * Math.sin(t * 2.1) * Math.sin(t * .73 + 1); return [mix(.105, .235, w), mix(.047, .112, w), mix(.018, .044, w)]; }); g.pop();
  g.mat(MAT.lacquer, BLACK); g.box(.15, .05, .23, { x: .012, y: -.03, bevel: .008 }); g.pop();
}
/** Oar with the handle end at +X inboard... built along -X(handle) .. +X(blade); origin = crutch contact. */
export const OAR = { inb: 1.24, out: 3.0 };
export function oarGeo(g, q) {
  const hi = q >= .8, n = hi ? 46 : 16, m = hi ? 14 : 7, L = OAR.inb + OAR.out, B = 1.42; // blade length
  const sec = (t) => { // t metres from handle end -> half sizes [along stroke, vertical]
    const b = smooth(L - B - .15, L - B * .45, t), r = t < .5 ? mix(.0175, .0215, smooth(.02, .5, t)) : mix(.0215, .0255, smooth(.5, 1.4, t)); const tail = t > L - .03 ? Math.sqrt(Math.max(0, 1 - ((t - L + .03) / .03) ** 2)) : 1; const head = t < .02 ? Math.sqrt(1 - (1 - t / .02) ** 2) : 1;
    return [mix(r, .0085, b) * head * Math.max(tail, .2), mix(r, mix(.055, .073, smooth(L - B * .5, L, t)), b) * head * tail];
  };
  const T = []; for (let i = 0; i <= n; i++) { const a = i / n; T.push(a < .06 ? a / .06 * .02 : .02 + (a - .06) / .94 * (L - .02)); }
  const band = (a, b, id, col, o) => { const ks = T.filter((t) => t > a + 1e-4 && t < b - 1e-4), all = [a, ...ks, b]; g.mat(id, col, o); g.grid(m, all.length - 1, (u, v) => { const t = all[Math.round(v * (all.length - 1))], [h, w] = sec(t), an = -u * TAU, c = Math.cos(an), s = Math.sin(an), p = 1 - .12 * smooth(L - B, L, t); return [t - OAR.inb, Math.sign(c) * Math.abs(c) ** p * w, Math.sign(s) * Math.abs(s) ** p * h]; }, { wrapU: true, uv: (u, v) => [all[Math.round(v * (all.length - 1))], u * .16] }); };
  const wood = [MAT.plain, 0xb08a5c, { a: .60 }], x = L - B - .32;
  band(0, x, ...wood); for (let i = 0; i < 6; i++) band(x + i * .035, x + (i + 1) * .035, MAT.plain, i % 2 ? 0xe9e2d0 : 0x9c1420, { a: .7 }); band(x + .21, L, ...wood);
    return g;
}

// ---- brass and gilt --------------------------------------------------------------------------
/** hippocampus: rearing sea-horse with coiled fish tail. About 25 cm tall, faces -Z, base at y=0 */
let horseMesh = new Map();
function horse(g, q) {
  const cell = q >= .8 ? .0054 : .013;
  if (!horseMesh.has(cell)) {
    const S = new Sculpt(.012), c = (p) => p.map((v) => v / 100), path = (P, k = .012) => { for (let i = 1; i < P.length; i++) S.cap(c(P[i - 1]), c(P[i]), P[i - 1][3] / 100, P[i][3] / 100, { k }); };
    path([[0, 5.2, 5.2, .55], [0, 3.9, 6.3, .7], [0, 2.4, 5.6, .85], [0, 1.6, 3.4, 1.05], [0, 2.0, 1.0, 1.35], [0, 3.8, -.9, 1.75], [0, 6.8, -1.7, 2.15], [0, 10.0, -1.6, 2.35], [0, 12.6, -.6, 1.85], [0, 15.6, -.2, 1.45], [0, 18.6, -1.2, 1.30], [0, 20.2, -3.0, 1.30], [0, 19.2, -5.4, .95], [0, 17.6, -7.6, .72], [0, 17.2, -8.3, .70]], .014);
    S.ell(c([0, 10.2, -3.0]), [.021, .026, .018]); S.cap(c([.7, 21.0, -2.2]), c([1.0, 23.2, -1.6]), .0050, .0018, { k: .004 }); S.cap(c([-.7, 21.0, -2.2]), c([-1.0, 23.2, -1.6]), .0050, .0018, { k: .004 }); // ears
    for (const s of [-1, 1]) { path([[s * 1.5, 9.4, -3.0, 1.05], [s * 1.9, 9.8, -6.0, .78], [s * 1.9, 7.4, -7.6, .55], [s * 1.9, 6.4, -9.0, .68]], .006); S.ell(c([s * .95, 19.6, -4.0]), [.004, .0045, .006], { k: .004 }); S.ell(c([s * 1.0, 18.3, -7.6]), [.003, .003, .004], { k: .003 }); }
    for (let i = 0; i < 9; i++) { const t = i / 8, y = mix(21.6, 9.5, t), z = [-.6, .6, 1.5, 1.8, 1.7, 1.4, 1.1, .9, .7][i]; S.ell(c([0, y, z + .6]), [.0032, .0085, .0125], { k: .005, axes: [[1, 0, 0], [0, .8, .6], [0, -.6, .8]] }); } // mane
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = .3 + i * .42; S.cap(c([s * 1.4, 8.2, .6]), c([s * (2.2 + i * .25), 8.2 + Math.sin(a) * 5.2, .8 + Math.cos(a) * 5.0]), .0052, .0014, { k: .005 }); } // fin-wings
    for (let i = 0; i < 5; i++) { const a = -.7 + i * .5; S.cap(c([0, 5.0, 5.0]), c([(i % 2 ? .5 : -.5), 5.2 + Math.cos(a) * 2.9, 5.2 + Math.sin(a) * 2.7]), .0042, .0016, { k: .004 }); } // tail fan
    horseMesh.set(cell, S.mesh(cell, { project: 1 }));
  }
  putMesh(g, horseMesh.get(cell));
}
const shellRadius = (a) => .5 + .5 * Math.cos(a * .9);
/** gilt scallop shell lying in the XY plane, hinge at the origin, opening up */
function shell(g, r, q, depth = .3) {
  const n = q >= .8 ? 44 : 14, m = q >= .8 ? 10 : 4, f = (u, v, s) => { const a = (u - .5) * 2.7, rib = .5 + .5 * Math.cos(u * TAU * 7), R = r * (.10 + .90 * v) * (.93 + .07 * rib) * (.78 + .22 * Math.cos(a * .8)); return [Math.sin(a) * R, Math.cos(a) * R, s * .003 + r * depth * Math.sin(v * 2.2) * (1 - .18 * (a / 1.35) ** 2) + r * .045 * v * rib]; };
  g.grid(n, m, (u, v) => f(u, v, 1), { flip: true }); g.grid(n, m, (u, v) => f(u, v, -1));
}
const curl = (g, c, r0, r1, turns, a0, w, axes, q, sg = 1) => { // free-standing scroll in the plane of axes
  const n = Math.max(6, Math.round(26 * q)); g.tube(Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = a0 + sg * t * turns * TAU, r = mix(r0, r1, t ** .8); return mad(mad(c, axes[0], Math.cos(a) * r), axes[1], Math.sin(a) * r); }), (t) => w * (1.1 - .55 * t), q >= .8 ? 7 : 4);
};
function fittings(g, q) {
  const hi = q >= .8, sg = hi ? 1 : .45;
  // sea-horses on their plinths, one each side deck
  const zH = -.40, uH = GH.uz(zH); for (const s of [-1, 1]) {
    const p = GH.sheer(uH, s, .078, .012); g.push(); g.translate(...p); g.mat(MAT.lacquer, BLACK); g.box(.085, .055, .15, { bevel: .008 }); g.box(.105, .012, .17, { bevel: .003 }); g.box(.098, .010, .163, { y: .053, bevel: .003 });
    g.mat(MAT.gold, BRASS, { a: .95 }); if (hi) for (const d of [-1, 1]) { g.push(); g.translate(d * .0432, .032, 0); g.rotateY(d * Math.PI / 2); shell(g, .02, .5, .2); g.pop(); }
    g.translate(0, .062, .012); g.scale(1.06); horse(g, q); g.pop();
    // pompon and swagged cord running aft to the seat
    const a = [p[0] - s * .01, p[1] + .125, p[2] + .035], b = [s * .50 + (s < 0 ? -.05 : -.045), .60, .70], n = hi ? 26 : 8, R = rng(7); g.mat(MAT.cloth, 0xa01020);
    const P = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [mix(a[0], b[0], t), mix(a[1], b[1], t) - .11 * 4 * t * (1 - t), mix(a[2], b[2], t)]; }); g.tube(P, (t) => .0085 + (hi ? .0018 * Math.sin(t * 190) : 0), hi ? 7 : 4);
    if (hi) { g.mat(MAT.gold, BRASS, { a: .5 }); g.tube(sample((t) => { const i = Math.min(n - 1, Math.floor(t * n)), p0 = mix3(P[i], P[i + 1], t * n - i), an = t * 60; return [p0[0] + Math.cos(an) * .0092, p0[1] + Math.sin(an) * .0092, p0[2]]; }, 150), .0022, 3); }
    for (const [t, r] of [[.05, .036], [.5, .030]]) { const c = P[Math.round(t * n)]; g.mat(MAT.cloth, 0xb01222); g.push(); g.translate(c[0], c[1] - .02, c[2]); g.grid(hi ? 20 : 7, hi ? 12 : 4, (u, v) => { const th = u * TAU, ph = (v - .5) * Math.PI, k = r * (1 + (hi ? .11 * Math.sin(th * 9 + v * 31) * Math.sin(ph * 11 + th * 2) : 0)); return [Math.sin(th) * Math.cos(ph) * k, Math.sin(ph) * k, Math.cos(th) * Math.cos(ph) * k]; }, { wrapU: true }); g.pop(); }
  }
  // brass ball ornaments along the side decks and at the deck corners
  g.mat(MAT.gold, BRASS, { a: .95 }); const fin = [[0, 0], [.017, 0], [.017, .004], [.008, .010], [.006, .018], [.012, .022], [.0165, .031], [.0175, .038], [.0150, .046], [.008, .052], [.004, .056], [.0045, .060], [0, .064]];
  for (const z of [-1.62, 1.86]) for (const s of [-1, 1]) g.at(...GH.sheer(GH.uz(z), s, .078, .013), () => g.lathe(fin, hi ? 18 : 7));
  for (const s of [-.9, .9]) g.at(...deck(FORE - .08, s, .018), () => { g.scale(.8); g.lathe(fin, hi ? 16 : 6); });
  // gilt shell, acanthus mount and pennant at the apex of the foredeck
  { const z = FORE - .02, p = deck(z, 0, .012); g.push(); g.translate(...p); g.mat(MAT.gold, BRASS, { a: .95 }); g.lathe([[0, 0], [.040, 0], [.040, .006], [.026, .016], [.016, .030], [.021, .040], [.014, .055], [.010, .075], [0, .078]], hi ? 22 : 8);
    g.push(); g.translate(0, .034, -.012); g.rotateX(-.95); shell(g, .105, q, .26); g.pop(); g.push(); g.translate(0, .040, .014); g.rotateX(.62); g.rotateY(Math.PI); shell(g, .075, q, .24); g.pop();
    for (const s of [-1, 1]) { curl(g, [s * .052, .036, 0], .032, .007, 1.35, s > 0 ? Math.PI : 0, .0058, [[1, 0, 0], [0, 1, 0]], sg, -s); curl(g, [s * .030, .082, .006], .020, .005, 1.2, s > 0 ? Math.PI : 0, .0042, [[1, 0, 0], [0, 1, .15]], sg, -s); }
    g.tube([[0, .06, 0], [0, .20, .010], [0, .335, .026]], .0042, hi ? 8 : 4); g.at(0, .340, .027, () => g.sphere(.0085, hi ? 12 : 6, hi ? 8 : 4));
    pennant(g, [0, .315, .0245], .20, .125, hi ? 18 : 6); g.pop(); }
  lantern(g, q); vase(g, q);
}
/** Pennon of Venice: crimson with a gold border, streaming aft; only the free end carries wind flex */
function pennant(g, o, L, H, n) {
  const f = (u, v) => { const w = Math.sin(u * 7) * .014 * u; return [o[0] + w, o[1] - v * H * (1 - .22 * u) - u * .012, o[2] + .004 + u * L]; };
  for (const fl of [false, true]) for (let i = 0; i < n; i++) for (const [v0, v1, c] of [[0, .1, 0xd9a63a], [.1, .9, 0x9c1021], [.9, 1, 0xd9a63a]]) { const a = i / n, b = (i + 1) / n, col = i === n - 1 ? 0xd9a63a : c, P = [[a, v0], [b, v0], [b, v1], [a, v1]], ids = P.map(([u, v]) => { g.mat(MAT.cloth, col, { a: .2, flex: .05 * u }); const e = .01, d1 = sub(f(u + e, v), f(u - e, v)), d2 = sub(f(u, v + e), f(u, v - e)); let m = norm(cross(d1, d2)); if (fl) m = mul(m, -1); return g.v(...f(u, v), ...m); }); const nn = cross(sub(f(b, v0), f(a, v0)), sub(f(a, v1), f(a, v0))), m = [g.n[ids[0] * 3], g.n[ids[0] * 3 + 1], g.n[ids[0] * 3 + 2]]; if (dot(nn, m) > 0) { g.f(ids[0], ids[1], ids[2]); g.f(ids[0], ids[2], ids[3]); } else { g.f(ids[0], ids[2], ids[1]); g.f(ids[0], ids[3], ids[2]); } }
}
export const LANTERN = [0, 0, 0];
function lantern(g, q) {
  const hi = q >= .8, z = -4.28, p = deck(z, 0, .008); LANTERN.splice(0, 3, p[0], p[1] + .115, p[2]); g.push(); g.translate(...p); const G = () => g.mat(MAT.gold, BRASS, { a: .9 });
  G(); g.lathe([[0, 0], [.034, 0], [.034, .005], [.020, .012], [.0085, .022], [.0085, .034], [.018, .040], [.040, .046], [.040, .052], [.036, .054], [0, .054]], hi ? 24 : 8);
  const s = 6, r0 = .032, r1 = .040, y0 = .054, y1 = .140, c = (i, r, y) => [Math.sin(i / s * TAU) * r, y, Math.cos(i / s * TAU) * r];
  for (let i = 0; i < s; i++) { g.tube([c(i, r0, y0), c(i, r1, y1)], .0026, hi ? 6 : 3); if (hi) { g.tube([c(i, r1, y1), c(i + 1, r1, y1)], .0024, 5); g.tube([c(i, r0 + .004, (y0 + y1) / 2 - .001), c(i + 1, r0 + .004, (y0 + y1) / 2 - .001)], .0014, 4); } }
  g.mat(MAT.lamp, 0xffc27a, { a: 1 }); g.lathe([[.026, y0], [.027, y0 + .02], [.031, y1 - .008], [.012, y1 - .001]], hi ? 18 : 6);
  G(); g.lathe([[.046, y1 - .002], [.047, y1 + .004], [.036, y1 + .014], [.020, y1 + .034], [.011, y1 + .044], [.013, y1 + .049], [.009, y1 + .054], [.0045, y1 + .058], [.007, y1 + .064], [.0045, y1 + .071], [0, y1 + .073]], hi ? 24 : 6);
  if (hi) for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, d = [Math.sin(a), 0, Math.cos(a)]; curl(g, [d[0] * .046, y1 + .012, d[2] * .046], .010, .003, 1.1, Math.PI, .0022, [d, [0, 1, 0]], .6, -1); }
  g.pop();
}
function vase(g, q) { // cut-glass trumpet with roses, on a bracket at the starboard fore corner of the cockpit
  const hi = q >= .8, p = GH.sheer(GH.uz(-1.30), 1, .085, .014), R = rng(31); g.push(); g.translate(...p); g.mat(MAT.gold, BRASS, { a: .9 }); g.lathe([[0, 0], [.028, 0], [.028, .004], [.012, .010], [.007, .022], [.013, .030], [.022, .062], [.027, .105], [.030, .108], [.027, .110], [.019, .066], [0, .060]], hi ? 22 : 8);
  const N = hi ? 9 : 4; for (let i = 0; i < N; i++) {
    const a = i * 2.4, r = i ? .020 + .014 * R() : 0, t = [Math.cos(a) * r * 1.9, .165 + R() * .05 - r * .8, Math.sin(a) * r * 1.9]; g.mat(MAT.leaf, 0x4a6b2a); g.mat(MAT.plain, 0x35521f, { a: .3 }); g.tube([[Math.cos(a) * r * .3, .09, Math.sin(a) * r * .3], mix3([0, .13, 0], t, .6), t], .0016, 3);
    const col = [0xb5142a, 0xd23a5a, 0xe8a7ae, 0xb5142a][i % 4], rr = .017 + .005 * R(); // rose: nested cupped petals
    g.push(); g.translate(...t); g.rotateZ(-Math.cos(a) * r * 14); g.rotateX(Math.sin(a) * r * 14);
    for (let k = 0; k < (hi ? 3 : 1); k++) { const m = 5 - k, rk = rr * (1 - k * .27); for (let j = 0; j < m; j++) { const b = j / m * TAU + k; g.mat(MAT.cloth, col, { a: .4 }); g.grid(hi ? 4 : 2, hi ? 3 : 2, (u, v) => { const th = b + (u - .5) * 1.7, h = v * 1.45 - .75, q2 = rk * (Math.cos(h * .9) + (v > .8 ? .22 * (v - .8) * 5 : 0)); return [Math.sin(th) * q2, rk * (h * .95 + .35) - (u - .5) ** 2 * rk * .5 * v, Math.cos(th) * q2]; }); g.grid(hi ? 4 : 2, hi ? 3 : 2, (u, v) => { const th = b + (u - .5) * 1.7, h = v * 1.45 - .75, q2 = rk * (Math.cos(h * .9) + (v > .8 ? .22 * (v - .8) * 5 : 0)) - .0006; return [Math.sin(th) * q2, rk * (h * .95 + .35) - (u - .5) ** 2 * rk * .5 * v, Math.cos(th) * q2]; }, { flip: true }); } }
    g.pop();
    if (hi) for (let j = 0; j < 3; j++) { const b = a + j * 2.1, c = [Math.cos(b) * .03, .13 + R() * .03, Math.sin(b) * .03]; for (const f of [false, true]) { g.mat(MAT.plain, 0x3d5f25, { a: .35 }); g.grid(4, 4, (u, v) => { const w = .011 * Math.sin(Math.PI * Math.min(.98, v * .95 + .04)) * (u * 2 - 1); return [c[0] * (1 + v) - Math.sin(b) * w, c[1] + .02 * v - .025 * v * v + Math.abs(u - .5) * .006, c[2] * (1 + v) + Math.cos(b) * w]; }, { flip: f }); } }
  }
  g.pop();
}

// ---- seats -----------------------------------------------------------------------------------
const cabriole = (g, x, z, h, sx, sz, q) => { // black S-curved leg with a gilt knee
  const d = norm([sx, 0, sz]), P = [[0, h, 0], [.022, h * .84, 0], [.020, h * .62, 0], [.004, h * .34, 0], [.000, h * .12, 0], [.012, .010, 0]].map((p) => [x + d[0] * p[0], p[1], z + d[2] * p[0]]); g.mat(MAT.lacquer, BLACK); const c = curve(P); g.tube(sample(c, q >= .8 ? 14 : 5), (t) => mix(.021, .010, smooth(0, .75, t)) + .006 * smooth(.85, 1, t), q >= .8 ? 9 : 4); if (q >= .8) { g.mat(MAT.gold, BRASS, { a: .8 }); const p = c(.2); g.at(p[0] + d[0] * .017, p[1], p[2] + d[2] * .017, () => g.sphere(.010, 8, 6, { sy: 1.6 })); }
};
const tufts = (nx, ny, d) => (a, b) => { let m = 1; for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { const x = (i + (j % 2) * .5) / nx * 2 - 1, y = j / ny * 2 - 1; if (Math.abs(x) > .93 || Math.abs(y) > .93) continue; const r = Math.hypot((a - x) * nx, (b - y) * ny * .8); m = Math.min(m, smooth(0, .75, r)); } return d * (1 - m); };
const fringe = (g, P, h, q) => { // bullion fringe hung from a closed or open path; tiny twisted cords
  const n = P.length, tot = []; for (let i = 0; i < n - 1; i++) { const L = len(sub(P[i + 1], P[i])), m = Math.max(1, Math.round(L / (q >= .8 ? .006 : .03))); for (let k = 0; k < m; k++) tot.push(mix3(P[i], P[i + 1], k / m)); } tot.push(P[n - 1]); const m = tot.length - 1;
  g.mat(MAT.cloth, 0xd2a23e, { a: .5, flex: 0 }); g.grid(m, 2, (u, v) => { const i = Math.round(u * m), p = tot[i], a = tot[Math.max(0, i - 1)], b = tot[Math.min(m, i + 1)], d = norm(sub(b, a)), o = [-d[2], 0, d[0]], k = (i % 2 ? .0032 : -.0012) * (.4 + .6 * v); return [p[0] - o[0] * k, p[1] - h * v - (i % 4 === 0 ? .002 : 0) * v, p[2] - o[2] * k]; }, { flip: false });
};
function loveseat(g, q) {
  const hi = q >= .8; g.push(); g.translate(-.045, FLOOR + .015, .90); const w = .98, d = .50;
  g.mat(MAT.lacquer, BLACK); g.box(w, .235, d, { y: .03, bevel: .01 }); for (const s of [-1, 1]) cabriole(g, s * (w / 2 - .045), -d / 2 + .03, .07, s, -1, q);
  // apron: carved scrolls and gilt bead
  const face = (a, b) => ({ p: [a - .45, .15 + b, -d / 2 - .0005], n: [0, 0, -1] }); if (hi) rinceau(g, face, .90, () => .115, { q: .7, h: .008, gold: 1 });
  g.mat(MAT.gold, BRASS, { a: .85 }); g.tube([[-w / 2, .262, -d / 2 - .003], [w / 2, .262, -d / 2 - .003]], .006, hi ? 7 : 4);
  const PIPE = hi ? [MAT.gold, 0xffffff, .0042] : null;
  g.mat(MAT.cloth, VELVET); for (const s of [-1, 1]) g.at(s * .243, .262, -.012, () => cushion(g, .478, .105, .49, { n: hi ? 20 : 6, puff: .038, r: .030, pipe: PIPE, tuft: hi ? tufts(2, 2, .018) : null }));
  fringe(g, [[w / 2 - .005, .262, -d / 2 - .010], [-w / 2 + .005, .262, -d / 2 - .010]], .062, q);
  // serpentine back, deep-buttoned
  const top = (a) => .845 + .075 * Math.exp(-(((Math.abs(a) - .52) / .30) ** 2)) - .15 * Math.max(0, Math.abs(a) - .74) ** 1.4 * 6 - .012 * Math.exp(-((a / .16) ** 2)), wide = .535, back = (a, t, o) => { const y = mix(.255, top(a), t); return [a * wide * (1 + .03 * Math.sin(t * 3)), y, .175 + .17 * (y - .31) + o + .06 * (1 - a * a) - .06]; };
  const tf = tufts(6, 4, .030), nx = hi ? 54 : 12, ny = hi ? 34 : 7, puff = (a, t) => .052 * Math.sqrt(Math.max(0, (1 - a ** 6) * (1 - (t * 2 - 1) ** 6))) - tf(a, t * 2 - 1) * smooth(1, .8, Math.abs(a)) * smooth(0, .15, 1 - t);
  g.mat(MAT.cloth, VELVET); g.grid(nx, ny, (u, v) => { const a = u * 1.92 - .96, t = .02 + v * .955; return back(a, t, -puff(a / .97, v)); }, { flip: true });
  if (hi) { g.mat(MAT.gold, BRASS, { a: .8 }); for (let i = 0; i <= 6; i++) for (let j = 1; j <= 3; j++) { const x = (i + (j % 2) * .5) / 6 * 2 - 1, y = j / 4 * 2 - 1; if (Math.abs(x) > .93) continue; const v = (y + 1) / 2, a = x * .97; const p = back(a, .02 + v * .955, -puff(a / .97, v) - .003); g.at(...p, () => g.sphere(.0065, 8, 6)); } }
  g.mat(MAT.lacquer, BLACK); g.grid(hi ? 30 : 10, hi ? 14 : 4, (u, v) => back(u * 1.98 - .99, v, .030)); // rear shell
  const rim = []; for (let i = 0; i <= 8; i++) rim.push(back(-.985, i / 8 * .97, .012)); for (let i = 1; i < 40; i++) { const a = -.985 + i / 40 * 1.97; rim.push(back(a, 1.005, .012)); } for (let i = 8; i >= 0; i--) rim.push(back(.985, i / 8 * .97, .012));
  const rc = curve(rim), rn = hi ? 90 : 24; g.tube(sample(rc, rn), hi ? .021 : .02, hi ? 10 : 5); g.mat(MAT.gold, BRASS, { a: .85 }); g.tube(sample((t) => { const p = rc(t); return [p[0], p[1] - .004, p[2] - .020]; }, rn), .0052, hi ? 6 : 3);
  // carved back panel seen from astern: sunburst shell between scrolls
  if (hi) { const M = (sd) => (a, b) => { const A = sd * (.10 + a) / wide, t = .60 + b / .56, p = back(A, t, .031); return { p, n: norm([0, -.17, 1]) }; }; g.mat(MAT.lacquer, BLACK); for (const s of [-1, 1]) rinceau(g, M(s), .40, () => .27, { q: .9, h: .011, gold: 1, dir: s }); }
  g.mat(MAT.gold, BRASS, { a: .9 }); { const p = back(0, .62, .030); g.push(); g.translate(...p); g.rotateX(.17); shell(g, .085, q, .16); g.pop(); }
  // gilded crest on the top rail
  { const p = back(0, 1.0, .012); g.push(); g.translate(p[0], p[1] + .008, p[2]); g.push(); g.translate(0, .006, -.008); g.rotateY(Math.PI); shell(g, .108, q, .20); g.pop(); g.push(); g.translate(0, .006, .006); shell(g, .108, q, .20); g.pop();
    for (const s of [-1, 1]) { const X = [[s, 0, 0], [0, 1, 0]]; curl(g, [s * .092, .026, 0], .036, .008, 1.5, Math.PI, .0085, X, sg(q), -1); curl(g, [s * .165, .022, 0], .028, .006, 1.4, Math.PI, .0068, X, sg(q), 1); curl(g, [s * .222, .016, 0], .020, .005, 1.3, Math.PI, .0052, X, sg(q), -1); if (hi) for (let i = 0; i < 5; i++) { const a = .5 + i * .32; g.tube(sample((t) => [s * (.045 + Math.cos(a) * .075 * t + .02 * t * t), .03 + Math.sin(a) * .085 * t, .004 * Math.sin(t * 3)], 7), (t) => .0062 * Math.sin(Math.PI * (.12 + .86 * t)) + .0008, 6, { squash: .6 }); } }
    g.at(0, .118, 0, () => g.lathe([[0, 0], [.012, .002], [.008, .010], [.015, .020], [.016, .028], [.008, .038], [0, .044]], hi ? 16 : 6)); g.pop(); }
  // arms: padded scroll rails
  for (const s of [-1, 1]) { const P = curve([[s * .515, .60, .20], [s * .530, .545, .06], [s * .525, .520, -.10], [s * .515, .530, -.205], [s * .515, .505, -.245], [s * .515, .470, -.235], [s * .515, .475, -.205]]); g.mat(MAT.lacquer, BLACK); g.tube(sample(P, hi ? 34 : 9), (t) => mix(.019, .013, t), hi ? 9 : 5); g.mat(MAT.cloth, VELVET); g.tube(sample((t) => { const p = P(.08 + t * .44); return [p[0], p[1] + .016, p[2]]; }, hi ? 14 : 5), (t) => .025 * Math.sqrt(Math.max(.02, 1 - (t * 2 - 1) ** 6)), hi ? 10 : 5); g.mat(MAT.lacquer, BLACK); g.tube(sample(curve([[s * .515, .50, -.17], [s * .53, .42, -.19], [s * .505, .34, -.16], [s * .495, .26, -.19]]), hi ? 14 : 4), .014, hi ? 8 : 4); g.mat(MAT.gold, BRASS, { a: .9 }); g.at(s * .515, .497, -.222, () => g.sphere(.010, hi ? 10 : 5, hi ? 7 : 4, { sx: 2.2 })); }
  g.pop();
}
const sg = (q) => (q >= .8 ? 1 : .45);
function chair(g, q, { arm = true } = {}) { // careghin / banchetta
  const hi = q >= .8, w = .40, d = .38, h = arm ? .31 : .29; for (const x of [-1, 1]) for (const z of [-1, 1]) cabriole(g, x * (w / 2 - .03), z * (d / 2 - .03), h - .02, x, z, q);
  g.mat(MAT.lacquer, BLACK); g.box(w, .040, d, { y: h - .035, bevel: .008 }); g.mat(MAT.gold, BRASS, { a: .85 }); for (const s of [-1, 1]) g.tube([[-w / 2 + .01, h - .016, s * (d / 2 + .001)], [w / 2 - .01, h - .016, s * (d / 2 + .001)]], .004, hi ? 6 : 3);
  if (hi) fringe(g, [[w / 2, h - .028, -d / 2 - .004], [-w / 2, h - .028, -d / 2 - .004]], .042, q); if (hi) fringe(g, [[-w / 2, h - .028, d / 2 + .004], [w / 2, h - .028, d / 2 + .004]], .042, q);
  g.mat(MAT.cloth, VELVET); g.at(0, h + .003, 0, () => cushion(g, w + .006, .058, d + .006, { n: hi ? 18 : 6, puff: .032, r: .024, pipe: hi ? [MAT.gold, 0xffffff, .0036] : null, tuft: hi ? tufts(2, 2, .014) : null }));
  if (!arm) return;
  const R = (a, y, o = 0) => [Math.sin(a) * (.205 + o), y, .02 + Math.cos(a) * (.185 + o)], yb = (a) => h + .235 + .055 * Math.cos(a) - .02 * smooth(1.2, 1.9, Math.abs(a));
  g.mat(MAT.lacquer, BLACK); g.tube(sample((t) => R((t * 2 - 1) * 1.85, yb((t * 2 - 1) * 1.85), .004), hi ? 40 : 12), .0165, hi ? 9 : 5); for (const a of [-1.75, 1.75, -.95, .95]) g.tube(sample(curve([R(a, yb(a)), R(a, h + .13, .014), R(a, h + .05, -.004), R(a, h - .01, -.010)]), hi ? 10 : 3), .0095, hi ? 7 : 4);
  g.mat(MAT.cloth, VELVET); for (const [f, o] of [[true, -.016], [false, .012]]) g.grid(hi ? 30 : 8, hi ? 8 : 3, (u, v) => { const a = (u * 2 - 1) * .92, y = mix(h + .075, yb(a) - .008, v), p = .016 * Math.sqrt(Math.max(0, (1 - (u * 2 - 1) ** 4) * (1 - (v * 2 - 1) ** 4))); return R(a, y, o + (f ? -p : p)); }, { flip: f });
  g.mat(MAT.gold, BRASS, { a: .9 }); for (const s of [-1, 1]) g.at(...R(s * 1.85, yb(1.85), .004), () => g.sphere(.020, hi ? 14 : 6, hi ? 9 : 4)); { const p = R(0, yb(0) + .012, .012); g.push(); g.translate(...p); shell(g, .036, q * .7, .15); g.pop(); }
}
/** seat frames for passengers: [x, floorY, z, yaw, seatHeight] in boat space, in filling order */
export const SEATS = [[-.36, FLOOR + .015, -.42, -1.05, .385], [.30, FLOOR + .015, -.66, 2.0, .355], [.205, FLOOR + .015, .85, .05, .395], [-.300, FLOOR + .015, .85, -.05, .395]];
function furniture(g, q) {
  loveseat(g, q); const put = (i, o) => { const [x, y, z, r] = SEATS[i]; g.push(); g.translate(x, y, z); g.rotateY(r); chair(g, q, o); g.pop(); }; put(0, { arm: true }); put(1, { arm: false });
}

/** Whole boat without oar and gondolier. q=1 hero, q~.4 traffic. */
export function buildGondolaBoat(q = 1) { const g = new Geo(); hull(g, q); cockpit(g, q); foredeck(g, q); afterdeck(g, q); ferro(g, q); forcola(g, q); fittings(g, q); furniture(g, q); return g; }
export const parts = { hull, cockpit, foredeck, afterdeck, ferro, forcola, fittings, furniture, horse, shell, lantern, chair, loveseat, vase };
