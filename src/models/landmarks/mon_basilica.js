// Basilica di San Marco. Plan and dome positions from OSM building parts; elevation from rectified photographs of the west front.
// Working frame: origin at the middle of the west facade, +z toward the Piazza, +x to the south (Piazzetta side).
import { Geo, MAT, TAU, archOutline, rng } from '../../core/kit.js';
import * as K from './mon_common.js';
const { stone, lead, face, wall, rect, sh } = K, PI = Math.PI, G0 = 1.1, TER = 12.0;

const MARB = [0xe8e2d6, 0x8d9a92, 0xb98a7c, 0xd9d2c6, 0x7f8c88, 0xc7a596, 0xa9adaa];
const marble = (g, k, a = .3) => g.mat(MAT.stone, MARB[k % MARB.length], { a });
const veneer = (g) => g.mat(MAT.stone, 0xd6cabb, { a: .35 });
const brick = (g) => g.mat(MAT.brick, 0xffd9c4);
const mosaic = (g, c = 0xffffff) => g.mat(MAT.mosaic, c);
const ROBES = [0x2f4f9a, 0xa8362c, 0xe9e2cf, 0x3f7a55, 0x7a3a5e, 0xc9b27a];

const smallCol = (h, r, L) => K.memo(['bc', h.toFixed(2), r, L].join(), () => { const g = new Geo(); const cap = r * 2.2; if (L) { g.lathe([[r * 1.1, 0], [r * .95, h - cap], [r * 1.6, h]], 4); return g; } g.lathe([[r * 1.4, 0], [r * 1.35, r * .5], [r, r * .7], [r * .94, h - cap], [r * 1.1, h - cap * .9], [r * 1.25, h - cap * .4], [r * 1.65, h - cap * .12], [r * 1.65, h]], 8, { crease: .9 }); return g; });
/** column whose shaft takes the current material by re-tinting */
const col = (g, h, r, L, k) => { const c = smallCol(h, r, L), b = g.c.length; g.add(c); const s = Math.sqrt, t = MARB[k % MARB.length], f = (v) => { v /= 255; const q = v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return Math.round(255 * s(q)); }; for (let i = b, j = (b / 4) * 4; i < g.c.length; i += 4) { g.c[i] = f((t >> 16) & 255); g.c[i + 1] = f((t >> 8) & 255); g.c[i + 2] = f(t & 255); g.c[i + 3] = 70; g.a[i] = MAT.stone; g.a[i + 1] = g.a[i + 2] = g.a[i + 3] = 0; } return g; };

/** crowd of robed figures laid into a mosaic half-disc of radius r (centre at the springing, wall plane z=0) */
function figures(g, r, seed, L, z = .02) {
  // painted-in figures (matte enamel on the gold field): a green ground strip, an enthroned centre figure, and groups that shrink toward the arch
  const q = rng(seed), paint = (c) => g.mat(MAT.plain, c, { a: .05 }), flat = (O, d, zz) => g.extrude(O, d, { back: false, z0: zz });
  paint(0x4d6a3e); flat([[-r * .96, 0], [r * .96, 0], [r * .9, r * .1], [-r * .9, r * .1]], .02, z);
  const robe = (x, w, h, zz) => [[x - w * .5, 0], [x + w * .5, 0], [x + w * .44, h * .66], [x + w * .5, h * .74], [x + w * .26, h * .83], [x - w * .26, h * .83], [x - w * .5, h * .74], [x - w * .44, h * .66]];
  const person = (x, w, h, k, hal) => { const zz = z + .02; paint(ROBES[k % ROBES.length]); flat(robe(x, w, h), .03, zz); if (!L) { paint(ROBES[(k + 3) % ROBES.length]); flat([[x - w * .2, h * .05], [x + w * .34, h * .05], [x + w * .26, h * .72], [x - w * .06, h * .78]], .02, zz + .03); g.mat(MAT.gold, 0xf0c060, { a: .2 }); if (hal) flat(Array.from({ length: 10 }, (_, k) => [x + Math.cos(k * TAU / 10) * w * .3, h * .92 + Math.sin(k * TAU / 10) * w * .3]), .015, zz - .01); } paint(0xd9a982); flat([[x - w * .13, h * .82], [x + w * .13, h * .82], [x + w * .15, h * .95], [x, h * 1.02], [x - w * .15, h * .95]], .03, zz + .01); };
  const n = L ? 2 : Math.max(2, Math.round(r * .9)), hc = r * .66; person(0, r * .3, hc, seed, true);
  for (let i = 1; i <= n; i++) for (const s of [-1, 1]) { const x = s * r * (.12 + .78 * i / (n + .4)), top = Math.sqrt(Math.max(0, r * r * .86 - x * x)), h = Math.min(top * .86, hc * (.86 - .08 * i)); if (h < r * .2) continue; person(x, r * (.2 - .015 * i), h, seed + i * 2 + (s > 0 ? 1 : 0), i < 2); }
}
/** recessed portal: two tiers of marble shafts round an apse whose half dome carries mosaic */
function portal(g, r, hs, L, seed, { door = 2.6, deep = .8 } = {}) {
  const n = L ? 6 : 14, R = r * .985, d = r * deep; g.push().translate(0, G0, 0);
  veneer(g); g.grid(n, 1, (u, v) => [-R * Math.cos(PI * u), v * hs, -d * Math.sin(PI * u)]); mosaic(g); g.grid(n, L ? 3 : 7, (u, v) => { const f = v * PI / 2; return [-R * Math.cos(PI * u) * Math.cos(f), hs + R * Math.sin(f), -d * Math.sin(PI * u) * Math.cos(f)]; });
  g.push().translate(0, hs + .05, -d * .86); g.scale(.8, .84, 1); figures(g, r, seed, L, .0); g.pop();
  const m = Math.max(4, Math.round(r * 2.1)), t1 = hs * .55, t2 = hs - t1 - .3, path = (y, o) => { const P = []; for (let i = 0; i <= n; i++) { const a = PI * i / n; P.push([-(R - o) * Math.cos(a), y, -(d - o) * Math.sin(a)]); } return P; };
  for (let i = 0; i <= m; i++) { const a = PI * (i + .5) / (m + 1), x = -(R - .34) * Math.cos(a), z = -(d - .34) * Math.sin(a); if (Math.abs(x) < door * .62) continue; g.at(x, .25, z, () => col(g, t1 - .25, .2, L, i + seed)); g.at(x, t1 + .3, z, () => col(g, t2 - .02, .16, L, i * 3 + seed + 1)); }
  stone(g, .45); const pr = [[0, 0], [.42, .06], [.5, .16], [.5, .26], [0, .3]]; g.sweep(L ? [[0, 0], [.5, .1], [.5, .26], [0, .3]] : pr, path(t1, 0)); g.sweep(L ? [[0, 0], [.5, .1], [.5, .26], [0, .3]] : pr, path(hs - .15, 0)); g.box(R * 2, .25, d + .4, { z: -d / 2 + .1, skip: 'bu' });
  // bronze doors under their own carved arch
  const D = sh(archOutline(door, hs * .5, L ? 5 : 10), 0, 0); g.push().translate(0, .25, -d * .98 + .02); g.mat(MAT.plain, 0x2e2a20, { a: .4 }); g.extrude(rect(-door / 2, 0, door / 2, hs * .5), .1, { back: false }); mosaic(g); g.extrude(sh(archOutline(door, 0, L ? 5 : 10), 0, hs * .5), .1, { back: false }); stone(g, .4); K.archBand(g, door, hs * .5, .34, .3, { seg: L ? 5 : 10, bevel: L ? 0 : .06 }); g.box(door + .1, .2, .3, { y: hs * .5 - .1, z: .1, skip: 'b' }); g.pop();
  g.pop();
}
const archivolts = (g, r, y, L, big) => { const s = L ? 8 : 24; stone(g, .4); K.archBand(g, r * 2, 0, .34, .16, { y, seg: s, legs: false, bevel: L ? 0 : .05 }); K.archBand(g, r * 2 + .68, 0, big ? .75 : .42, .34, { y, seg: s, legs: false, bevel: L ? 0 : .08 }); if (!L) { const n = Math.round(PI * (r + .6) / .42); for (let k = 0; k <= n; k++) { const a = PI * k / n, q = r + .34 + (big ? .37 : .21); g.sphere(big ? .19 : .13, 5, 4, { x: Math.cos(a) * q, y: y + Math.sin(a) * q, z: .34, sz: .7 }); } } };

/** florid crocket: a small curled palmette */
const crocket = (s) => K.memo('crk' + s, () => { const g = new Geo(); stone(g, .4, 0xf3eee2); g.extrude([[-.14, 0], [.14, 0], [.34, .22], [.24, .42], [.36, .62], [.1, .62], [0, .9], [-.1, .62], [-.36, .62], [-.24, .42], [-.34, .22]].map(([x, y]) => [x * s, y * s]), .22 * s, { z0: -.11 * s, bevel: .035 * s }); return g; });
/** upper lunette under an ogee gable. r = lunette radius, y = springing, top = apex height */
function gable(g, r, y, top, L, { seed = 1, glazed = false, star = false, fig = true, hw = r + 1.1 } = {}) {
  const s = L ? 8 : 22, m = L ? 4 : 12, o = archOutline(r * 2, 0, s), w = r + (star ? 1.5 : .85);
  // ogee silhouette hugging the arch and flaming to a point
  const C = []; for (let i = 0; i <= m; i++) { const t = i / m, a = t * 1.02, q = w; if (t < .62) C.push([Math.cos(a / .62 * .62) * q, y + Math.sin(a / .62 * .62) * q]); }
  const e = C[C.length - 1]; for (let i = 1; i <= m; i++) { const t = i / m; C.push([e[0] * (1 - t) ** 1.45, e[1] + (top - e[1]) * (.55 * t + .45 * t ** 2.2)]); } C[C.length - 1] = [0, top];
  const O = [...C, ...C.slice(0, -1).reverse().map(([a, b]) => [-a, b])];
  veneer(g); wall(g, [[-hw, TER], [hw, TER], [hw, y + .4], ...(hw > w ? [[w, y + .4]] : []), ...C.filter((p) => p[1] > y + .45), ...C.filter((p) => p[1] > y + .45).slice(0, -1).reverse().map(([a, b]) => [-a, b]), ...(hw > w ? [[-w, y + .4]] : []), [-hw, y + .4]], [sh(o, 0, y)], .55);
  // the mosaic field leans back like a shallow conch so the tesserae catch the sky instead of mirroring the pavement
  if (glazed) { g.push().translate(0, y, -.42); K.glazing(g, o, 0, { bars: [16, 9, .08], L }); g.pop(); } else { g.push().translate(0, y, -.12); mosaic(g).grid(L ? 6 : 14, L ? 2 : 5, (u, v) => { const a = PI * (1 - u), q = r * 1.01 * v, yy = Math.sin(a) * q; return [Math.cos(a) * q, yy, -.4 * (yy / r) ** 2]; }); if (fig) figures(g, r, seed, L); g.pop(); }
  if (star) { g.push().translate(0, 0, .02); g.mat(MAT.mosaic, 0x24418f); const i = [], k = r + 1.0; for (let a = 0; a <= s; a++) { const t = PI * a / s; i.push([Math.cos(t) * k, y + Math.sin(t) * k]); } const P = C.filter((p) => p[1] > y + 1.4).map(([a, b]) => [a * .93, b - .12]); g.extrude([...P, ...P.slice(0, -1).reverse().map(([a, b]) => [-a, b]), ...i.filter((p) => p[1] > y + 1.6).reverse()], .06, { back: false });
    K.gold(g); if (!L) { const q = rng(5); for (let j = 0; j < 46; j++) { const a = .5 + q() * 2.14, u = r + 1.15 + q() * .5 + Math.max(0, 1 - Math.abs(a - PI / 2) * 1.4) * 2.2 * q(); g.sphere(.085, 5, 4, { x: Math.cos(a) * u, y: y + Math.sin(a) * u, z: .08, sz: .5 }); } } g.at(.1, y + r + 1.25, .2, () => { g.scale(.72, .72, .5); K.lion(g, L, 'gold'); }); g.pop(); }
  archivolts(g, r, y, L, star);
  stone(g, .38, 0xf3eee2); g.tube(C.filter((p) => p[1] > y + .3).map(([a, b]) => [a, b, .05]), .2, L ? 3 : 6); g.tube(C.filter((p) => p[1] > y + .3).map(([a, b]) => [-a, b, .05]), .2, L ? 3 : 6);
  const N = L ? 3 : star ? 9 : 7; let acc = 0; const seg = C.slice(1).map((p, i) => Math.hypot(p[0] - C[i][0], p[1] - C[i][1])), tot = seg.reduce((a, b) => a + b, 0); for (let j = 1; j < N; j++) { let u = tot * (.12 + .86 * j / N), i = 0; while (i < seg.length - 1 && u > seg[i]) u -= seg[i++]; const f = u / seg[i], x = C[i][0] + (C[i + 1][0] - C[i][0]) * f, yy = C[i][1] + (C[i + 1][1] - C[i][1]) * f; for (const sd of [-1, 1]) { if (star && j % 2 === 0) g.at(sd * x, yy + .1, .05, () => { g.scale(.62); K.statue(g, j, L, { wings: true, metal: L ? null : null }); }); else g.at(sd * x, yy + .05, .05, () => { if (L) g.push().rotateY(PI / 4).cyl(.3, .02, .9, 4, { caps: false }).pop(); else g.add(crocket(star ? 1.3 : 1)); }); } }
  stone(g, .4); g.box(.7, .5, .7, { y: top - .1, bevel: L ? 0 : .06 }); g.at(0, top + .4, 0, () => { g.scale(star ? 1.35 : .95); K.statue(g, seed + 9, L, { staff: star, halo: star }); });
  // responds under the arch
  for (const sd of [-1, 1]) for (const k of L ? [0] : [0, .5]) g.at(sd * (r + .35 + k), TER, .28, () => col(g, y - TER, .19, L, seed + k * 2));
}
/** Gothic tabernacle with a saint inside and a crocketed spire */
function tabernacle(g, y, L, seed, h = 9.2) {
  g.push().translate(0, y, 0); stone(g, .42); g.box(1.9, .5, 1.9, { bevel: L ? 0 : .06 }); g.box(1.55, .4, 1.55, { y: .5 }); for (const x of [-.62, .62]) for (const z of [-.62, .62]) g.at(x, .9, z, () => col(g, 2.6, .12, L, seed)); g.at(0, .9, 0, () => { g.scale(.86); K.statue(g, seed, L, {}); });
  stone(g, .42); if (!L) for (let k = 0; k < 4; k++) face(g, k * PI / 2, .72, () => { g.push().translate(0, 3.35, 0); g.extrude([[-.8, .15], [-.45, .15], [-.3, .5], [0, .72], [.3, .5], [.45, .15], [.8, .15], [.8, .75], [0, 1.65], [-.8, .75]], .16, { z0: -.08 }); g.pop(); }); g.box(1.75, .3, 1.75, { y: 3.9, bevel: L ? 0 : .05 });
  g.mat(MAT.stone, 0xcfc0a0, { a: .5 }); g.push().rotateY(PI / 8).lathe([[.78, 4.2], [.62, 4.7], [.06, h]], L ? 4 : 8, { crease: .1 }).pop(); if (!L) { stone(g, .4); for (let k = 0; k < 4; k++) for (let j = 0; j < 5; j++) { const t = j / 5.4; face(g, k * PI / 2 + PI / 4, .66 * (1 - t) + .08, () => g.sphere(.085, 4, 3, { y: 4.75 + (h - 4.9) * t })); } for (const x of [-.75, .75]) for (const z of [-.75, .75]) g.push().translate(x, 4.2, z).rotateY(PI / 4).lathe([[.17, 0], [.13, .4], [.01, 1.5]], 4, { crease: .1 }).pop(); }
  K.gold(g); g.sphere(.14, L ? 4 : 7, L ? 3 : 5, { y: h + .08 }); if (!L) g.box(.42, .24, .03, { x: .22, y: h + .3 }); g.box(.04, .6, .04, { y: h }); g.pop();
}
const horse = (L) => K.memo('horse' + L, () => { const g = new Geo(); g.mat(MAT.gold, 0xa98a5c, { a: .3 }); const n = L ? 5 : 11, ring = (x, y, a, b, tilt = 0) => { const s = []; for (let k = 0; k < n; k++) { const t = -(k / n) * TAU; s.push([Math.sin(t) * a, y + Math.cos(t) * b * Math.cos(tilt), x + Math.cos(t) * b * Math.sin(tilt)]); } return s; };
  g.loft([ring(-1.02, 1.42, .1, .14), ring(-.92, 1.45, .3, .33), ring(-.6, 1.44, .36, .38), ring(-.1, 1.38, .34, .35), ring(.4, 1.42, .35, .39), ring(.72, 1.52, .3, .4, .25), ring(.95, 1.82, .2, .34, .7), ring(1.12, 2.16, .15, .26, .8), ring(1.2, 2.4, .13, .19, .9)], { capStart: true, capEnd: true });
  g.tube([[0, 2.44, 1.1], [0, 2.4, 1.3], [0, 2.2, 1.5], [0, 2.02, 1.64]], (t) => .17 - .07 * t, L ? 5 : 8); for (const s of [-1, 1]) g.tube([[s * .07, 2.52, 1.12], [s * .09, 2.68, 1.12]], .04, 4); if (!L) g.tube([[0, 2.62, 1.05], [0, 2.45, .86], [0, 2.1, .66], [0, 1.85, .5]], .09, 5);
  const leg = (P) => g.tube(P, (t) => .15 - .085 * Math.min(1, t * 1.7) + (t > .9 ? .03 : 0), L ? 4 : 7); leg([[.2, 1.3, .62], [.2, .9, .66], [.2, .5, .62], [.2, .08, .64], [.2, 0, .7]]); leg([[-.2, 1.3, .62], [-.2, 1.02, .95], [-.2, .72, 1.0], [-.2, .5, .82]]); leg([[.22, 1.3, -.72], [.22, .85, -.66], [.22, .5, -.86], [.22, .08, -.84], [.22, 0, -.76]]); leg([[-.22, 1.3, -.72], [-.22, .85, -.8], [-.22, .5, -1.02], [-.22, .08, -1.0], [-.22, 0, -.92]]); g.tube([[0, 1.62, -.98], [0, 1.6, -1.2], [0, 1.2, -1.32], [0, .75, -1.25]], (t) => .07 + .05 * Math.sin(t * PI), 5); return g; });

/** lead dome on its windowed brick drum with an onion lantern and jewelled cross */
function dome(g, x, z, R, base, H, on, L) {
  g.push().translate(x, 0, z); const s = L ? 16 : 40, y0 = base - 2.1; brick(g).lathe([[R + .1, y0 - 2.5], [R + .1, base]], s);
  const nw = 16; for (let k = 0; k < nw; k++) face(g, (k + .5) * TAU / nw, R + .1, () => { const o = sh(archOutline(.85, .8, L ? 3 : 7), 0, base - 1.7); K.glazing(g, o, .05, { L: 1 }); if (!L) { stone(g, .5); K.archBand(g, .85, .8, .2, .12, { y: base - 1.7, seg: 7 }); } });
  stone(g, .55); g.push().translate(0, base - .12, 0).lathe([[R + .1, 0], [R + .42, .08], [R + .46, .22], [R + .1, .3]], s).pop(); lead(g, .5, 0xa3aaac); g.push().translate(0, base + .1, 0);
  const P = [[R * 1.045, 0], [R * 1.0, H * .05]]; for (let i = 0; i <= (L ? 8 : 14); i++) { const t = i / (L ? 8 : 14) * 1.42; P.push([R * 1.02 * Math.cos(t) ** .92, H * .1 + H * .905 * Math.sin(t) / Math.sin(1.42)]); } P[P.length - 1][0] = on * .72; K.ribbed(g, P, Math.round(R * 6.4), L, { w: .13, h: .09 });
  if (!L) { K.dark(g); for (let k = 0; k < 4; k++) face(g, k * PI / 2 + .4, R * .93, () => { g.box(.5, .7, .4, { y: H * .36, z: 0 }); }); }
  g.translate(0, H, 0); const b = on * .82; if (!L) { lead(g, .6, 0x8b9294); g.lathe([[b + .2, -.1], [b + .22, .12], [b, .2]], 20); for (let k = 0; k < 10; k++) face(g, k * TAU / 10, b * .84, () => g.box(.1, .95, .1, { y: .15, skip: 'ut' })); K.dark(g).lathe([[b * .62, .1], [b * .62, 1.1]], 10); } else K.dark(g).lathe([[b * .7, 0], [b * .7, 1.1]], 6);
  lead(g, .7, 0x9a9890); g.push().translate(0, 1.0, 0); const oh = on * 2.25, op = [[on * .8, 0], [on * .95, oh * .08], [on, oh * .2], [on * .93, oh * .33], [on * .7, oh * .46], [on * .42, oh * .58], [on * .2, oh * .72], [on * .1, oh * .88], [.07, oh]]; K.ribbed(g, op, 16, L, { w: .1, h: .07 }); g.translate(0, oh, 0);
  g.mat(MAT.gold, 0xd9b06a, { a: .5 }); g.sphere(.2, L ? 5 : 8, L ? 4 : 6, { y: .15 }); const ch = 4.4; g.box(.09, ch, .09, { y: .2 }); const arm = (y, w) => { for (const a of [0, PI / 2]) { g.push().rotateY(a); g.box(w, .07, .07, { y }); if (!L) for (const q of [-.5, -.25, .25, .5]) g.sphere(.095, 5, 4, { x: q * w, y: y + .035 }); g.pop(); } }; arm(ch * .68, 1.9); if (!L) { arm(ch * .86, 1.0); for (const a of [0, PI / 2]) for (const q of [-1, 1]) { g.push().rotateY(a).translate(0, ch * .68, 0).rotateZ(q * PI / 4); g.box(1.15, .05, .05, { cy: true }); g.pop(); } g.sphere(.12, 6, 5, { y: ch + .25 }); } g.pop(); g.pop(); g.pop();
}
/** lead saddle roof with rolls. axis 'x' or 'z' */
function saddle(g, x0, x1, z0, z1, y, h, L) { lead(g, .5, 0xb1b8bb); const W = x1 - x0, D = z1 - z0; if (W > D) { const m = (z0 + z1) / 2; g.quad([x0, y, z1], [x1, y, z1], [x1, y + h, m], [x0, y + h, m]); g.quad([x1, y, z0], [x0, y, z0], [x0, y + h, m], [x1, y + h, m]); g.tri([x1, y, z1], [x1, y, z0], [x1, y + h, m]); g.tri([x0, y, z0], [x0, y, z1], [x0, y + h, m]); if (!L) for (let k = 1; k < W / 1.2; k++) for (const [z] of [[z0], [z1]]) g.tube([[x0 + k * 1.2, y + .03, z], [x0 + k * 1.2, y + h + .03, m]], .05, 3, { caps: false }); }
  else { const m = (x0 + x1) / 2; g.quad([x1, y, z1], [x1, y, z0], [m, y + h, z0], [m, y + h, z1]); g.quad([x0, y, z0], [x0, y, z1], [m, y + h, z1], [m, y + h, z0]); g.tri([x0, y, z1], [x1, y, z1], [m, y + h, z1]); g.tri([x1, y, z0], [x0, y, z0], [m, y + h, z0]); if (!L) for (let k = 1; k < D / 1.2; k++) for (const x of [x0, x1]) g.tube([[x, y + .03, z0 + k * 1.2], [m, y + h + .03, z0 + k * 1.2]], .05, 3, { caps: false }); } }

/** lower order of a flank or front. bays: [{x, r, hs, door}], from x0 to x1, in a face frame */
function lowerOrder(g, L, x0, x1, bays, seed) {
  const s = L ? 8 : 20; veneer(g); const O = [[x0, G0]]; let big = null; for (const b of bays) { const a = archOutline(b.r * 2, b.hs, s); O.push([b.x - b.r, G0]); for (const p of a.slice(2).reverse()) O.push([b.x + p[0], G0 + p[1]]); O.push([b.x + b.r, G0]); if (G0 + b.hs + b.r + .6 > TER - .6) big = b; } O.push([x1, G0]);
  if (big) { const R = big.r + 1.05, y = G0 + big.hs, a0 = Math.asin((TER - y) / R), T = [[x1, TER]]; for (let k = 0; k <= s; k++) { const t = a0 + (PI - 2 * a0) * k / s; T.push([big.x + Math.cos(t) * R, y + Math.sin(t) * R]); } O.push(...T, [x0, TER]); } else O.push([x1, TER], [x0, TER]); wall(g, O, [], .6);
  for (const b of bays) { g.at(b.x, 0, -.3, () => portal(g, b.r, b.hs, L, seed + b.x | 0, { door: b.door || 2.2, deep: b.deep || .8 })); g.at(b.x, 0, 0, () => archivolts(g, b.r, G0 + b.hs, L, b === big)); }
  // clustered shafts on the piers in two tiers
  const E = [x0, ...bays.flatMap((b) => [b.x - b.r, b.x + b.r]), x1]; for (let i = 0; i < E.length; i += 2) { const a = E[i], c = E[i + 1], w = c - a; if (w < .5) continue; const n = Math.max(1, Math.round(w / .62)), h1 = 3.9, h2 = 3.0; for (let k = 0; k < n; k++) { const x = a + w * (k + .5) / n; g.at(x, G0 + .5, .42, () => col(g, h1, .23, L, k * 2 + i + seed)); g.at(x, G0 + .5 + h1 + .4, .38, () => col(g, h2, .19, L, k + i * 3 + seed)); if (!L && w > .9) g.at(x, G0 + 1.0 + h1 + h2, .1, () => 0); }
    stone(g, .5); g.box(w, .5, .95, { x: (a + c) / 2, y: G0, z: .4, bevel: L ? 0 : .05, skip: 'b' }); g.box(w + .15, .4, .85, { x: (a + c) / 2, y: G0 + .5 + h1, z: .35, bevel: L ? 0 : .08, skip: 'b' }); g.box(w + .1, .34, .8, { x: (a + c) / 2, y: G0 + .9 + h1 + h2, z: .33, bevel: L ? 0 : .07, skip: 'b' }); if (!L && w > 1.3) { g.push().translate((a + c) / 2, G0 + 9.0, 0); g.extrude(rect(-.55, -.55, .55, .95), .1, { bevel: .03, back: false }); g.pop(); g.at((a + c) / 2, G0 + 8.6, .16, () => { g.scale(.38, .38, .2); K.statue(g, i, 1, {}); }); } }
  // terrace cornice and balustrade, interrupted by the great arch
  const cut = big ? [[x0, big.x - big.r - .75], [big.x + big.r + .75, x1]] : [[x0, x1]]; for (const [a, c] of cut) { stone(g, .5).sweep(K.cornice(.7, .6, L), [[a, TER - .6, 0], [c, TER - .6, 0]], { caps: true }); if (!L) K.dentils(g, a, c, TER - .42, .25, { step: .42, w: .18, h: .16, d: .26 }); K.balustrade(g, a, c, TER, .35, 1.1, L, { posts: Math.round((c - a) / 4), post: .34, step: .36, t: .26 }); }
}

export function buildBasilica(L = 0) {
  const g = new Geo(); g.push().translate(-.5, 0, 44.8); // footprint centre at the descriptor origin
  const UP = -5.2; // upper facade set back behind the terrace
  const west = [{ x: -18.6, r: 3.05, hs: 6.3 }, { x: -10.7, r: 3.05, hs: 6.3 }, { x: 0, r: 4.95, hs: 6.7, door: 3.4, deep: .72 }, { x: 10.7, r: 3.05, hs: 6.3 }, { x: 18.6, r: 3.05, hs: 6.3 }];
  lowerOrder(g, L, -24.2, 24.2, west, 3); lead(g, .5, 0xb1b8bb); g.box(48.4, .3, 6.2, { y: TER - .32, z: -3.1, skip: 'u' });
  // upper order: great window and four mosaic lunettes
  g.push().translate(0, 0, UP); g.at(0, 0, .15, () => gable(g, 5.0, 17.0, 26.2, L, { seed: 1, glazed: true, star: true, hw: 6.9 })); for (const [x, s] of [[-18.6, 2], [-10.7, 3], [10.7, 4], [18.6, 5]]) g.at(x, 0, 0, () => gable(g, 2.95, 16.3, 22.3, L, { seed: s, hw: 3.95 }));
  if (!L) { for (let k = 0; k < 6; k++) g.at(-3.6 + k * 1.44, TER, .1, () => col(g, 4.7, .17, 0, k)); stone(g, .4); g.box(9.9, .35, .5, { y: 16.75, z: 0 }); for (const x of [-18.6, -10.7, 10.7, 18.6]) { const o = sh(archOutline(1.1, 1.7, 7), x, TER + .9); K.glazing(g, o, .05, { bars: [3, 5, .04] }); stone(g, .4); K.archBand(g, 1.1, 1.7, .2, .12, { x, y: TER + .9, seg: 7 }); for (const s of [-1, 1]) { marble(g, 2).box(1.1, 2.3, .06, { x: x + s * 1.75, y: TER + .8, z: .03, skip: 'b' }); } } }
  g.pop(); K.dark(g).box(9.6, 4.8, .1, { y: TER, z: UP - .3 });
  for (const [x, y, h, s] of [[-22.9, 17.4, 9.0, 1], [-14.65, 18.2, 9.2, 2], [-6.95, 18.8, 10.0, 3], [6.95, 18.8, 10.0, 4], [14.65, 18.2, 9.2, 5], [22.9, 17.4, 9.0, 6]]) { stone(g, .4); g.box(1.5, y - TER, 1.4, { x, y: TER, z: UP + .3, bevel: L ? 0 : .05, skip: 'u' }); g.at(x, 0, UP + .3, () => tabernacle(g, y, L, s, h)); }
  // the horses above the central door
  for (const x of [-3.3, -1.25, 1.25, 3.3]) { stone(g, .4); g.box(.9, 1.0, 2.6, { x, y: TER + .45, z: -1.15, bevel: L ? 0 : .05 }); g.at(x, TER + 1.45, -1.2, () => { g.scale(.98); g.add(horse(L)); }, x > 0 ? -.12 : .12); }
  g.push(); stone(g, .4); g.box(10.4, .7, 3.0, { y: TER - .2, z: -1.3 }); g.pop();
  // south flank toward the Piazzetta: two bays, then the treasury and transept
  face(g, PI / 2, 24.2, () => { lowerOrder(g, L, .1, 21.4, [{ x: 5.0, r: 3.0, hs: 6.3 }, { x: 14.4, r: 3.8, hs: 5.9, door: 2.6 }], 11); g.push().translate(0, 0, -3.6); for (const [x, r, s] of [[7.0, 2.95, 6], [16.0, 3.3, 7]]) g.at(x, 0, 0, () => gable(g, r, 16.3, 22.6, L, { seed: s, hw: s > 6 ? 4.6 : 4.4 })); for (const [x, s] of [[2.2, 8], [11.4, 9], [20.8, 10]]) { stone(g, .4); g.box(1.5, 5.8, 1.4, { x, y: TER, z: .3, skip: 'u' }); g.at(x, 0, .3, () => tabernacle(g, 17.8, L, s, 9.0)); } g.pop(); });
  lead(g, .5, 0xb1b8bb).box(4.2, .3, 21.6, { x: 22.1, y: TER - .32, z: -10.9, skip: 'u' });
  // north flank
  face(g, -PI / 2, 24.2, () => { lowerOrder(g, L, -33, -.1, [{ x: -5.2, r: 2.9, hs: 6.3 }, { x: -13.4, r: 2.9, hs: 6.3 }, { x: -21.6, r: 2.9, hs: 6.3 }, { x: -29.2, r: 2.7, hs: 6.3 }], 17); g.push().translate(0, 0, -3.4); for (const [x, s] of [[-8.6, 12], [-16.6, 13], [-24.6, 14]]) g.at(x, 0, 0, () => gable(g, 2.95, 16.3, 22.3, L, { seed: s, hw: 4.0 })); for (const [x, s] of [[-4.2, 15], [-12.6, 16], [-20.6, 17], [-28.8, 18]]) { stone(g, .4); g.box(1.5, 5.8, 1.4, { x, y: TER, z: .3, skip: 'u' }); g.at(x, 0, .3, () => tabernacle(g, 17.8, L, s, 9.0)); } g.pop(); });
  lead(g, .5, 0xb1b8bb).box(4.2, .3, 33, { x: -22.1, y: TER - .32, z: -16.6, skip: 'u' });
  // body of the church: brick nave, transepts and choir under lead saddles
  brick(g); g.box(41, 20.5 - G0, 18, { y: G0, z: -14.6, skip: 'u' }); g.box(33, 22 - G0, 36, { x: .5, y: G0, z: -40, skip: 'u' }); g.box(62.5, 21.6 - G0, 26, { x: 1, y: G0, z: -46.6, skip: 'u' }); g.box(31, 20 - G0, 17, { x: 1.4, y: G0, z: -67.5, skip: 'u' }); g.box(24, 14 - G0, 10, { x: -2.6, y: G0, z: -80.5, skip: 'u' });
  stone(g, .5); for (const [x, z, w, d, y] of [[1, -46.6, 62.5, 26, 21.3], [1.4, -67.5, 31, 17, 19.7], [0, -14.6, 41, 18, 20.2]]) g.sweep(K.cornice(.4, .5, L), K.rectPath(w, d, y, x, z), { closed: true });
  saddle(g, -20.8, 20.8, -23.8, -5.4, 20.8, 1.5, L); saddle(g, -7.4, 9.6, -58, -6, 21.8, 2.6, L); saddle(g, -30.6, 32.6, -53.6, -39.8, 21.8, 2.6, L); saddle(g, -30.6, 32.6, -59.8, -52, 21.7, 1.2, L); saddle(g, -30.6, 32.6, -41, -33.4, 21.7, 1.2, L); saddle(g, -14.4, 17.2, -76.2, -58.8, 20.2, 2.2, L); saddle(g, -15, 9.8, -86, -75.8, 14, 2, L);
  // south transept front and treasury seen from the Molo
  g.push().translate(32.3, 0, -46.6).rotateY(PI / 2); for (const x of [0]) { stone(g, .5); archivolts(g, 5.2, 14.4, L, false); K.glazing(g, sh(archOutline(10.2, 0, L ? 8 : 18), x, 14.4), .06, { bars: [9, 5, .1], L }); for (const s of [-1, 1]) { K.glazing(g, sh(archOutline(1.6, 2.6, L ? 4 : 8), s * 9, 13), .05, { bars: [3, 6, .05], L }); stone(g, .4); K.archBand(g, 1.6, 2.6, .25, .16, { x: s * 9, y: 13, seg: L ? 4 : 8 }); } } g.pop();
  veneer(g).box(8.4, 11.2, 12, { x: 28.4, y: G0, z: -28, skip: 'u' }); stone(g, .45).sweep(K.cornice(.4, .5, L), K.rectPath(8.4, 12, 12.0, 28.4, -28), { closed: true }); lead(g, .5, 0xb1b8bb).box(8.4, .2, 12, { x: 28.4, y: 12.3, z: -28 });
  g.push().translate(-30.3, 0, -46.6).rotateY(-PI / 2); stone(g, .5); archivolts(g, 5.0, 14.6, L, false); K.glazing(g, sh(archOutline(9.8, 0, L ? 8 : 18), 0, 14.6), .06, { bars: [9, 5, .1], L }); g.pop();
  // square bases, then the five domes
  for (const [x, z, w] of [[1.2, -27.6, 16.4], [1.2, -46.5, 16.4], [21.5, -46.6, 13.4], [-18.6, -46.6, 13.4], [2.2, -64.4, 16.8]]) { brick(g).box(w, 5.6, w, { x, y: 20.6, z, skip: 'u' }); lead(g, .5, 0xb1b8bb); const a = K.rectPath(w + .5, w + .5, 26.2, x, z), b = K.rectPath(w * .62, w * .62, 28.2, x, z); for (let k = 0; k < 4; k++) g.quad(a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]); }
  dome(g, 1.2, -27.6, 6.75, 29.6, 10.2, 1.4, L); dome(g, 1.2, -46.5, 7.0, 30.6, 11.6, 2.35, L); dome(g, 21.5, -46.6, 5.95, 29.2, 9.4, 1.7, L); dome(g, -18.6, -46.6, 6.05, 29.2, 9.4, 1.7, L); dome(g, 2.2, -64.4, 7.2, 29.4, 10.2, 1.8, L);
  return g.pop();
}
