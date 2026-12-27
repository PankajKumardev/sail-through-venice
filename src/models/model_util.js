// Shared sculpting helpers for boats and people. DOM-free: everything here only pushes vertices into a kit Geo.
import { Geo, lin, TAU } from '../core/kit.js';

// ---- small vector maths ----------------------------------------------------------------------
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const mad = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a, b, t) => a + (b - a) * t;
export const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---- curves ----------------------------------------------------------------------------------
/** C2 natural cubic spline through (xs, ys). */
export function spline(xs, ys) {
  const n = xs.length, m = new Float64Array(n), u = new Float64Array(n);
  for (let i = 1; i < n - 1; i++) {
    const s = (xs[i] - xs[i - 1]) / (xs[i + 1] - xs[i - 1]), p = s * m[i - 1] + 2; m[i] = (s - 1) / p;
    u[i] = (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]) - (ys[i] - ys[i - 1]) / (xs[i] - xs[i - 1]);
    u[i] = (6 * u[i] / (xs[i + 1] - xs[i - 1]) - s * u[i - 1]) / p;
  }
  for (let k = n - 2; k >= 0; k--) m[k] = m[k] * m[k + 1] + u[k];
  return (x) => {
    let lo = 0, hi = n - 1; while (hi - lo > 1) { const k = (hi + lo) >> 1; if (xs[k] > x) hi = k; else lo = k; }
    const h = xs[hi] - xs[lo], a = (xs[hi] - x) / h, b = (x - xs[lo]) / h;
    return a * ys[lo] + b * ys[hi] + ((a * a * a - a) * m[lo] + (b * b * b - b) * m[hi]) * h * h / 6;
  };
}
/** Smooth curve through n-dimensional points, parameter 0..1 by chord length. */
export function curve(points) {
  const t = [0]; for (let i = 1; i < points.length; i++) t.push(t[i - 1] + Math.hypot(...points[i].map((v, k) => v - points[i - 1][k])));
  const L = t[t.length - 1], ts = t.map((v) => v / L), f = points[0].map((_, k) => spline(ts, points.map((p) => p[k])));
  const g = (u) => f.map((q) => q(u)); g.length3 = L; return g;
}
export const sample = (fn, n, a = 0, b = 1) => Array.from({ length: n + 1 }, (_, i) => fn(a + (b - a) * i / n));

// ---- colour ----------------------------------------------------------------------------------
const enc = (v) => Math.round(255 * Math.sqrt(Math.min(1, Math.max(0, v))));
/** override only the colour of the current surface (keeps id, gloss, flex, tint) */
export function hue(g, c) { const [r, gg, b] = lin(c); g.cc = [enc(r), enc(gg), enc(b), g.cc[3]]; return g; }

// ---- sweeps ----------------------------------------------------------------------------------
/**
 * Sweep a 2D profile along any 3D path. `out` and `up` give the frame per path point; profile points are [out, up]
 * listed counter-clockwise (solid on the left of travel). Runs split at creases so mouldings keep crisp arrises.
 */
export function sweep3(g, path, out, up, profile, { closedProfile = true, closed = false, crease = 0.7, caps = true, scale = null } = {}) {
  const n = path.length, T0 = norm(sub(path[1], path[0])), flip = dot(cross(out[0], up[0]), T0) < 0;
  const P = closedProfile ? [...profile, profile[0]] : profile, runs = []; let run = [P[0]];
  const ang = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  for (let k = 1; k < P.length; k++) {
    run.push(P[k]);
    if (k < P.length - 1) { let d = Math.abs(ang(P[k - 1], P[k]) - ang(P[k], P[k + 1])); if (d > Math.PI) d = TAU - d; if (d > crease) { runs.push(run); run = [P[k]]; } }
  }
  runs.push(run);
  const at = (k, q) => { const s = scale ? scale(k / (n - 1)) : 1; return mad(mad(path[k], out[k], q[0] * s), up[k], q[1] * s); };
  const loop = runs.length === 1 && closedProfile;
  for (const r of runs) g.grid(r.length - 1, closed ? n : n - 1, (u, v) => at(Math.round(v * (closed ? n : n - 1)) % n, r[Math.round(u * (r.length - 1))]), { wrapU: loop, wrapV: closed, flip });
  if (caps && !closed && closedProfile) for (const e of [0, n - 1]) {
    const c = profile.reduce((s, q) => [s[0] + q[0] / profile.length, s[1] + q[1] / profile.length], [0, 0]), C = at(e, c), d = norm(e ? sub(path[n - 1], path[n - 2]) : sub(path[0], path[1]));
    const b = g.v(...C, ...d), ids = P.map((q) => g.v(...at(e, q), ...d));
    for (let k = 0; k < P.length - 1; k++) (!!e !== flip) ? g.f(b, ids[k], ids[k + 1]) : g.f(b, ids[k + 1], ids[k]);
  }
  return g;
}
/** half-round / full-round moulding profile */
export function roundProfile(w, h, seg = 8, full = false) {
  const o = []; const m = full ? seg : seg - 1; for (let k = 0; k < seg; k++) { const t = full ? (k / m) * TAU : -Math.PI / 2 + (k / m) * Math.PI; o.push([Math.cos(t) * w, Math.sin(t) * h]); } return o;
}
/** thin raised leaf / ribbon lying on a surface. spine: [[a,b],...] in panel space, width(t), height(t); map(a,b)->{p,n}. */
export function relief(g, map, spine, width, height, { seg = 4, groove = 0 } = {}) {
  const n = spine.length, L = [];
  for (let k = 0; k < n; k++) {
    const a = spine[Math.max(0, k - 1)], b = spine[Math.min(n - 1, k + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, s = [-(b[1] - a[1]) / d, (b[0] - a[0]) / d], t = k / (n - 1), w = width(t), h = height(t), row = [];
    for (let j = 0; j <= seg; j++) { const q = (j / seg) * 2 - 1, z = Math.sqrt(Math.max(0, 1 - q * q)) * h * (1 - groove * Math.exp(-q * q * 9)) - .0015, m = map(spine[k][0] + s[0] * q * w, spine[k][1] + s[1] * q * w); row.push(mad(m.p, m.n, z)); }
    L.push(row);
  }
  // orientation: compare with the panel normal in the middle
  const k = n >> 1, j = seg >> 1, o = map(...spine[k]).n, e = cross(sub(L[k][Math.min(seg, j + 1)], L[k][Math.max(0, j - 1)]), sub(L[Math.min(n - 1, k + 1)][j], L[Math.max(0, k - 1)][j]));
  return g.grid(seg, n - 1, (u, v) => L[Math.round(v * (n - 1))][Math.round(u * seg)], { flip: dot(e, o) < 0 });
}

// ---- implicit sculpting ----------------------------------------------------------------------
const CAP = 0, ELL = 1, FN = 2;
const smin = (a, b, k) => { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
/** Smooth-blended body of round cones, ellipsoids and custom fields. Every primitive may belong to a bone for skinning. */
export class Sculpt {
  constructor(k = .03) { this.k = k; this.s = []; this.lo = [1e9, 1e9, 1e9]; this.hi = [-1e9, -1e9, -1e9]; }
  _b(p, r) { for (let i = 0; i < 3; i++) { this.lo[i] = Math.min(this.lo[i], p[i] - r); this.hi[i] = Math.max(this.hi[i], p[i] + r); } }
  /** round cone a->b */
  cap(a, b, ra, rb = ra, { k = this.k, bone = -1, cut = false } = {}) {
    const d = sub(b, a); this.s.push({ y: CAP, a, d, i: 1 / Math.max(1e-9, dot(d, d)), ra, dr: rb - ra, k, bone, cut }); if (!cut) { this._b(a, ra + k * .3); this._b(b, rb + k * .3); } return this;
  }
  /** ellipsoid; axes = [x,y,z] unit vectors (optional) */
  ell(c, r, { axes = null, k = this.k, bone = -1, cut = false } = {}) { this.s.push({ y: ELL, c, r, x: axes, k, bone, cut }); if (!cut) this._b(c, Math.max(...r) + k * .3); return this; }
  fn(f, lo, hi, { k = this.k, bone = -1, cut = false } = {}) { this.s.push({ y: FN, f, k, bone, cut }); if (lo) { this._b(lo, 0); this._b(hi, 0); } return this; }
  _d(s, x, y, z) {
    if (s.y === CAP) { const px = x - s.a[0], py = y - s.a[1], pz = z - s.a[2]; let h = (px * s.d[0] + py * s.d[1] + pz * s.d[2]) * s.i; h = h < 0 ? 0 : h > 1 ? 1 : h; const a = px - h * s.d[0], b = py - h * s.d[1], c = pz - h * s.d[2]; return Math.sqrt(a * a + b * b + c * c) - s.ra - h * s.dr; }
    if (s.y === ELL) {
      let px = x - s.c[0], py = y - s.c[1], pz = z - s.c[2]; const q = s.x, r = s.r;
      if (q) { const a = px * q[0][0] + py * q[0][1] + pz * q[0][2], b = px * q[1][0] + py * q[1][1] + pz * q[1][2], c = px * q[2][0] + py * q[2][1] + pz * q[2][2]; px = a; py = b; pz = c; }
      const ax = px / r[0], ay = py / r[1], az = pz / r[2], k0 = Math.sqrt(ax * ax + ay * ay + az * az); if (k0 < 1e-6) return -Math.min(r[0], r[1], r[2]);
      const bx = ax / r[0], by = ay / r[1], bz = az / r[2]; return k0 * (k0 - 1) / Math.sqrt(bx * bx + by * by + bz * bz);
    }
    return s.f(x, y, z);
  }
  d(x, y, z) {
    let v = 1e9; const S = this.s;
    for (let i = 0; i < S.length; i++) { const s = S[i], q = this._d(s, x, y, z); if (s.cut) v = -smin(-v, q, s.k); else v = v > 1e8 ? q : (q > v + s.k ? v : smin(v, q, s.k)); }
    return this.post ? this.post(v, x, y, z) : v;
  }
  grad(x, y, z, e = .0015) { return norm([this.d(x + e, y, z) - this.d(x - e, y, z), this.d(x, y + e, z) - this.d(x, y - e, z), this.d(x, y, z + e) - this.d(x, y, z - e)]); }
  /** metaball-style bone influences at p: [[bone, weight], ...] (max 4, normalised) */
  weights(p, kw = .03) {
    const m = new Map(); let lo = 1e9; const D = [];
    for (const s of this.s) if (s.bone >= 0 && !s.cut) { const q = this._d(s, p[0], p[1], p[2]); D.push([s.bone, q]); lo = Math.min(lo, q); }
    for (const [b, q] of D) m.set(b, Math.max(m.get(b) || 0, Math.exp(-(q - lo) / kw)));
    const w = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4), t = w.reduce((s, q) => s + q[1], 0); return w.map(([b, q]) => [b, q / t]);
  }
  mesh(cell, o) { return surfaceNets((x, y, z) => this.d(x, y, z), this.lo, this.hi, cell, o); }
}

/** Naive surface nets with block skipping, Newton projection and gradient normals. -> {P:[[x,y,z]], N:[[..]], T:[[i,j,k]]} */
export function surfaceNets(f, lo, hi, cell, { project = 2, eps = null } = {}) {
  const o = lo.map((v) => v - cell * 1.6), n = [0, 1, 2].map((i) => Math.ceil((hi[i] + cell * 1.6 - o[i]) / cell) + 1), [nx, ny, nz] = n, D = new Float32Array(nx * ny * nz).fill(1e3), B = 4, R = cell * Math.sqrt(3) * (B / 2 + .5) * 1.25;
  const X = (i) => o[0] + i * cell, Y = (j) => o[1] + j * cell, Z = (k) => o[2] + k * cell;
  for (let bk = 0; bk < nz; bk += B) for (let bj = 0; bj < ny; bj += B) for (let bi = 0; bi < nx; bi += B) {
    const c = f(X(bi + (B - 1) / 2), Y(bj + (B - 1) / 2), Z(bk + (B - 1) / 2)), far = Math.abs(c) > R;
    for (let k = bk; k < Math.min(nz, bk + B); k++) for (let j = bj; j < Math.min(ny, bj + B); j++) for (let i = bi; i < Math.min(nx, bi + B); i++) D[(k * ny + j) * nx + i] = far ? c : f(X(i), Y(j), Z(k));
  }
  const id = new Int32Array(nx * ny * nz).fill(-1), P = [], N = [], T = [], E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]], e = eps || cell * .35;
  const gr = (x, y, z) => { const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l, l / (2 * e)]; };
  const cv = new Float64Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const b = (k * ny + j) * nx + i; let m = 0;
    for (let q = 0; q < 8; q++) { cv[q] = D[b + (q & 1) + (q & 2 ? nx : 0) + (q & 4 ? nx * ny : 0)]; if (cv[q] < 0) m |= 1 << q; }
    if (m === 0 || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, c = 0;
    for (const [a, d] of E) { if ((cv[a] < 0) === (cv[d] < 0)) continue; const t = cv[a] / (cv[a] - cv[d]); sx += (a & 1) + ((d & 1) - (a & 1)) * t; sy += (a >> 1 & 1) + ((d >> 1 & 1) - (a >> 1 & 1)) * t; sz += (a >> 2) + ((d >> 2) - (a >> 2)) * t; c++; }
    let p = [X(i) + sx / c * cell, Y(j) + sy / c * cell, Z(k) + sz / c * cell], g = null;
    for (let s = 0; s < project; s++) { g = gr(...p); const q = clamp(f(...p) / Math.max(.3, g[3]), -cell * .6, cell * .6); p = [p[0] - g[0] * q, p[1] - g[1] * q, p[2] - g[2] * q]; }
    g = gr(...p); id[b] = P.length; P.push(p); N.push([g[0], g[1], g[2]]);
  }
  const quad = (a, b, c, d, fl) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; const l = (u, v) => len(sub(P[u], P[v])); const t = l(a, c) < l(b, d) ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]; for (const q of t) T.push(fl ? [q[0], q[2], q[1]] : q); };
  const sy = nx, sz = nx * ny;
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const b = k * sz + j * sy + i, v = D[b] < 0;
    if (v !== D[b + 1] < 0) quad(id[b - sy - sz], id[b - sz], id[b], id[b - sy], !v);
    if (v !== D[b + sy] < 0) quad(id[b - 1 - sz], id[b - 1], id[b], id[b - sz], !v);
    if (v !== D[b + sz] < 0) quad(id[b - 1 - sy], id[b - sy], id[b], id[b - 1], !v);
  }
  return { P, N, T };
}
/** push a mesh into a Geo; color(p,n) may return a colour */
export function putMesh(g, m, color = null) {
  const b = g.vertexCount; m.P.forEach((p, i) => { if (color) hue(g, color(p, m.N[i], i)); g.v(...p, ...m.N[i]); });
  for (const t of m.T) g.f(b + t[0], b + t[1], b + t[2]); return g;
}
/** keep only triangles whose centroid passes test */
export function keep(m, test) { return { P: m.P, N: m.N, T: m.T.filter((t) => test(mul(add(add(m.P[t[0]], m.P[t[1]]), m.P[t[2]]), 1 / 3))) }; }
/** Cut a mesh along the iso-lines of field(p,n) at integer levels so painted bands have razor-sharp edges. band(level)->colour|null(skip) */
export function bandMesh(m, field) {
  const F = m.P.map((p, i) => field(p, m.N[i])), out = new Map(), cut = new Map();
  const get = (lv) => { if (!out.has(lv)) out.set(lv, { P: [], N: [], T: [], ids: new Map() }); return out.get(lv); };
  const vert = (o, key, p, n) => { let i = o.ids.get(key); if (i === undefined) { i = o.P.length; o.P.push(p); o.N.push(n); o.ids.set(key, i); } return i; };
  const edge = (a, b, L) => { if (a > b) [a, b] = [b, a]; const key = a + '_' + b + '_' + L; let q = cut.get(key); if (!q) { const t = clamp((L - F[a]) / (F[b] - F[a])); q = { key, p: mix3(m.P[a], m.P[b], t), n: norm(mix3(m.N[a], m.N[b], t)) }; cut.set(key, q); } return q; };
  for (const t of m.T) {
    const lo = Math.floor(Math.min(F[t[0]], F[t[1]], F[t[2]])), hi = Math.floor(Math.max(F[t[0]], F[t[1]], F[t[2]]));
    for (let L = lo; L <= hi; L++) {
      const o = get(L), poly = [];
      for (let k = 0; k < 3; k++) {
        const a = t[k], b = t[(k + 1) % 3], fa = F[a], fb = F[b], ins = fa >= L && fa < L + 1;
        if (ins) poly.push(vert(o, a, m.P[a], m.N[a]));
        const c = []; for (const q of [L, L + 1]) if ((fa < q) !== (fb < q)) c.push([Math.abs(q - fa), q]);
        c.sort((x, y) => x[0] - y[0]); for (const [, q] of c) { const e = edge(a, b, q); poly.push(vert(o, e.key, e.p, e.n)); }
      }
      for (let k = 2; k < poly.length; k++) if (poly[0] !== poly[k] && poly[k - 1] !== poly[k]) o.T.push([poly[0], poly[k - 1], poly[k]]);
    }
  }
  return out;
}
/** Spherical grid shrink-wrapped onto a field from outside; keeps topology regular so detail can be concentrated. dir(u,v)->unit vector */
export function wrapGrid(g, f, c, nu, nv, dir, rmax, { color = null, wrapU = true, uvOnly = null } = {}) {
  const P = [], N = [], e = .0012;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const d = dir(i / nu, j / nv); let t = rmax; for (let s = 0; s < 48; s++) { const q = f(c[0] + d[0] * t, c[1] + d[1] * t, c[2] + d[2] * t); t -= q * .8; if (Math.abs(q) < 1e-5 || t < 0) break; }
    const p = mad(c, d, Math.max(t, 1e-4)); P.push(p); N.push(norm([f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)]));
  }
  const b = g.vertexCount; P.forEach((p, i) => { if (color) hue(g, color(p, N[i])); g.v(...p, ...N[i]); });
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, q = [a, a + 1, a + nu + 2, a + nu + 1], n = cross(sub(P[q[2]], P[q[0]]), sub(P[q[3]], P[q[1]])), o = dot(n, N[a]) + dot(n, N[a + 1]) + dot(n, N[a + nu + 1]) < 0;
    const [x, y, z, w] = q.map((v) => v + b); if (o) { g.f(x, z, y); g.f(x, w, z); } else { g.f(x, y, z); g.f(x, z, w); }
  }
  return g;
}

/** signed distance to a closed 2D polygon (negative inside) */
export function polySDF(poly) {
  const n = poly.length;
  return (x, y) => {
    let d = 1e9, s = 1;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const vi = poly[i], vj = poly[j], ex = vj[0] - vi[0], ey = vj[1] - vi[1], wx = x - vi[0], wy = y - vi[1], t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey)), bx = wx - ex * t, by = wy - ey * t;
      d = Math.min(d, bx * bx + by * by); const a = y >= vi[1], b = y < vj[1], c = ex * wy > ey * wx; if ((a && b && c) || (!a && !b && !c)) s = -s;
    }
    return s * Math.sqrt(d);
  };
}
/** smooth closed outline through points (periodic Catmull-Rom); entries flagged with a third value 1 stay sharp */
export function smoothOutline(pts, sub = 5) {
  const n = pts.length, o = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n], m1 = p1[2] ? [0, 0] : [(p2[0] - p0[0]) / 2, (p2[1] - p0[1]) / 2], m2 = p2[2] ? [0, 0] : [(p3[0] - p1[0]) / 2, (p3[1] - p1[1]) / 2];
    const st = p1[2] && p2[2] ? 1 : sub; const L = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]); if (p1[2]) { m1[0] = (p2[0] - p1[0]) * .8; m1[1] = (p2[1] - p1[1]) * .8; } if (p2[2]) { m2[0] = (p2[0] - p1[0]) * .8; m2[1] = (p2[1] - p1[1]) * .8; }
    for (let k = 0; k < st; k++) { const t = k / st, a = 2 * t ** 3 - 3 * t * t + 1, b = t ** 3 - 2 * t * t + t, c = -2 * t ** 3 + 3 * t * t, d = t ** 3 - t * t; if (L > 1e-6) o.push([a * p1[0] + b * m1[0] + c * p2[0] + d * m2[0], a * p1[1] + b * m1[1] + c * p2[1] + d * m2[1]]); }
  }
  return o;
}
/** Pack with float normals: 8-bit normals visibly facet mirror-like lacquer. toGeometry() accepts this object unchanged. */
export function packFine(g) {
  const k = g.pack(), n = g.vertexCount, nr = new Float32Array(n * 4); for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) nr[i * 4 + j] = g.n[i * 3 + j]; return { ...k, normal: nr };
}
/** Pillow: superellipse-sided cushion w x h x d centred on x,z with base y=0. puff bulges the top; tuft(u,v) lowers it. */
export function cushion(g, w, h, d, { n = 16, puff = .03, r = .03, tuft = null, seam = true, pipe = null } = {}) {
  const N = n, ring = 6; // top: heightfield, sides: rounded roll
  const top = (u, v) => { const a = u * 2 - 1, b = v * 2 - 1, X = w / 2 - r, Z = d / 2 - r, e = (1 - a ** 4) * (1 - b ** 4); return [a * X, h + puff * Math.sqrt(Math.max(0, e)) - (tuft ? tuft(a, b) * e : 0), -b * Z]; };
  g.grid(N, N, top);
  const per = []; const S = 8, X = w / 2 - r, Z = d / 2 - r; // perimeter with outward directions
  for (let s = 0; s < 4; s++) for (let k = 0; k < S; k++) { const t = k / S * 2 - 1, q = [[t * X, Z, 0, 1], [X, -t * Z, 1, 0], [-t * X, -Z, 0, -1], [-X, t * Z, -1, 0]][s]; const c = k === 0 ? [[-1, 1], [1, 1], [1, -1], [-1, -1]][s].map((v) => v * .7071) : [q[2], q[3]]; per.push([q[0], q[1], c[0], c[1]]); }
  const m = per.length; g.grid(m, ring, (u, v) => { const p = per[Math.round(u * m) % m], t = -Math.PI / 2 + v * Math.PI, rr = r * (1 + .25 * Math.cos(t)); return [p[0] + p[2] * Math.cos(t) * rr, h / 2 + Math.sin(t) * h / 2, p[1] + p[3] * Math.cos(t) * rr]; }, { wrapU: true });
  if (pipe) { const [id, col, pr] = pipe; g.push(); g.mat(id, col); g.tube(per.map((p) => [p[0] + p[2] * r * .5, h + .001, p[1] + p[3] * r * .5]), pr, 5, { closed: true }); g.pop(); }
  return g;
}
export { Geo, TAU };
