// Ponte di Rialto, Antonio da Ponte, 1588-91.
// Local frame: x = across the canal, z = along it, y = 0 at water level. Plan dimensions follow the OSM building parts:
// body +-23.8 x +-11.45, shop rows |z| 3.2..8.15, portico |x| < 3.8.
import { Geo, MAT, rng } from '../../core/kit.js';
import { put, paint, pillow, archBand, bayOutline, makeBaluster, balustrade, steps, lantern, lampPost, clean, shade, mix, smooth, vnoise } from './bridges_util.js';
import { relief, doveRelief, mask } from './bridges_relief.js';

const STONE = 0xe6decc, PALE = 0xece5d6, LEAD = 0x8f979c, BLACK = 0x17191a, SLAB = 0x74726e, WARM = 0xe9d8b4;
const R = 19.4, CY = -12.08, AMAX = 0.985;           // intrados circle: 28.8 m span at y=0.92, crown 7.32
const XE = 23.8, XL = 26.9, ZW = 10.95;              // body end, landing end, spandrel wall plane
const SL = 0.268, L0 = 9.06, D0 = 9.0;               // ramp slope, cornice top at the crown, crown pavement
const AV = 0.98;                                     // archivolt height
const soft = (d) => (d + Math.sqrt(d * d + 1.44)) / 2;
const L = (x) => L0 - SL * (soft(Math.abs(x) - 4.4) - soft(-4.4)); // cornice line
const LA = (x) => L0 - SL * (Math.abs(x) - 4.4);     // straight ramp line for the arcades
const LEND = L(XE), YEND = LEND - 0.06, GROUND = 1.1;
export const rialtoSoffit = (x) => (Math.abs(x) < 15.9 ? CY + Math.sqrt(R * R - x * x) : null);

const stoneBlock = (g, r, base = STONE, amt = 0.16, a = 0.8) => { const k = 1 - amt / 2 + amt * r(); g.mat(MAT.stone, shade(base, k, (r() - 0.5) * 0.05), { a }); };

// ---- the arch -------------------------------------------------------------------------------------------------
function soffit(g, lod) {
  const nu = lod ? 12 : 56, nv = lod ? 2 : 14, n0 = g.vertexCount, z = ZW + 0.1;
  g.mat(MAT.ashlar, 0xd2cab8, { a: 1 });
  // u runs along the canal so the courses lie parallel to the springing, as built
  g.grid(nu, nv, (u, v) => { const a = mix(-AMAX, AMAX, u); return [Math.sin(a) * R, CY + Math.cos(a) * R, mix(-z, z, v)]; }, { flip: false, uv: (u, v) => [mix(-z, z, v) / 1.25, (mix(-AMAX, AMAX, u) * R) / 1.25] });
  paint(g, n0, (x, y, zz) => {
    const drip = vnoise(zz * 0.9 + 7, x * 0.16), blot = vnoise(x * 0.35 + 3, zz * 0.35);
    return mix(0.40, 0.92, smooth(0.6, 5.6, y)) * (0.70 + 0.42 * drip) * (0.82 + 0.3 * blot);
  });
}

function spandrel(g, lod) { // south face, facing +z
  const r = rng(11), n0 = g.vertexCount;
  const prof = lod ? [[0, ZW - 0.1], [0, ZW + 0.1], [0.8, ZW + 0.16], [AV, ZW + 0.24], [AV, ZW]]
    : [[0, ZW + 0.02], [0.02, ZW + 0.1], [0.40, ZW + 0.1], [0.415, ZW + 0.135], [0.76, ZW + 0.135], [0.775, ZW + 0.165], [0.82, ZW + 0.20], [0.87, ZW + 0.215], [0.90, ZW + 0.25], [AV, ZW + 0.25], [AV, ZW]];
  if (lod) g.mat(MAT.stone, STONE, { a: 0.8 });
  archBand(g, 0, CY, R, -AMAX, AMAX, lod ? 26 : 73, prof, lod ? {} : { joint: 0.02, gap: 0.009, jointMax: 0.77, tone: () => stoneBlock(g, r, PALE, 0.11, 0.7) });
  // wall: courses laid square to the thrust, i.e. tilted down towards the banks
  const xr = (R + AV) * Math.sin(AMAX), T = 0.62, ct = Math.cos(T) / 1.35, st = Math.sin(T) / 1.35;
  const wall = (xa, xb, nx, ny, bot) => {
    for (const s of [1, -1]) g.grid(nx, ny, (u, v) => { const x = mix(xa, xb, s > 0 ? u : 1 - u), y0 = bot(x), y1 = L(x) - 0.38; return [s * x, mix(y0, y1, v), ZW]; }, { uv: (u, v) => { const x = mix(xa, xb, s > 0 ? u : 1 - u), y = mix(bot(x), L(x) - 0.38, v); return [(x * ct - y * st) * s, x * st + y * ct]; } });
  };
  g.mat(MAT.ashlar, STONE, { a: 1 });
  const extr = (x) => CY + Math.sqrt((R + AV - 0.02) ** 2 - x * x);
  wall(0, xr, lod ? 7 : 24, lod ? 1 : 4, extr); wall(xr, XE, lod ? 2 : 8, lod ? 2 : 8, () => -0.9);
  // corbel blocks carrying the cornice
  const nb = 32, sp = 0.728;
  for (let k = -nb; k <= nb; k++) {
    const x = k * sp, y = L(x) - 0.4, t = Math.atan((L(x + 0.1) - L(x - 0.1)) / 0.2);
    if (lod && k % 2) continue;
    stoneBlock(g, r, PALE, 0.14, 0.85);
    g.push().translate(x, y, ZW).rotateZ(t); g.box(lod ? 0.5 : 0.35, 0.33, 0.36, { y: -0.33, z: 0.16, bevel: lod ? 0 : 0.014, skip: 'bt' }); g.pop();
  }
  // cornice slab with cyma
  const path = []; for (let x = -XE; x <= XE + 1e-6; x += Math.abs(x) < 7 ? 0.7 : 1.4) path.push([x, L(x), ZW]); if (path[path.length - 1][0] < XE - 0.01) path.push([XE, L(XE), ZW]);
  g.mat(MAT.stone, PALE, { a: 0.95 });
  g.sweep(lod ? [[0, -0.4], [0.4, -0.4], [0.5, 0], [0, 0.02]] : [[0, -0.4], [0.40, -0.4], [0.40, -0.25], [0.425, -0.235], [0.43, -0.19], [0.465, -0.13], [0.495, -0.085], [0.5, -0.06], [0.5, -0.005], [0.48, 0.008], [-0.05, 0.03]], path, { crease: 0.6 });
  // keystone: scrolled console rising into the cornice
  g.mat(MAT.stone, PALE, { a: 0.6 });
  const ky = CY + R;
  if (lod) g.box(0.64, 1.05, 0.36, { x: 0, y: ky - 0.06, z: ZW + 0.2, skip: 'b' });
  else {
    const S = (t) => 0.30 + 0.13 * Math.exp(-(((t - 0.9) / 0.13) ** 2)) + 0.05 * Math.exp(-(((t - 0.05) / 0.09) ** 2)) + 0.05 * t, wd = (t) => mix(0.27, 0.36, t), m = 20, y = (v) => ky - 0.08 + v * 1.12;
    g.grid(2, m, (u, v) => [mix(-1, 1, u) * wd(v), y(v), ZW + S(v)]);
    for (const s of [1, -1]) g.grid(1, m, (u, v) => { const q = s > 0 ? u : 1 - u; return [s * wd(v), y(v), ZW + S(v) * (1 - q)]; });
    for (const s of [1, -1]) g.grid(1, m, (u, v) => [s * wd(v) * 0.86 + (u - 0.5) * 0.05, y(v), ZW + S(v) + 0.018]);
    g.quad([-0.27, ky - 0.08, ZW], [0.27, ky - 0.08, ZW], [0.27, ky - 0.08, ZW + S(0)], [-0.27, ky - 0.08, ZW + S(0)]);
  }
  paint(g, n0, (x, y, z, nx, ny) => {
    const under = smooth(0.0, 0.9, L(x) - 0.45 - y); // soot below the cornice
    const damp = mix(0.72, 1, smooth(0.9, 3.4, y));
    const run = smooth(0.52, 0.9, vnoise(x * 2.1 + 5, y * 0.12)) * smooth(3.4, 0.2, L(x) - y); // rain runs from the corbels
    return (0.70 + 0.30 * under) * damp * (0.84 + 0.28 * vnoise(x * 0.8, y * 0.22 + 4)) * (1 - 0.34 * run) * (ny < -0.5 ? 0.8 : 1);
  });
}

function panelFrame(g, w, h, lod) { // moulded frame facing +z with its lower-left corner at the origin
  const o = [[-0.13, -0.13], [w + 0.13, -0.13], [w + 0.13, h + 0.13], [-0.13, h + 0.13]], i = [[0, 0], [w, 0], [w, h], [0, h]];
  g.mat(MAT.stone, PALE, { a: 0.8 });
  g.extrude(o, 0.1, { holes: [i], bevel: lod ? 0 : 0.03, back: false });
  if (!lod) g.extrude([[-0.19, -0.19], [w + 0.19, -0.19], [w + 0.19, h + 0.19], [-0.19, h + 0.19]], 0.045, { holes: [[[-0.1, -0.1], [w + 0.1, -0.1], [w + 0.1, h + 0.1], [-0.1, h + 0.1]]], bevel: 0.015, back: false });
}
function sculpture(g, lod) {
  const k = 0.95, put3 = (name, x, y, side) => g.at(side * x, y, side * ZW, () => g.translate(-0.8 * k, 0, 0.005).add(relief(new Geo(), name, { lod, s: k })), side < 0 ? Math.PI : 0);
  // south: the Annunciation reads across the arch, Gabriel on the San Polo side, the dove on the key, the Virgin opposite
  put3('gabriel', -14.36, 3.22, 1); put3('virgin', 14.36, 3.22, 1);
  for (const sx of [1, -1]) g.at(sx * 14.36, 3.24, ZW, () => { g.mat(MAT.stone, PALE, { a: 0.8 }); if (lod) g.box(1.36, 0.2, 0.26, { y: -0.2, z: 0.1, skip: 'b' }); else g.sweep([[0, -0.3], [0.06, -0.27], [0.10, -0.17], [0.20, -0.13], [0.20, -0.07], [0.24, -0.05], [0.24, 0], [0, 0.01]], [[-0.68, 0, 0], [0.68, 0, 0]], { caps: true }); }); // carved ledges under the figures
  g.at(0, CY + R + 0.2, ZW + 0.325, () => g.scale(0.88).translate(-0.36, 0, 0).add(doveRelief(new Geo(), { lod })));
  // north: the patrons of the Republic in framed niches
  put3('theodore', -14.36, 3.12, -1); put3('mark', 14.36, 3.12, -1);
  g.at(0, CY + R + 0.1, -ZW - 0.325, () => g.add(mask(new Geo(), { lod, s: 0.98 })), Math.PI);
  for (const sx of [1, -1]) {
    g.at(sx * 14.36, 3.06, -ZW, () => { g.translate(-0.8 * k - 0.04, 0, 0); panelFrame(g, 1.6 * k + 0.08, 2.24 * k + 0.05, lod); }, Math.PI);
    for (const sz of [1, -1]) { // inscription tablets of Doge Pasquale Cicogna
      g.at(sx * 17.6, 2.35, sz * ZW, () => {
        g.translate(-0.85, 0, 0); panelFrame(g, 1.7, 1.25, lod); g.mat(MAT.stone, 0xf0eadc, { a: 0.4 }).quad([0, 0, 0.03], [1.7, 0, 0.03], [1.7, 1.25, 0.03], [0, 1.25, 0.03]);
        if (!lod) { const r = rng(5 + sx + sz * 3); g.mat(MAT.stone, 0x7d766a, { a: 0.2 }); for (let l = 0; l < 6; l++) { let x = 0.16 + r() * 0.1; const y = 1.05 - l * 0.165; while (x < 1.5) { const w = 0.045 + r() * 0.03; g.quad([x, y, 0.034], [x + w * 0.35, y, 0.034], [x + w * 0.35, y + 0.09, 0.034], [x, y + 0.09, 0.034]); if (r() > 0.4) g.quad([x, y + 0.075, 0.034], [x + w, y + 0.075, 0.034], [x + w, y + 0.09, 0.034], [x, y + 0.09, 0.034]); x += w + 0.035 + (r() > 0.82 ? 0.07 : 0); } } }
      }, sz < 0 ? Math.PI : 0);
    }
  }
}

// ---- shops ----------------------------------------------------------------------------------------------------
const X0 = 3.8, BAY = (XE - X0) / 6, OR = 1.28, SPR = 2.62, CB = 4.24, CT = 4.76; // opening radius, springing, cornice bottom / top above the ramp line
const bays = Array.from({ length: 6 }, (_, i) => { const xc = X0 + BAY * (i + 0.5), F = LA(xc) - 0.06; return { xc, F, S: F + SPR, x0: xc - BAY / 2, x1: xc + BAY / 2 }; });

/** One six-bay arcade front for x>0, wall plane z=0, facing +z */
function arcadeFront(lod, plain = false) {
  const g = new Geo(), r = rng(23);
  for (const b of bays) {
    g.mat(MAT.ashlar, STONE, { a: 0.75 });
    g.extrude(bayOutline(b.x0, b.x1, LA(b.x1) - 0.55, b.xc, OR, b.S, (x) => LA(x) + CB + 0.02, lod ? 8 : plain ? 12 : 18), 0.5, { z0: -0.5, back: false });
    g.mat(MAT.stone, PALE, { a: 0.6 });
    archBand(g, b.xc, b.S, OR, -Math.PI / 2, Math.PI / 2, lod ? 8 : plain ? 12 : 18, lod || plain ? [[0, 0], [0.02, 0.06], [0.24, 0.07], [0.24, 0]] : [[0, 0], [0.005, 0.045], [0.15, 0.045], [0.155, 0.065], [0.19, 0.075], [0.205, 0.1], [0.245, 0.1], [0.245, 0]]);
    if (lod) continue;
    // keystone
    const kz = 0.17, ka = 0.13, kb = 0.2, y0 = b.S + OR - 0.05, y1 = LA(b.xc) + CB;
    g.quad([b.xc - ka, y0, kz - 0.05], [b.xc + ka, y0, kz - 0.05], [b.xc + kb, y1, kz], [b.xc - kb, y1, kz]).quad([b.xc + ka, y0, kz - 0.05], [b.xc + ka, y0, 0], [b.xc + kb, y1, 0], [b.xc + kb, y1, kz]).quad([b.xc - ka, y0, 0], [b.xc - ka, y0, kz - 0.05], [b.xc - kb, y1, kz], [b.xc - kb, y1, 0]).quad([b.xc - ka, y0, 0], [b.xc + ka, y0, 0], [b.xc + ka, y0, kz - 0.05], [b.xc - ka, y0, kz - 0.05]);
    // rusticated piers: long and short courses either side of each opening, each up to its own springing
    const half = (BAY - 2 * OR) / 2, base = b.F - 0.3, nC = plain ? 4 : 7, ch = (b.S - 0.13 - base) / nC;
    for (const s of [1, -1]) for (let k = 0; k < nC; k++) {
      const e = b.xc + s * OR, w = half - (k % 2 ? 0.012 : 0.1), xa = Math.min(e, e + s * w), y = base + k * ch;
      stoneBlock(g, r, STONE, 0.2, 0.7); pillow(g, xa + 0.004, xa + w - 0.004, y + 0.006, y + ch - 0.006, 0, 0.045, 0.02);
    }
    g.mat(MAT.stone, PALE, { a: 0.6 });
    for (const s of [1, -1]) g.box(half + 0.02, 0.13, 0.12, { x: b.xc + s * (OR + half / 2 - 0.02), y: b.S - 0.13, z: 0.04, bevel: 0.02, skip: 'b' });
  }
  // entablature following the ramp
  const P = [[X0 - 0.1, LA(X0 - 0.1) + CB, 0], [XE, LA(XE) + CB, 0]];
  g.mat(MAT.stone, PALE, { a: 0.8 });
  g.sweep(lod ? [[0, 0], [0.08, 0.02], [0.12, 0.24], [0.36, 0.3], [0.44, CT - CB], [-0.3, CT - CB + 0.05]] : [[0, -0.05], [0.045, -0.04], [0.045, 0.05], [0.075, 0.065], [0.09, 0.1], [0.09, 0.24], [0.30, 0.25], [0.30, 0.34], [0.32, 0.355], [0.34, 0.40], [0.39, 0.445], [0.42, 0.47], [0.43, CT - CB], [-0.35, CT - CB + 0.07]], P, { crease: 0.6 });
  if (!lod) for (let x = X0 + 0.12, k = 0; x < XE - 0.05; x += plain ? 0.4 : 0.285, k++) { g.push().translate(x, LA(x) + CB + 0.105, 0.09).rotateZ(-Math.atan(SL)); g.box(0.15, 0.135, 0.15, { z: 0.07, skip: 'bt' }); g.pop(); }
  return g;
}

/** Shutters closing the arches on the canal side: tarred boards, a shelf at the springing, louvred lunettes. */
function shutters(lod, seed) {
  const g = new Geo(), r = rng(seed), lamps = [];
  bays.forEach((b, i) => {
    const z = -0.26, B = b.F - 0.35, k = 0.9 + r() * 0.4, tar = () => g.mat(MAT.paintedWood, shade(BLACK, k, 0.05), { a: 0.04 });
    tar();
    if (lod) {
      g.quad([b.xc - OR, B, z], [b.xc + OR, B, z], [b.xc + OR, b.S, z], [b.xc - OR, b.S, z]);
      const o = []; for (let j = 0; j <= 8; j++) { const t = (j / 8) * Math.PI; o.push([b.xc + Math.cos(t) * OR, b.S + Math.sin(t) * OR]); }
      g.extrude(o, 0.02, { z0: z, back: false }); g.box(2 * OR + 0.1, 0.09, 0.42, { x: b.xc, y: b.S - 0.05, z: -0.08 }); return;
    }
    g.mat(MAT.plain, 0x08090a, { a: 0 }).quad([b.xc - OR, B, z - 0.05], [b.xc + OR, B, z - 0.05], [b.xc + OR, b.S + 0.05, z - 0.05], [b.xc - OR, b.S + 0.05, z - 0.05]); tar();
    const n = 8, w = (2 * OR) / n;
    for (let j = 0; j < n; j++) pillow(g, b.xc - OR + j * w + 0.004, b.xc - OR + (j + 1) * w - 0.004, B, b.S, z - 0.02 - r() * 0.012, 0.03, 0.01);
    for (const y of [b.F + 0.35, b.S - 0.42]) g.box(2 * OR, 0.13, 0.05, { x: b.xc, y, z: z + 0.025, bevel: 0.008, skip: 'b' });
    // wicket door or small hatch
    if (r() < 0.6) { const dx = b.xc + r.range(-0.5, 0.5); g.box(0.09, 1.95, 0.06, { x: dx - 0.45, y: b.F + 0.05, z: z + 0.03, skip: 'b' }).box(0.09, 1.95, 0.06, { x: dx + 0.45, y: b.F + 0.05, z: z + 0.03, skip: 'b' }).box(0.99, 0.09, 0.06, { x: dx, y: b.F + 1.95, z: z + 0.03, skip: 'b' }); g.mat(MAT.metal, 0x5b5648, { a: 0.4 }).sphere(0.035, 6, 5, { x: dx + 0.32, y: b.F + 1.05, z: z + 0.07 }); tar(); }
    // projecting shelf
    g.quad([b.xc - OR - 0.05, b.S + 0.03, z], [b.xc - OR - 0.05, b.S - 0.03, 0.17], [b.xc + OR + 0.05, b.S - 0.03, 0.17], [b.xc + OR + 0.05, b.S + 0.03, z]);
    g.box(2 * OR + 0.12, 0.06, 0.05, { x: b.xc, y: b.S - 0.09, z: 0.16, bevel: 0.01 }); g.quad([b.xc - OR - 0.05, b.S - 0.09, 0.16], [b.xc - OR - 0.05, b.S - 0.06, z], [b.xc + OR + 0.05, b.S - 0.06, z], [b.xc + OR + 0.05, b.S - 0.09, 0.16]);
    // lunette: rim, two leaves of louvres, central post
    const lz = z + 0.02, r1 = OR - 0.002, r0 = OR - 0.1;
    archBand(g, b.xc, b.S, r0, -Math.PI / 2, Math.PI / 2, 14, [[0, lz - 0.05], [0, lz + 0.05], [r1 - r0, lz + 0.05]]);
    g.box(0.12, r0, 0.09, { x: b.xc, y: b.S, z: lz, skip: 'b' });
    g.mat(MAT.paintedWood, shade(BLACK, 0.35), { a: 0.1 }); const o = []; for (let j = 0; j <= 16; j++) { const t = (j / 16) * Math.PI; o.push([b.xc + Math.cos(t) * r1, b.S + Math.sin(t) * r1]); }
    g.extrude(o, 0.01, { z0: lz - 0.075, back: false });
    const lit = i !== 5 && r() < 0.28; let hatch = null;
    if (lit) { const s = r() < 0.5 ? 1 : -1; hatch = [b.xc + s * 0.42, b.S + 0.18, 0.26, 0.5]; g.mat(MAT.glass, 0xffffff, { glow: 0 }).quad([hatch[0] - hatch[2], hatch[1], lz], [hatch[0] + hatch[2], hatch[1], lz], [hatch[0] + hatch[2], hatch[1] + hatch[3], lz], [hatch[0] - hatch[2], hatch[1] + hatch[3], lz]); lamps.push([hatch[0], hatch[1] + 0.25, 0]); tar(); for (const q of [-1, 1]) g.box(0.05, hatch[3] + 0.1, 0.09, { x: hatch[0] + q * (hatch[2] + 0.02), y: hatch[1] - 0.05, z: lz + 0.02, skip: 'b' }); g.box(0.62, 0.05, 0.09, { x: hatch[0], y: hatch[1] - 0.05, z: lz + 0.02, skip: 'b' }).box(0.62, 0.05, 0.09, { x: hatch[0], y: hatch[1] + hatch[3], z: lz + 0.02, skip: 'b' }).box(0.03, hatch[3], 0.05, { x: hatch[0], y: hatch[1], z: lz + 0.02, skip: 'b' }); }
    tar();
    for (let y = 0.07; y < r0 - 0.08; y += 0.098) for (const s of [1, -1]) {
      const e = Math.sqrt(r0 * r0 - (y + 0.09) ** 2), xa = b.xc + (s > 0 ? 0.06 : -e), xb = b.xc + (s > 0 ? e : -0.06); if (xb - xa < 0.05) continue;
      if (hatch && Math.sign(hatch[0] - b.xc) === s && b.S + y > hatch[1] - 0.12 && b.S + y < hatch[1] + hatch[3]) continue;
      g.quad([xa, b.S + y, lz + 0.035], [xb, b.S + y, lz + 0.035], [xb, b.S + y + 0.085, lz - 0.05], [xa, b.S + y + 0.085, lz - 0.05]);
    }
  });
  return { g, lamps };
}

/** Shop fronts towards the central stair (seen from the portico and from above). */
function shopfronts(lod, seed) {
  const g = new Geo(), r = rng(seed), goods = [0xa3262c, 0xd8a13a, 0x2f5d7c, 0xe7d9bd, 0x6b2f4a, 0x3f7a5b, 0xc9612e];
  bays.forEach((b) => {
    const z = -0.3, B = b.F - 0.4, open = r() < 0.6, W = OR;
    const lun = () => { const o = []; for (let j = 0; j <= 12; j++) { const t = (j / 12) * Math.PI; o.push([b.xc + Math.cos(t) * W, b.S + Math.sin(t) * W]); } g.extrude(o, 0.02, { z0: z, back: false }); };
    g.mat(MAT.paintedWood, 0x1c1f1f, { a: 0.3 }); lun();
    g.mat(MAT.stone, PALE, { a: 0.6 }).box(2 * W + 0.2, 0.11, 0.5, { x: b.xc, y: b.S - 0.05, z: -0.02, bevel: lod ? 0 : 0.025 });
    g.mat(MAT.paintedWood, r.pick([0x2a1c14, 0x5b2318, 0x22302b, 0x1b1b1d]), { a: 0.2 }).box(2 * W, 0.5, 0.12, { x: b.xc, y: b.S - 0.56, z: z + 0.1, skip: 'b' });
    if (open) {
      g.mat(MAT.plaster, 0xe8c078, { a: 0, glow: 0.55 }).quad([b.xc - W, B, z - 0.35], [b.xc + W, B, z - 0.35], [b.xc + W, b.S - 0.5, z - 0.35], [b.xc - W, b.S - 0.5, z - 0.35]);
      g.mat(MAT.stone, STONE, { a: 0.5 }).box(2 * W, 0.75, 0.3, { x: b.xc, y: B, z: z - 0.1, skip: 'bu' });
      if (!lod) {
        for (let s = 0; s < 2; s++) { const y = b.F + 0.55 + s * 0.7; g.mat(MAT.paintedWood, 0x6d4a2c, { a: 0.2 }).box(2 * W, 0.03, 0.25, { x: b.xc, y, z: z - 0.2, skip: 'b' }); let x = b.xc - W + 0.1; while (x < b.xc + W - 0.15) { const w = r.range(0.16, 0.3), h = r.range(0.14, 0.36); g.mat(MAT.cloth, r.pick(goods), { glow: 0.3 }); if (r() < 0.5) g.box(w, h, 0.12, { x: x + w / 2, y: y + 0.03, z: z - 0.2, skip: 'bu' }); else g.sphere(w * 0.6, 6, 4, { x: x + w / 2, y: y + 0.03 + w * 0.6, z: z - 0.18, sy: 1.15 }); x += w + r.range(0.03, 0.1); } }
        g.mat(MAT.metal, 0x2a2622, { a: 0.4 }); for (const s of [-1, -0.15, 1]) g.box(0.05, b.S - 0.5 - b.F, 0.05, { x: b.xc + s * (W - 0.03), y: b.F, z: z + 0.05, skip: 'bu' });
      }
    } else {
      g.mat(MAT.metal, 0x9aa09f, { a: 0.25 }); const h = b.S - 0.5 - B;
      if (lod) g.quad([b.xc - W, B, z], [b.xc + W, B, z], [b.xc + W, b.S - 0.5, z], [b.xc - W, b.S - 0.5, z]);
      else g.grid(1, 24, (u, v) => [b.xc + mix(-W, W, u), B + h * v, z + 0.02 * Math.sin(v * 24 * 1.571)]);
    }
    if (lod) return;
    g.mat(MAT.metal, 0x1a1c1c, { a: 0.3 }); for (let x = -W + 0.12; x < W; x += 0.26) g.box(0.02, Math.min(0.45, Math.sqrt(Math.max(0, W * W - x * x)) - 0.05), 0.018, { x: b.xc + x, y: b.S + 0.06, z: -0.12, skip: 'utb' }); g.box(2 * W - 0.2, 0.025, 0.025, { x: b.xc, y: b.S + 0.42, z: -0.12 });
    // canvas awning on iron arms
    if (r() < 0.65) { const out = r.range(0.55, 1.25), y0 = b.S + 0.02, y1 = y0 - out * 0.42, c = r.pick([0xb9ab8c, 0xd8ccb0, 0x7a8a80, 0x8c2f2a]); g.mat(MAT.cloth, c, { a: 0.4, flex: 0.05 }); g.grid(3, 3, (u, v) => [b.xc + mix(-W - 0.05, W + 0.05, u), mix(y1, y0, v) - 0.05 * Math.sin(v * Math.PI), mix(out, 0.2, v)]); g.grid(3, 3, (u, v) => [b.xc + mix(W + 0.05, -W - 0.05, u), mix(y1, y0, v) - 0.05 * Math.sin(v * Math.PI) - 0.012, mix(out, 0.2, v)]); g.grid(18, 1, (u, v) => [b.xc + mix(-W - 0.05, W + 0.05, u), y1 - (1 - v) * (0.13 + 0.035 * Math.cos(u * 18 * Math.PI)), out + 0.005]); g.mat(MAT.metal, 0x222424, { a: 0.3 }); for (const s of [-1, 1]) g.tube([[b.xc + s * W, y1, out], [b.xc + s * W, y0 - 0.9, 0.1]], 0.016, 5); }
  });
  return g;
}

/** Lead barrel roof with standing seams plus the closed gable wall at the bank end, for one row (x>0, z>0) */
function rowShell(lod) {
  const g = new Geo(), z0 = 3.2 - 0.22, z1 = 8.15 + 0.22, zc = (z0 + z1) / 2, hw = (z1 - z0) / 2, rise = 1.22;
  const Y = (x, q) => LA(x) + CT + 0.05 + rise * Math.sqrt(Math.max(0, 1 - q * q * 0.94)) - rise * Math.sqrt(0.06), xe = XE - 0.02;
  const n0 = g.vertexCount; g.mat(MAT.plain, LEAD, { a: 0.38 });
  const nu = lod ? 8 : 18, nv = lod ? 1 : 10; g.grid(nu, nv, (u, v) => { const q = -Math.cos(u * Math.PI); return [mix(X0 - 0.05, xe, v), Y(mix(X0 - 0.05, xe, v), q), zc + q * hw]; });
  paint(g, n0, (x, y, z) => 0.80 + 0.36 * vnoise(x * 1.3, z * 0.7) - 0.12 * vnoise(x * 0.35, z * 3));
  if (!lod) {
    g.mat(MAT.plain, shade(LEAD, 1.12), { a: 0.42 });
    for (let x = X0 + 0.75; x < XE; x += 0.9) { const p = (q, dx, dy) => [x + dx, Y(x + dx, q) + dy, zc + q * hw], m = 14; for (let k = 0; k < m; k++) { const a = -Math.cos((k / m) * Math.PI), b = -Math.cos(((k + 1) / m) * Math.PI); g.quad(p(a, -0.04, 0), p(b, -0.04, 0), p(b, 0, 0.06), p(a, 0, 0.06)).quad(p(a, 0, 0.06), p(b, 0, 0.06), p(b, 0.04, 0), p(a, 0.04, 0)); } }
  }
  // bank gable
  const F = YEND, T = LA(XE) + CB, half = 2.475, c = 5.675, n1 = g.vertexCount;
  g.push().translate(XE, 0, c).rotateY(Math.PI / 2);
  const nG = lod ? 6 : 16, crown = []; for (let k = 0; k <= nG; k++) { const q = Math.cos((k / nG) * Math.PI); crown.push([q * hw, Y(XE, q)]); }
  const o = [[-half, F - 0.4], [half, F - 0.4], [half, T], [hw, T + 0.2], ...crown, [-hw, T + 0.2], [-half, T]];
  const door = [[-0.8, F + 0.02], [0.8, F + 0.02], [0.8, F + 2.4]]; for (let k = 1; k < 10; k++) { const t = (k / 10) * Math.PI; door.push([Math.cos(t) * 0.8, F + 2.4 + Math.sin(t) * 0.8]); } door.push([-0.8, F + 2.4]);
  g.mat(MAT.ashlar, STONE, { a: 0.8 }).extrude(o, 0.3, { z0: -0.3, holes: [door], back: false });
  g.mat(MAT.paintedWood, 0x20241f, { a: 0.3 }).quad([-0.85, F, -0.2], [0.85, F, -0.2], [0.85, F + 3.25, -0.2], [-0.85, F + 3.25, -0.2]);
  g.mat(MAT.stone, PALE, { a: 0.7 });
  if (!lod) {
    archBand(g, 0, F + 2.4, 0.8, -Math.PI / 2, Math.PI / 2, 14, [[0, 0], [0.01, 0.05], [0.14, 0.05], [0.17, 0.08], [0.2, 0.08], [0.2, 0]]);
    const r = rng(3); for (const s of [-1, 1]) { for (let k = 0; k < 9; k++) { const w = k % 2 ? 0.42 : 0.56, h = (T - F - 0.1) / 9; stoneBlock(g, r, STONE, 0.2, 0.7); pillow(g, s > 0 ? half - w : -half, s > 0 ? half : -half + w, F + k * h + 0.005, F + (k + 1) * h - 0.005, 0, 0.045, 0.02); } g.mat(MAT.stone, PALE, { a: 0.7 }).box(0.17, 2.4, 0.06, { x: s * 0.885, y: F, z: 0.02, bevel: 0.012, skip: 'bu' }); }
  }
  // coping following the barrel, standing a hand's breadth above the lead
  g.mat(MAT.stone, PALE, { a: 0.8 }); const up = 0.13, zf = 0.14, zb = -0.36;
  for (let k = 0; k < nG; k++) { const [ax, ay] = crown[k], [bx, by] = crown[k + 1]; g.quad([bx, by + up, zb], [bx, by + up, zf], [ax, ay + up, zf], [ax, ay + up, zb]); g.quad([bx, by - 0.09, zf], [ax, ay - 0.09, zf], [ax, ay + up, zf], [bx, by + up, zf]); g.quad([bx, by - 0.09, 0], [ax, ay - 0.09, 0], [ax, ay - 0.09, zf], [bx, by - 0.09, zf]); g.quad([ax, ay - 0.1, zb], [bx, by - 0.1, zb], [bx, by + up, zb], [ax, ay + up, zb]); }
  g.sweep([[0, 0], [0.05, 0.02], [0.07, 0.12], [0.14, 0.16], [0.16, 0.24], [0, 0.26]], [[-half - 0.02, T - 0.12, 0], [half + 0.02, T - 0.12, 0]], { caps: true });
  g.pop();
  return g;
}

// ---- portico at the crown -------------------------------------------------------------------------------------
const PX = 3.8, PO = 2.2, PS = 3.75, PE = 5.18, PT = 5.95, PA = 7.3, PZ0 = 2.55, PZ1 = 8.85; // half width, half opening, springing, entablature bottom / top, apex, z range
function portico(lod) {
  const g = new Geo(), r = rng(41), D = D0, seg = lod ? 12 : 24, n0 = g.vertexCount;
  // one solid with the passage cut through: front, back, side walls and barrel vault
  const o = [[-PX, D - 0.3], [-PO, D - 0.3], [-PO, D + PS]]; for (let k = 1; k < seg; k++) { const t = Math.PI * (1 - k / seg); o.push([Math.cos(t) * PO, D + PS + Math.sin(t) * PO]); } o.push([PO, D + PS], [PO, D - 0.3], [PX, D - 0.3], [PX, D + PT], [0, D + PA - 0.12], [-PX, D + PT]);
  g.mat(MAT.ashlar, STONE, { a: 0.7 }).extrude(o, PZ1 - PZ0, { z0: PZ0 });
  // warm washed lining of the passage, lit after dusk
  const lin2 = (z0, z1) => { g.mat(MAT.plaster, WARM, { a: 0.35, glow: 0.42 }); const q = PO - 0.015; g.grid(lod ? 10 : 20, lod ? 1 : 2, (u, v) => { const t = u * Math.PI; return [-Math.cos(t) * q, D + PS + Math.sin(t) * q, mix(z0, z1, v)]; }); for (const s of [1, -1]) s < 0 ? g.quad([-q, D, z1], [-q, D, z0], [-q, D + PS, z0], [-q, D + PS, z1]) : g.quad([q, D, z0], [q, D, z1], [q, D + PS, z1], [q, D + PS, z0]); };
  lin2(PZ0 + 0.85, PZ1 - 0.85);
  for (const f of [0, 1]) { // f=0 canal front, f=1 front to the central stair
    const Z = f ? -PZ0 : PZ1, h = new Geo(), arch = lod ? [[0, Z], [0.02, Z + 0.08], [0.3, Z + 0.1], [0.32, Z]] : [[0, Z], [0.01, Z + 0.06], [0.16, Z + 0.06], [0.165, Z + 0.09], [0.25, Z + 0.1], [0.27, Z + 0.14], [0.33, Z + 0.15], [0.33, Z]];
    h.mat(MAT.stone, PALE, { a: 0.55 }); archBand(h, 0, D + PS, PO, -Math.PI / 2, Math.PI / 2, lod ? 12 : 21, arch, lod ? {} : { joint: 0.012, gap: 0.008, tone: () => stoneBlock(h, r, PALE, 0.14, 0.55) });
    const c = (PO + PX) / 2 + 0.06, pw = PX - PO - 0.12 - 0.06;
    for (const s of [1, -1]) {
      const X = s * c;
      if (!lod) {
        const nC = 9, y0 = D + 0.5, ch = (PE - 0.42 - 0.5) / nC; for (let k = 0; k < nC; k++) { stoneBlock(h, r, STONE, 0.18, 0.6); const w = pw / 2 - (k % 2 ? 0.05 : 0); pillow(h, X - w, X + w, y0 + k * ch + 0.006, y0 + (k + 1) * ch - 0.006, Z, 0.13, 0.026); }
      } else { h.mat(MAT.stone, STONE, { a: 0.6 }).box(pw, PE - 0.4, 0.13, { x: X, y: D, z: Z + 0.065, skip: 'b' }); }
    }
    put(g, h, { sz: f ? -1 : 1 });
    // keystone with a grotesque mask climbing into the tympanum
    g.push(); if (f) g.rotateY(Math.PI); g.translate(0, D + PS + PO - 0.12, Z); g.mat(MAT.stone, PALE, { a: 0.55 });
    g.extrude([[-0.24, 0], [0.24, 0], [0.33, 0.8], [-0.33, 0.8]], 0.2, { bevel: lod ? 0 : 0.03, back: false }); if (!f) g.at(0, 0.02, 0.18, () => g.add(mask(new Geo(), { lod, s: 0.95 }))); g.pop();
  }
  // base, capital and broken entablature wrap each pier on its three outer faces
  const wrap = (prof, y, inn, off) => { for (const s of [1, -1]) { const h = new Geo(); h.mat(MAT.stone, PALE, { a: 0.65 }); const x0 = inn, x1 = PX + off, za = PZ1 + off, zb = PZ0 - off; h.sweep(prof, [[x0, y, za], [x1, y, za], [x1, y, zb], [x0, y, zb]], { caps: true, crease: 0.6 }); put(g, h, { sx: s }); } };
  const imp = PO + 0.1;
  wrap(lod ? [[0, 0], [0.2, 0.0], [0.14, 0.45], [0, 0.45]] : [[0, -0.05], [0.21, -0.05], [0.21, 0.24], [0.19, 0.27], [0.21, 0.31], [0.21, 0.37], [0.17, 0.42], [0.14, 0.47], [0, 0.48]], D, imp, 0);
  wrap(lod ? [[0, 0], [0.24, 0.36], [0, 0.38]] : [[0, 0], [0.16, 0], [0.175, 0.03], [0.16, 0.06], [0.135, 0.07], [0.135, 0.17], [0.16, 0.18], [0.17, 0.2], [0.22, 0.26], [0.235, 0.29], [0.26, 0.295], [0.26, 0.37], [0, 0.385]], D + PE - 0.4, imp, 0);
  wrap(lod ? [[0, 0], [0.12, 0], [0.14, 0.45], [0.42, 0.55], [0.5, PT - PE], [0, PT - PE + 0.02]] : [[0, 0], [0.13, 0], [0.13, 0.12], [0.155, 0.13], [0.155, 0.22], [0.19, 0.25], [0.14, 0.27], [0.14, 0.46], [0.19, 0.48], [0.22, 0.53], [0.40, 0.54], [0.40, 0.635], [0.42, 0.65], [0.44, 0.69], [0.49, 0.74], [0.5, PT - PE], [0, PT - PE + 0.015]], D + PE, imp + 0.12, 0);
  // raking cornices
  const ov = 0.5, sl = (PA - PT) / PX, rk = lod ? [[0, -0.3], [0.36, -0.26], [0.5, 0.06], [-0.1, 0.1]] : [[0, -0.36], [0.05, -0.34], [0.07, -0.28], [0.12, -0.24], [0.36, -0.22], [0.36, -0.12], [0.385, -0.1], [0.4, -0.05], [0.47, 0.01], [0.5, 0.03], [0.5, 0.08], [-0.1, 0.12]];
  const rp = [[-PX - ov, D + PT - ov * sl + 0.1, 0], [0, D + PA + 0.1, 0], [PX + ov, D + PT - ov * sl + 0.1, 0]];
  for (const s of [1, -1]) { const h = new Geo(); h.mat(MAT.stone, PALE, { a: 0.75 }).sweep(rk, rp.map(([x, y]) => [x, y, 0]), { caps: true, crease: 0.6 }); if (!lod) for (let x = -PX + 0.1; x < PX; x += 0.34) { if (Math.abs(x) < 0.4) continue; h.push().translate(x, D + PA + 0.1 - Math.abs(x) * sl - 0.35, 0).rotateZ(-Math.sign(x) * Math.atan(sl)).box(0.17, 0.12, 0.2, { z: 0.16, skip: 'bt' }).pop(); } if (s > 0) put(g, h, { dz: PZ1 }); else put(g, h, { sz: -1, dz: PZ0 }); }
  // stone-slab roof, courses lapping downhill
  const za = PZ0 - 0.44, zb = PZ1 + 0.44, nC = lod ? 1 : 7;
  for (const s of [1, -1]) for (let k = 0; k < nC; k++) {
    const h = new Geo(), xa = ((PX + ov) * k) / nC, xb = ((PX + ov) * (k + 1)) / nC, y = (x) => D + PA + 0.19 - x * sl, up = lod ? 0 : 0.05, m = lod ? 1 : 6;
    for (let j = 0; j < m; j++) { h.mat(MAT.stone, shade(0xcfc9ba, 0.86 + r() * 0.24), { a: 0.9 }); const q0 = mix(za, zb, j / m) + (j && !lod ? 0.008 : 0), q1 = mix(za, zb, (j + 1) / m); h.quad([xa, y(xa), q1], [xb, y(xb) + up, q1], [xb, y(xb) + up, q0], [xa, y(xa), q0]); }
    h.quad([xb, y(xb) - 0.02, zb], [xb, y(xb) - 0.02, za], [xb, y(xb) + up, za], [xb, y(xb) + up, zb]);
    put(g, h, { sx: s });
  }
  g.mat(MAT.stone, shade(0xcfc9ba, 1), { a: 0.9 }).push().translate(0, D + PA + 0.17, (za + zb) / 2); g.box(0.34, 0.13, zb - za, { bevel: lod ? 0 : 0.05, skip: 'u' }); g.pop();
  // passage interior: transverse ribs, dado, shop doors
  if (!lod) {
    g.mat(MAT.stone, PALE, { a: 0.4, glow: 0.12 });
    for (const z of [PZ0 + 0.85, (PZ0 + PZ1) / 2, PZ1 - 0.85]) { const q = PO - 0.02, m = 14, w = 0.2, d = 0.07; const pr = [[q, -w], [q - d, -w], [q - d, w], [q, w]]; for (let k = 0; k < m; k++) { const t0 = (k / m) * Math.PI, t1 = ((k + 1) / m) * Math.PI, P = (t, p) => [Math.cos(t) * p[0], D + PS + Math.sin(t) * p[0], z + p[1]]; for (let j = 0; j < 3; j++) g.quad(P(t1, pr[j]), P(t0, pr[j]), P(t0, pr[j + 1]), P(t1, pr[j + 1])); } for (const s of [1, -1]) g.box(d, PS, 2 * w, { x: s * (q - d / 2), y: D, z, skip: 'tu' }); }
    for (const s of [1, -1]) { g.box(0.08, 0.14, PZ1 - PZ0 - 1.7, { x: s * (PO - 0.05), y: D + PS - 0.14, z: (PZ0 + PZ1) / 2 }); for (const z of [4.45, 6.95]) { g.mat(MAT.paintedWood, 0x3a2a1c, { a: 0.25 }).box(0.06, 2.5, 1.35, { x: s * (PO - 0.04), y: D, z, skip: 'u' }); g.mat(MAT.glass, 0xffffff).box(0.02, 1.45, 1.1, { x: s * (PO - 0.075), y: D + 0.9, z }); g.mat(MAT.cloth, 0xa89a78, { a: 0.5 }); g.push().translate(s * (PO - 0.05), D + 2.95, z); g.quad([0, 0, 0.75 * s], [0, 0, -0.75 * s], [-s * 0.6, -0.32, -0.75 * s], [-s * 0.6, -0.32, 0.75 * s]); g.quad([-s * 0.6, -0.33, 0.75 * s], [-s * 0.6, -0.33, -0.75 * s], [0, -0.01, -0.75 * s], [0, -0.01, 0.75 * s]); g.pop(); g.mat(MAT.stone, PALE, { a: 0.4, glow: 0.12 }); } }
  }
  // scrolled lamp bracket on the canal front
  const bx = PO - 0.05, by = D + PS + 0.15; g.mat(MAT.metal, 0x1c1f1e, { a: 0.3 });
  if (lod) g.box(0.06, 0.06, 1.5, { x: bx, y: by, z: PZ1 + 0.75 });
  else {
    g.tube([[bx, by, PZ1], [bx, by + 0.03, PZ1 + 0.8], [bx, by, PZ1 + 1.55]], 0.024, 7);
    const curl = (z, y, r0, t0, t1, dir) => { const p = []; for (let k = 0; k <= 16; k++) { const q = k / 16, t = mix(t0, t1, q), rr = r0 * (1 - q * 0.72); p.push([bx, y + Math.sin(t) * rr, z + dir * Math.cos(t) * rr]); } g.tube(p, (q) => 0.017 * (1 - q * 0.4), 5); };
    curl(PZ1 + 0.42, by - 0.3, 0.3, Math.PI * 0.5, Math.PI * 2.6, 1); curl(PZ1 + 1.05, by - 0.19, 0.19, Math.PI * 0.5, Math.PI * 2.6, -1); g.tube([[bx, by - 0.75, PZ1 + 0.02], [bx, by - 0.62, PZ1 + 0.3], [bx, by - 0.1, PZ1 + 0.95]], 0.016, 5); g.box(0.09, 1.0, 0.03, { x: bx, y: by - 0.85, z: PZ1 + 0.015 });
  }
  g.push().translate(bx, by - 0.03, PZ1 + 1.5); lantern(g, { lod, s: 1.15 }); g.pop();
  if (!lod) { g.push().translate(0, D + PS + PO - 1.0, (PZ0 + PZ1) / 2); g.mat(MAT.metal, 0x1c1f1e, { a: 0.3 }).tube([[0, 1, 0], [0, 0, 0]], 0.012, 5); lantern(g, { s: 1 }); g.pop(); }
  paint(g, n0, (x, y, z, nx, ny) => (0.9 + 0.2 * vnoise(x * 0.9 + z, y * 0.3)) * (ny < -0.6 ? 0.85 : 1));
  return g;
}

// ---- walks and stairs -----------------------------------------------------------------------------------------
/** treads following the ramp for the outer walks (n even steps) */
function walkTreads(n) { const xs = 3.95, o = []; for (let k = 0; k < n; k++) { const a = mix(xs, XE, k / n), b = mix(xs, XE, (k + 1) / n); o.push([a, b, L(a) - 0.06]); } return o; }
/** central stair: broad landings broken by flights of 4-5 low steps */
function centralTreads() { const o = [], groups = [4, 5, 4, 5, 4, 5, 4, 5], total = groups.reduce((s, v) => s + v, 0), rise = (D0 - YEND) / total, run = (XE - 3.95) / groups.length; let x = 3.95, y = D0; groups.forEach((n) => { const w = (run * n) / 4.5, land = w - (n - 1) * 0.31; o.push([x, x + land, y]); x += land; for (let k = 1; k < n; k++) { y -= rise; o.push([x, x + 0.31, y]); x += 0.31; } y -= rise; }); o[o.length - 1][1] = XE; return o; }

function decks(g, lod) {
  const n0 = g.vertexCount, z1 = ZW - 0.08;
  g.mat(MAT.ashlar, SLAB, { a: 0.5 }).quad([-3.95, D0, z1], [3.95, D0, z1], [3.95, D0, -z1], [-3.95, D0, -z1], [[z1, -3.95], [z1, 3.95], [-z1, 3.95], [-z1, -3.95]]);
  const w = new Geo(), wt = walkTreads(lod ? 14 : 42), ct = centralTreads();
  steps(w, wt, 8.0, z1, { yEnd: YEND, lod }); steps(w, lod ? ct.filter((t) => t[1] - t[0] > 0.5) : ct, -3.35, 3.35, { yEnd: YEND, lod });
  put(g, w); put(g, w, { sx: -1, sz: -1 });
  const v = new Geo(); steps(v, wt, 8.0, z1, { yEnd: YEND, lod }); put(g, v, { sz: -1 }); put(g, v, { sx: -1 });
  paint(g, n0, (x, y, z) => 0.86 + 0.24 * vnoise(x * 0.6, z * 0.6));
}

/** Landings behind the shops and the flights that come down to the campi and the two rive (local plan from OSM). */
function banks(g, lod, bal) {
  const Y = YEND, n0 = g.vertexCount, W = 11.45, dn = (Y - GROUND), box = (x0, x1, y0, y1, z0, z1, skip = '') => g.box(x1 - x0, y1 - y0, z1 - z0, { x: (x0 + x1) / 2, y: y0, z: (z0 + z1) / 2, skip });
  for (const s of [1, -1]) {
    const x0 = s > 0 ? XE - 0.02 : -XL, x1 = s > 0 ? XL : -XE + 0.02;
    g.mat(MAT.ashlar, SLAB, { a: 0.5 }).quad([x0, Y, W], [x1, Y, W], [x1, Y, -W], [x0, Y, -W], [[W, x0], [W, x1], [-W, x1], [-W, x0]]);
    g.mat(MAT.ashlar, STONE, { a: 1 }); box(x0, x1, -0.9, Y - 0.01, -W + 0.02, W - 0.02, 'tu');
  }
  // straight flights to the campi
  const straight = (s, x0, x1, z0, z1, n) => { const t = []; for (let k = 0; k < n; k++) t.push([s * mix(x0, x1, k / n), s * mix(x0, x1, (k + 1) / n), Y - (dn * (k + 1)) / (n + 1)]); g.mat(MAT.stone, PALE, { a: 0.6 }); const a = s > 0 ? [[s * x0, Y - dn / (n + 1), z1], [s * x0, Y, z1], [s * x0, Y, z0], [s * x0, Y - dn / (n + 1), z0]] : [[s * x0, Y - dn / (n + 1), z0], [s * x0, Y, z0], [s * x0, Y, z1], [s * x0, Y - dn / (n + 1), z1]]; g.quad(a[3], a[0], a[1], a[2]); steps(g, t, z0, z1, { yEnd: GROUND - 0.15, lod }); };
  const cn = lod ? 6 : 16; straight(1, XL, 33, -3.1, 3.2, cn); straight(-1, XL, 36.3, -4.3, 2.0, cn); straight(-1, XL, 32.4, -7.5, -4.3, cn);
  g.mat(MAT.ashlar, STONE, { a: 1 }); // cheeks of the San Polo flights
  g.quad([-36.3, 0.9, 2.0], [-XL, 0.9, 2.0], [-XL, Y, 2.0], [-36.3, GROUND, 2.0]); g.quad([-XL, 0.9, -7.5], [-32.4, 0.9, -7.5], [-32.4, GROUND, -7.5], [-XL, Y, -7.5]);
  // side flights down to the rive, built for the (+x,+z) corner and mirrored
  const c = new Geo(), n = lod ? 6 : 16, z0 = W, z1 = 16.2, xa = 23.35, xb = 26.85, zt = (k) => mix(z0, z1, k / n);
  { const h = new Geo(), t = []; for (let k = 0; k < n; k++) t.push([zt(k), zt(k + 1), Y - (dn * (k + 1)) / (n + 1)]); steps(h, [[z0 - 0.4, z0, Y], ...t], -xb, -xa, { yEnd: GROUND - 0.15, lod }); // steps run along x; turn them to run along +z
    c.push().rotateY(-Math.PI / 2).add(h).pop(); }
  const cheek = (x, t) => { // stringer wall with sloping top, both faces
    const yA = Y + 0.02, yB = GROUND + 0.1, P = [[z0 - 0.5, -0.9], [z1 + 0.12, -0.9], [z1 + 0.12, yB], [z0, yA], [z0 - 0.5, yA]]; c.push().translate(x, 0, 0).rotateY(-Math.PI / 2); c.mat(MAT.ashlar, STONE, { a: 1 }).extrude(P, t, { z0: -t / 2, bevel: 0 }); c.pop(); };
  cheek(xa, 0.42); cheek(xb, 0.3);
  const bp = [[xa, Y + 0.02, z0 - 0.2], [xa, GROUND + 0.12, z1 - 0.08]];
  c.mat(MAT.stone, PALE, { a: 0.8 }).sweep([[0.25, -0.16], [0.27, -0.02], [0.24, 0.02], [-0.24, 0.02], [-0.27, -0.02], [-0.25, -0.16]], bp, { caps: true });
  balustrade(c, bp, { lod, baluster: bal, every: 2.4, newel: true, col: PALE });
  c.push().translate(xb - 0.4, GROUND, z1 + 0.35); lampPost(c, { lod, h: 3.4 }); c.pop();
  put(g, c); put(g, c, { sx: -1 }); put(g, c, { sz: -1 });
  // the Camerlenghi corner has no flight: the parapet simply returns along the landing
  balustrade(g, [[-XE + 0.2, Y + 0.05, -11.22], [-XL + 0.1, Y + 0.05, -11.22]], { lod, baluster: bal, every: 2.6, col: PALE });
  paint(g, n0, (x, y, z, nx, ny) => (ny > 0.7 ? 1 : mix(0.75, 1, smooth(0.9, 3, y))) * (0.86 + 0.26 * vnoise(x * 0.7 + z * 0.3, y * 0.3 + z * 0.5)));
}

export const RIALTO_LAMPS = (() => {
  const o = []; for (const s of [1, -1]) { o.push([s * 2.15, D0 + PS - 0.3, s * (PZ1 + 1.5)], [0, D0 + PS + PO - 1.4, s * 5.7]); }
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1]]) o.push([sx * 26.45, GROUND + 3.0, sz * 16.55]); return o;
})();

export function buildRialto(lod = 0) {
  const g = new Geo(), bal = makeBaluster(lod, 0.67, 0.118, PALE);
  soffit(g, lod);
  { const s = new Geo(); spandrel(s, lod); // parapets sit on the cornice; dies aligned with the portico piers
    const path = []; for (let x = -XE; x < XE + 0.01; x += XE / 17) path.push([x, L(x) + 0.02, ZW + 0.21]);
    const piers = []; for (let k = -9; k < 9; k++) piers.push(XE + (k + 0.5) * 2.766);
    balustrade(s, path, { lod, baluster: bal, piers, col: PALE }); put(g, s); put(g, s, { sz: -1 }); }
  sculpture(g, lod); decks(g, lod); banks(g, lod, bal);
  const front = arcadeFront(lod), inner = arcadeFront(lod, true), shell = rowShell(lod); let seed = 100;
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    put(g, front, { sx, sz, dz: sz * 8.15 }); put(g, inner, { sx, sz: -sz, dz: sz * 3.2 }); put(g, shell, { sx, sz });
    put(g, shutters(lod, (seed += 7)).g, { sx, sz, dz: sz * 8.15 }); put(g, shopfronts(lod, (seed += 7)), { sx, sz: -sz, dz: sz * 3.2 });
  }
  const p = portico(lod); put(g, p); put(g, p, { sx: -1, sz: -1 });
  return clean(g);
}

/** Walkable height at local (x,z), or null off the bridge. */
export function rialtoDeck(x, z) {
  const ax = Math.abs(x), az = Math.abs(z);
  if (ax <= XE) {
    if (az > ZW - 0.2) return null; if (ax < 3.95) return (az > PZ0 && az < PZ1 && ax > PO) ? null : D0;
    if (az > 3.2 && az < 8.2) return null; if (az >= 8.2) return L(ax) - 0.06; const t = centralTreads().find((q) => ax <= q[1]); return t ? t[2] : YEND;
  }
  if (ax <= XL && az <= 11.45) return YEND;
  if (x > XL && x < 33 && z > -3.1 && z < 3.2) return mix(YEND, GROUND, (x - XL) / (33 - XL));
  if (x < -XL && x > -36.3 && z > -4.3 && z < 2) return mix(YEND, GROUND, (-x - XL) / (36.3 - XL));
  if (x < -XL && x > -32.4 && z > -7.5 && z <= -4.3) return mix(YEND, GROUND, (-x - XL) / (32.4 - XL));
  if (ax > 23.6 && ax < 26.7 && az > 11.45 && az < 16.2 && !(x < 0 && z < 0)) return mix(YEND, GROUND, (az - 11.45) / 4.75);
  return null;
}
