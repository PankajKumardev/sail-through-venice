// Shared sculpting helpers for the Grand Canal bridges. DOM-free.
import { Geo, MAT, lin } from '../../core/kit.js';

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
/** smooth value noise 0..1 */
export function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return mix(mix(hash(ix, iy), hash(ix + 1, iy), u), mix(hash(ix, iy + 1), hash(ix + 1, iy + 1), u), v);
}
/** colour scaled in linear light, optionally warmed */
export const shade = (hex, k, warm = 0) => { const c = lin(hex); return [c[0] * k * (1 + warm), c[1] * k, c[2] * k * (1 - warm)]; };

/**
 * Mirrored / offset copy of src into dst (dst transform is ignored).
 * Used instead of Geo.scale(-1,..): kit.js inverts normals when the basis determinant is negative.
 */
export function put(dst, src, { sx = 1, sz = 1, dx = 0, dy = 0, dz = 0 } = {}) {
  const b = dst.vertexCount, P = src.p, N = src.n, I = src.i;
  for (let k = 0; k < P.length; k += 3) {
    dst.p.push(P[k] * sx + dx, P[k + 1] + dy, P[k + 2] * sz + dz);
    dst.n.push(N[k] * sx, N[k + 1], N[k + 2] * sz);
  }
  for (const v of src.t) dst.t.push(v);
  for (const v of src.c) dst.c.push(v);
  for (const v of src.a) dst.a.push(v);
  const fl = sx * sz < 0;
  for (let k = 0; k < I.length; k += 3) fl ? dst.i.push(b + I[k], b + I[k + 2], b + I[k + 1]) : dst.i.push(b + I[k], b + I[k + 1], b + I[k + 2]);
  return dst;
}

/** Multiply vertex colours from vertex `from` on by fn(x,y,z,nx,ny,nz) (linear light): weathering without extra draw calls. */
export function paint(g, from, fn) {
  for (let k = from; k < g.vertexCount; k++) {
    const f = Math.sqrt(clamp(fn(g.p[k * 3], g.p[k * 3 + 1], g.p[k * 3 + 2], g.n[k * 3], g.n[k * 3 + 1], g.n[k * 3 + 2]), 0, 1.6));
    for (let j = 0; j < 3; j++) g.c[k * 4 + j] = Math.min(255, Math.round(g.c[k * 4 + j] * f));
  }
  return g;
}

/** A dressed block standing proud of a wall that faces +z: chamfered on its four edges, no hidden back. */
export function pillow(g, x0, x1, y0, y1, z, d = 0.04, b = 0.025) {
  const a = [x0, y0, z], c = [x1, y0, z], e = [x1, y1, z], f = [x0, y1, z], Z = z + d;
  const A = [x0 + b, y0 + b, Z], C = [x1 - b, y0 + b, Z], E = [x1 - b, y1 - b, Z], F = [x0 + b, y1 - b, Z];
  return g.quad(A, C, E, F).quad(a, c, C, A).quad(c, e, E, C).quad(e, f, F, E).quad(f, a, A, F);
}

/**
 * Ring of voussoirs in the XY plane facing +z. Angles run from the +y axis toward +x.
 * profile = [[dr, z], ...] from the intrados outwards. joint = depth of the V-joint between stones (0 = plain moulding).
 */
export function archBand(g, cx, cy, R, a0, a1, n, profile, { joint = 0, gap = 0.012, tone = null, u0 = 0, jointMax = 9 } = {}) {
  const P = (a, q, dz = 0) => [cx + Math.sin(a) * (R + q[0]), cy + Math.cos(a) * (R + q[0]), q[1] - dz];
  const ga = joint ? gap / R : 0;
  for (let k = 0; k < n; k++) {
    const s = mix(a0, a1, k / n) + (k ? ga : 0), e = mix(a0, a1, (k + 1) / n) - (k < n - 1 ? ga : 0);
    if (tone) tone(k);
    let v = 0; const o = joint ? (k * 1.37) % 3 : 0;
    for (let j = 0; j < profile.length - 1; j++) {
      const p = profile[j], q = profile[j + 1], w = Math.hypot(q[0] - p[0], q[1] - p[1]), us = s * R + u0 + o, ue = e * R + u0 + o;
      g.quad(P(s, p), P(e, p), P(e, q), P(s, q), [[us, v], [ue, v], [ue, v + w], [us, v + w]]);
      if (joint && k < n - 1) {
        const c = mix(a0, a1, (k + 1) / n), f = c + ga, out = q[0] > jointMax || Math.abs(q[1] - p[1]) > Math.abs(q[0] - p[0]) * 3;
        if (!out) { const keep = g.cc; g.cc = keep.map((w, i) => (i < 3 ? Math.round(w * 0.62) : w)); g.quad(P(e, p), P(c, p, joint), P(c, q, joint), P(e, q)); g.quad(P(c, p, joint), P(f, p), P(f, q), P(c, q, joint)); g.cc = keep; }
        else g.quad(P(e, p), P(f, p), P(f, q), P(e, q));
      }
      v += w;
    }
  }
  return g;
}

/** Wall outline (CCW) for one bay with a round-headed opening cut from the base. top(x) gives the upper edge. */
export function bayOutline(x0, x1, base, xc, r, spring, top, seg = 18) {
  const o = [[x0, base], [xc - r, base], [xc - r, spring]];
  for (let k = 1; k < seg; k++) { const t = Math.PI * (1 - k / seg); o.push([xc + Math.cos(t) * r, spring + Math.sin(t) * r]); }
  o.push([xc + r, spring], [xc + r, base], [x1, base], [x1, top(x1)], [x0, top(x0)]);
  return o;
}

/** Relief carved from a height function h(x,y) over w x h metres, facing +z; flat cells are dropped. */
export function heightfield(g, nx, ny, w, h, fn, { eps = 0.0015, floor = 0, snap = false } = {}) {
  const H = new Float32Array((nx + 1) * (ny + 1)), at = (i, j) => H[clamp(j, 0, ny) * (nx + 1) + clamp(i, 0, nx)], dx = w / nx, dy = h / ny;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) H[j * (nx + 1) + i] = fn(i * dx, j * dy);
  const id = new Int32Array(H.length).fill(-1);
  const vert = (i, j) => {
    const k = j * (nx + 1) + i; if (id[k] >= 0) return id[k];
    if (snap && H[k] < eps) { // rim vertex: slide it onto the true outline so silhouettes are not stair-stepped
      let sx = 0, sy = 0, m = 0;
      for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
        if ((!p && !q) || i + p < 0 || i + p > nx || j + q < 0 || j + q > ny || at(i + p, j + q) < eps) continue;
        let lo = 0, hi = 1; for (let t = 0; t < 7; t++) { const c = (lo + hi) / 2; if (fn((i + p * c) * dx, (j + q * c) * dy) < eps) lo = c; else hi = c; }
        const w = p && q ? 0.5 : 1; sx += (i + p * lo) * dx * w; sy += (j + q * lo) * dy * w; m += w;
      }
      if (m) { const X = sx / m, Y = sy / m, ox = X - i * dx, oy = Y - j * dy, l = Math.hypot(ox, oy, 0.006); return (id[k] = g.v(X, Y, floor, -ox / l, -oy / l, 0.006 / l, X, Y)); }
    }
    const gx = (at(i + 1, j) - at(i - 1, j)) / (2 * dx), gy = (at(i, j + 1) - at(i, j - 1)) / (2 * dy), l = Math.hypot(gx, gy, 1);
    return (id[k] = g.v(i * dx, j * dy, floor + H[k], -gx / l, -gy / l, 1 / l, i * dx, j * dy));
  };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (Math.max(at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)) < eps) continue;
    const a = vert(i, j), b = vert(i + 1, j), c = vert(i + 1, j + 1), d = vert(i, j + 1);
    if (Math.abs(at(i, j) - at(i + 1, j + 1)) < Math.abs(at(i + 1, j) - at(i, j + 1))) { g.f(a, b, c); g.f(a, c, d); } else { g.f(a, b, d); g.f(b, c, d); }
  }
  return g;
}

/** Venetian turned baluster: square foot and abacus, low pear-shaped belly, long neck. */
export function makeBaluster(lod, h = 0.67, r = 0.118, col = 0xe9e1cf) {
  const g = new Geo(); g.mat(MAT.stone, col, { a: 0.55 });
  if (lod) {
    const q = [[r * 0.8, -0.03], [r * 1.02, h * 0.42], [r * 0.5, h * 0.8], [r * 0.8, h + 0.02]];
    for (let j = 0; j < 3; j++) for (let k = 0; k < 4; k++) {
      const c = (i, p) => { const t = (i + 0.5) * Math.PI / 2; return [Math.sin(t) * p[0] * 1.2, p[1], Math.cos(t) * p[0] * 1.2]; };
      g.quad(c(k, q[j]), c(k + 1, q[j]), c(k + 1, q[j + 1]), c(k, q[j + 1]));
    }
    return g;
  }
  const f = r * 0.92, t = 0.055;
  g.box(f * 2, t + 0.05, f * 2, { y: -0.05, skip: 'u' });
  g.lathe([[r * 0.86, t], [r * 0.86, t + 0.026], [r * 0.52, t + 0.052], [r * 0.88, h * 0.29], [r, h * 0.40], [r * 0.86, h * 0.54], [r * 0.45, h * 0.80], [r * 0.72, h * 0.855], [r * 0.72, h - 0.045]], 9, { crease: 1.0 });
  g.box(f * 1.8, 0.1, f * 1.8, { y: h - 0.045, skip: 't' });
  return g;
}

/** polyline sampler: at(s) -> {p, d} with s = horizontal distance */
export function sampler(path) {
  const S = [0]; for (let k = 1; k < path.length; k++) S.push(S[k - 1] + Math.hypot(path[k][0] - path[k - 1][0], path[k][2] - path[k - 1][2]));
  const at = (s) => {
    let k = 1; while (k < path.length - 1 && S[k] < s) k++;
    const a = path[k - 1], b = path[k], t = (s - S[k - 1]) / (S[k] - S[k - 1] || 1);
    return { p: [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], ry: Math.atan2(-(b[2] - a[2]), b[0] - a[0]) };
  };
  return { length: S[S.length - 1], at };
}

/**
 * Stone balustrade along a path (centre line, y = top of the kerb it stands on).
 * piers: distances of the dies along the path. Everything is modelled on both faces.
 */
export function balustrade(g, path, { lod = 0, piers = null, pitch = 0.29, every = 2.75, col = 0xe9e1cf, h = 1.04, baluster = null, pier = 0.34, newel = false } = {}) {
  const S = sampler(path), n = Math.max(1, Math.round(S.length / every)), top = h, lo = 0.17, hi = h - 0.2;
  const D = piers || Array.from({ length: n + 1 }, (_, k) => (k / n) * (S.length - pier) + pier / 2);
  const b = baluster || makeBaluster(lod, hi - lo, 0.108, col);
  g.push().mat(MAT.stone, col, { a: 0.6 });
  if (lod) {
    g.sweep([[0.19, -0.02], [0.17, lo], [-0.17, lo], [-0.19, -0.02]], path, { caps: false });
    g.sweep([[-0.18, hi], [0.18, hi], [0.19, top - 0.02], [-0.19, top - 0.02], [-0.18, hi]], path, { caps: false });
  } else {
    g.sweep([[0.19, -0.02], [0.19, 0.11], [0.155, lo], [-0.155, lo], [-0.19, 0.11], [-0.19, -0.02]], path, { caps: true });
    g.sweep([[-0.13, hi], [0.13, hi], [0.16, hi + 0.035], [0.205, hi + 0.075], [0.205, top - 0.05], [0.16, top - 0.008], [0, top + 0.004], [-0.16, top - 0.008], [-0.205, top - 0.05], [-0.205, hi + 0.075], [-0.16, hi + 0.035], [-0.13, hi]], path, { caps: true, crease: 0.75 });
  }
  D.forEach((s, k) => {
    const q = S.at(s), end = newel && (k === 0 || k === D.length - 1);
    g.push().translate(...q.p).rotateY(q.ry);
    if (end) { g.box(pier + 0.08, top + 0.03, 0.44, { y: -0.04, bevel: lod ? 0 : 0.02, skip: 'u' }); g.box(pier + 0.16, 0.13, 0.52, { y: top - 0.02, bevel: lod ? 0 : 0.045 }); }
    else g.box(pier, hi - lo + 0.12, 0.33, { y: lo - 0.06, bevel: lod ? 0 : 0.014, skip: 'tu' });
    g.pop();
    if (k === D.length - 1) return;
    const a = s + pier / 2, w = D[k + 1] - pier / 2 - a, m = Math.max(1, Math.round(w / pitch));
    for (let i = 0; i < m; i++) { const e = S.at(a + ((i + 0.5) * w) / m); g.push().translate(e.p[0], e.p[1] + lo, e.p[2]).rotateY(e.ry); g.add(b); g.pop(); }
  });
  return g.pop();
}

/**
 * Flight of stone steps running along x. treads = [[xa, xb, y], ...] listed downhill (xa = uphill edge).
 * Trachyte treads with a pale, slightly projecting Istrian nosing on the downhill edge.
 */
export function steps(g, treads, z0, z1, { yEnd, nose = 0.13, dark = 0x77746f, pale = 0xe4dccb, lod = 0, nz = 1 } = {}) {
  const Q = (dir, a, b, c, d, uv) => (dir > 0 ? g.quad(a, b, c, d, uv) : g.quad(b, a, d, c, uv));
  treads.forEach(([xa, xb, y], k) => {
    const dir = Math.sign(xb - xa) || 1, yn = k < treads.length - 1 ? treads[k + 1][2] : yEnd, xi = xb - dir * Math.min(nose, Math.abs(xb - xa) * 0.45);
    g.mat(MAT.ashlar, dark, { a: 0.5 }); // u runs along the step so the slab joints break across the walk
    Q(dir, [xa, y, z1], [xi, y, z1], [xi, y, z0], [xa, y, z0], [[z1, xa], [z1, xi], [z0, xi], [z0, xa]]);
    g.mat(MAT.stone, pale, { a: 0.5 });
    if (lod) { Q(dir, [xi, y, z1], [xb, y, z1], [xb, y, z0], [xi, y, z0]); if (yn < y) Q(dir, [xb, y, z1], [xb, yn, z1], [xb, yn, z0], [xb, y, z0]); return; }
    const e = 0.022 * dir, t = 0.012;
    Q(dir, [xi, y, z1], [xb + e - t * dir, y, z1], [xb + e - t * dir, y, z0], [xi, y, z0]);
    if (yn < y) {
      const u = Math.min(0.05, (y - yn) * 0.5);
      Q(dir, [xb + e - t * dir, y, z1], [xb + e, y - t, z1], [xb + e, y - t, z0], [xb + e - t * dir, y, z0]);
      Q(dir, [xb + e, y - t, z1], [xb + e, y - u, z1], [xb + e, y - u, z0], [xb + e, y - t, z0]);
      Q(dir, [xb + e, y - u, z1], [xb, y - u, z1], [xb, y - u, z0], [xb + e, y - u, z0]);
      Q(dir, [xb, y - u, z1], [xb, yn, z1], [xb, yn, z0], [xb, y - u, z0]);
    }
  });
  return g;
}

/** Wrought-iron and glass Venetian lantern hanging from (0,0,0) downwards; glass centre returned by the caller at y=-0.42 */
export function lantern(g, { lod = 0, s = 1 } = {}) {
  g.push().scale(s);
  const iron = () => g.mat(MAT.metal, 0x1d211f, { a: 0.3 }), seg = 6;
  iron(); g.lathe(lod ? [[0, -0.1], [0.24, -0.2]].reverse() : [[0.19, -0.225], [0.25, -0.225], [0.25, -0.2], [0.17, -0.14], [0.07, -0.09], [0.045, -0.05], [0.06, -0.02], [0, 0.02]], seg);
  g.mat(MAT.lamp, 0xffd9a0); g.lathe([[0, -0.64], [0.1, -0.64], [0.205, -0.225]], seg, { crease: 0.3 });
  if (!lod) {
    iron();
    for (let k = 0; k < seg; k++) { const t = (k / seg) * Math.PI * 2; g.tube([[Math.sin(t) * 0.103, -0.64, Math.cos(t) * 0.103], [Math.sin(t) * 0.21, -0.22, Math.cos(t) * 0.21]], 0.009, 4, { caps: false }); }
    g.lathe([[0, -0.74], [0.025, -0.72], [0.035, -0.69], [0.11, -0.66], [0.115, -0.635], [0, -0.635]], seg);
  }
  return g.pop();
}

/** Cast-iron Venetian lamp post standing at the origin, lantern centre at y ~ h - 0.3 */
export function lampPost(g, { lod = 0, h = 3.3 } = {}) {
  g.push().mat(MAT.metal, 0x22302b, { a: 0.25 });
  if (lod) g.lathe([[0.12, 0], [0.05, 0.5], [0.035, h - 0.62]], 5);
  else g.lathe([[0, 0], [0.17, 0], [0.17, 0.1], [0.13, 0.14], [0.13, 0.42], [0.15, 0.45], [0.1, 0.5], [0.075, 0.62], [0.09, 0.68], [0.06, 0.74], [0.05, h * 0.55], [0.07, h * 0.56], [0.045, h * 0.58], [0.036, h - 0.75], [0.07, h - 0.7], [0.05, h - 0.66], [0.11, h - 0.62], [0, h - 0.62]], 12);
  g.translate(0, h, 0); lantern(g, { lod, s: 0.95 });
  return g.pop();
}

/** Drop zero-area triangles and slivers folded against their normals (they would be culled anyway). */
export function clean(g) {
  const o = [], P = g.p, N = g.n, I = g.i;
  for (let k = 0; k < I.length; k += 3) {
    const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz); if (l < 1e-8) continue;
    if ((nx * (N[a] + N[b] + N[c]) + ny * (N[a + 1] + N[b + 1] + N[c + 1]) + nz * (N[a + 2] + N[b + 2] + N[c + 2])) / l < -0.05) continue;
    o.push(I[k], I[k + 1], I[k + 2]);
  }
  g.i = o; return g;
}

/** QA: counts triangles whose winding disagrees with their vertex normals, NaNs and degenerate faces. */
export function audit(g) {
  let flip = 0, bad = 0, deg = 0;
  for (const v of g.p) if (!Number.isFinite(v)) bad++;
  for (const v of g.n) if (!Number.isFinite(v)) bad++;
  const at = [];
  for (let k = 0; k < g.i.length; k += 3) {
    const [a, b, c] = [g.i[k] * 3, g.i[k + 1] * 3, g.i[k + 2] * 3], P = g.p, N = g.n;
    const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n);
    if (l < 1e-9) { deg++; continue; }
    const d = (n[0] * (N[a] + N[b] + N[c]) + n[1] * (N[a + 1] + N[b + 1] + N[c + 1]) + n[2] * (N[a + 2] + N[b + 2] + N[c + 2])) / l;
    if (d < -0.05) { flip++; if (at.length < 6) at.push([P[a], P[a + 1], P[a + 2]].map((q) => +q.toFixed(2)).join(',')); }
  }
  return { tris: g.triangleCount, verts: g.vertexCount, flip, bad, deg, at };
}
