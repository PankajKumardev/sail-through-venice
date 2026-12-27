// Ponte dei Sospiri (Antonio Contin, 1600-1603): the enclosed white Istrian passage between the Doge's Palace and the prisons.
// Local frame as the other bridges: +x across the rio, +z along it, y = 0 on the water.
import { Geo, MAT, TAU, rectOutline, foilOutline } from '../../core/kit.js'; import { mask } from './bridges_relief.js';
const H = 5.6, D = 3.5, SPRING = 6.0, RISE = 1.75, arc = (h, r) => (h * h + r * r) / (2 * r);
const R0 = arc(4.95, RISE), sof = (x) => SPRING + RISE - R0 + Math.sqrt(Math.max(0, R0 * R0 - x * x)), R1 = arc(H, 1.35), top = (x) => 11.0 + 1.35 - R1 + Math.sqrt(R1 * R1 - x * x);
export const sighsSoffit = (x) => sof(Math.max(-4.95, Math.min(4.95, x)));
const run = (f, a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const x = a + (b - a) * i / n; return [x, f(x)]; }), band = (g, f, lo, hi, d, z0, n, a = -H, b = H) => g.extrude([...run((x) => f(x) + lo, a, b, n), ...run((x) => f(x) + hi, b, a, n)], d, { z0 });
const WHITE = 0xf0eadc, AGED = 0xddd5c3, SHADE = 0xcfc6b3;
export function buildSighs(lod = 0) {
  const g = new Geo(), n = lod ? 10 : 28, WX = 2.42, WY = 8.75, WW = 1.22, WH = 1.42;
  g.mat(MAT.ashlar, AGED, { a: .7 }); g.extrude([...run(sighsSoffit, -H, H, n), ...run(top, H, -H, n)], D, { z0: -D / 2, holes: [-1, 1].map((s) => rectOutline(WW, WH, WY).map(([x, y]) => [x + s * WX, y])) });
  g.mat(MAT.plain, 0x14110e, { a: .3 }); for (const s of [-1, 1]) g.box(2.2, 2.2, .3, { x: s * WX, y: WY - .4, z: 0 }); // the wall between the two corridors
  g.mat(MAT.copper, 0x9b958a, { a: .5 }); band(g, top, -.02, .16, D + .5, -D / 2 - .25, n); // lead roof
  for (const q of [0, 1]) { g.push(); if (q) g.rotateY(Math.PI); const Z = D / 2;
    // cornices ride the curve of the vault
    g.mat(MAT.stone, WHITE, { a: .8 }); band(g, top, -.17, .02, .34, Z - .02, n); band(g, top, -.32, -.17, .20, Z - .02, n); band(g, top, -.86, -.74, .10, Z - .02, n); band(g, () => 8.28, 0, .15, .17, Z - .02, 2); band(g, () => 8.28, -.16, 0, .08, Z - .02, 2);
    if (lod) { g.pop(); continue; }
    for (let i = -26; i <= 26; i++) { const x = i * .207; g.box(.1, .11, .13, { x, y: top(x) - .43, z: Z + .05 }); }
    // rusticated pilasters, block by block
    for (const x of [-4.72, -3.48, -1.36, 1.36, 3.48, 4.72]) { let y = 8.44; const Y = top(x) - .87; const k = Math.round((Y - y) / .29), h = (Y - y) / k; for (let i = 0; i < k; i++) { g.mat(MAT.stone, i % 2 ? WHITE : 0xe6dfcf, { a: .85 }); g.box(i % 2 ? .50 : .42, h - .025, i % 2 ? .15 : .10, { x, y: y + i * h, z: Z + .04, bevel: .02 }); } g.mat(MAT.stone, WHITE, { a: .8 }); g.box(.60, .12, .20, { x, y: Y - .02, z: Z + .05, bevel: .02 }); }
    // windows: a moulded frame, a keystone and a pierced slab of stone
    for (const s of [-1, 1]) { const x = s * WX; g.mat(MAT.stone, WHITE, { a: .8 }); g.push().translate(x, 0, 0); g.extrude(rectOutline(WW + .36, WH + .34, WY - .17), .14, { z0: Z - .01, holes: [rectOutline(WW, WH, WY)], bevel: .02 }); g.box(WW + .56, .10, .24, { y: WY + WH + .17, z: Z + .08, bevel: .02 }); g.box(WW + .5, .1, .22, { y: WY - .28, z: Z + .07, bevel: .02 }); g.box(.24, .34, .2, { y: WY + WH - .04, z: Z + .09, bevel: .03 });
      const nx = 4, ny = 5, cw = WW / nx, ch = WH / ny, holes = []; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) holes.push(foilOutline(Math.min(cw, ch) * .45, 4, 20, -WW / 2 + (i + .5) * cw, WY + (j + .5) * ch, .34, (i + j) % 2 ? Math.PI / 4 : 0)); g.mat(MAT.stone, 0xe2dac9, { a: .6 }); g.extrude(rectOutline(WW, WH, WY), .09, { z0: Z - .20, holes }); g.pop(); }
    // the Grimani arms between them, under a garland
    g.mat(MAT.stone, WHITE, { a: .75 }); g.at(0, 9.62, Z, () => { g.push().scale(1, 1.22, .42); g.sphere(.50, 24, 14); g.pop(); g.push().rotateX(Math.PI / 2); g.pop(); const ring = []; for (let i = 0; i < 28; i++) { const t = i / 28 * TAU; ring.push([Math.sin(t) * (.60 + .05 * Math.cos(6 * t)), Math.cos(t) * (.74 + .05 * Math.cos(6 * t)), .09]); } g.tube(ring, .07, 7, { closed: true }); for (const s of [-1, 1]) { const v = []; for (let i = 0; i <= 26; i++) { const t = i / 26, a = t * TAU * 1.35, r = .24 * (1 - t * .8); v.push([s * (.56 + Math.sin(a) * r), .66 + Math.cos(a) * r - .24, .12]); } g.tube(v, .045, 6); const w = []; for (let i = 0; i <= 16; i++) { const t = i / 16; w.push([s * (.12 + t * .78), -.80 - Math.sin(t * Math.PI) * .20 + t * .12, .10]); } g.tube(w, .075, 7); } for (let i = 0; i < 3; i++) g.box(.60, .05, .06, { y: -.28 + i * .24, z: .2, bevel: .02 }); g.at(0, .92, .06, () => g.lathe([[0, .34], [.10, .28], [.17, .16], [.20, 0], [.12, -.04], [0, -.04]], 14)); });
    // voussoirs with their masks
    const N = 17, A = Math.asin(4.95 / R0), cy = SPRING + RISE - R0; for (let i = 0; i < N; i++) { const a0 = -A + 2 * A * i / N + .004, a1 = -A + 2 * A * (i + 1) / N - .004, big = i % 4 === 0, r1 = R0 + (big ? .62 : .50), P = (a, r) => [Math.sin(a) * r, cy + Math.cos(a) * r]; g.mat(MAT.stone, i % 2 ? WHITE : 0xe4dccb, { a: .85 }); g.extrude([P(a0, R0 - .02), P((a0 + a1) / 2, R0 - .02), P(a1, R0 - .02), P(a1, r1), P(a0, r1)], big ? .17 : .10, { z0: Z - .01, bevel: .02 }); if (big && i > 0 && i < N - 1) { const am = (a0 + a1) / 2, [mx, my] = P(am, R0 + .26); g.at(mx, my, Z + .16, () => { g.push().rotateZ(-am); g.scale(.62); g.translate(0, -.37, 0); mask(g); g.pop(); }); } }
    // scrolls and finials along the top
    g.mat(MAT.stone, WHITE, { a: .9 }); for (const s of [-1, 1]) for (const [x0, k] of [[4.35, 1], [1.95, .72]]) { const v = []; for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * TAU * 1.6 - .5, r = .46 * k * (1 - t * .86); v.push([s * (x0 - Math.sin(a) * r), top(x0) + .16 + .44 * k + Math.cos(a) * r, Z - .12]); } g.tube(v, .085 * k, 8); const w = []; for (let i = 0; i <= 14; i++) { const t = i / 14, x = x0 - .3 * k - t * 1.7 * k; w.push([s * x, top(x) + .16 + (.80 * k) * (1 - t) ** 1.7 + .07, Z - .12]); } g.tube(w, .085 * k, 8); }
    g.pop(); }
  if (!lod) { g.mat(MAT.stone, WHITE, { a: .9 }); for (const z of [-D / 2 + .12, D / 2 - .12]) g.at(0, top(0) + .14, z, () => { g.box(.5, .22, .4, { bevel: .03 }); g.at(0, .22, 0, () => g.lathe([[.10, 0], [.07, .08], [.20, .22], [.24, .36], [.16, .50], [.06, .58], [.10, .64], [0, .78]], 16)); });
    g.mat(MAT.stone, SHADE, { a: 1 }); for (const x of [-2.6, 0, 2.6]) g.extrude([...run((v) => sighsSoffit(v) - .06, x - .16, x + .16, 2), ...run((v) => sighsSoffit(v) + .1, x + .16, x - .16, 2)], D - .1, { z0: -D / 2 + .05 }); }
  return g;
}
