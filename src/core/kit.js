// Procedural geometry kit. DOM-free so it runs identically in workers, node tools and on the main thread.
// Everything in the world is authored through this class and shaded by one "uber" material family.
import { ShapeUtils, Vector2 } from 'three';

/** Surface ids understood by the uber shader. 0-12 are textured layers, 20+ are analytic. */
export const MAT = {
  plaster: 0, plasterPeel: 1, brick: 2, roof: 3, stone: 4, ashlar: 5, paving: 6, paintedWood: 7,
  oldWood: 8, mahogany: 9, moss: 10, grass: 11, bark: 12,
  plain: 20, metal: 21, glass: 22, gold: 23, leaf: 24, cloth: 25, skin: 26, lacquer: 27, lamp: 28, copper: 29, mosaic: 30, diaper: 31,
};

const s2l = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
/** hex (sRGB) or [r,g,b] linear -> [r,g,b] linear */
export function lin(c) {
  if (Array.isArray(c)) return c;
  return [s2l(((c >> 16) & 255) / 255), s2l(((c >> 8) & 255) / 255), s2l((c & 255) / 255)];
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const TAU = Math.PI * 2;

/** Deterministic small PRNG */
export function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  const f = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  f(); f();
  f.range = (a, b) => a + (b - a) * f();
  f.int = (a, b) => Math.floor(a + (b - a + 1) * f());
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.chance = (p) => f() < p;
  return f;
}

export class Geo {
  constructor() {
    this.p = []; this.n = []; this.t = []; this.c = []; this.a = []; this.i = [];
    this.m = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]; // 3 basis columns + translation
    this.stack = [];
    this.mat(MAT.plain, 0xffffff);
  }
  get vertexCount() { return this.p.length / 3; }
  get triangleCount() { return this.i.length / 3; }

  // ---- state -------------------------------------------------------------------------------
  /** Set the current surface. opts: a (0-1 wear / gloss modifier), glow (0-1 night emission), flex (0-1 wind sway), tint (0 none, 1 instance colour A, 2 instance colour B) */
  mat(id, color = 0xffffff, { a = 1, glow = 0, flex = 0, tint = 0 } = {}) {
    const [r, g, b] = lin(color);
    const e = (v) => Math.round(255 * Math.sqrt(Math.min(1, Math.max(0, v))));
    this.cc = [e(r), e(g), e(b), Math.round(a * 255)];
    this.ca = [id, Math.round(glow * 255), Math.round(flex * 255), tint];
    return this;
  }
  push() { this.stack.push([this.m.slice(), this.cc, this.ca]); return this; }
  pop() { [this.m, this.cc, this.ca] = this.stack.pop(); return this; }
  /** run fn inside a saved transform/material state */
  at(x, y, z, fn, ry = 0) { this.push().translate(x, y, z); if (ry) this.rotateY(ry); fn(this); return this.pop(); }
  translate(x, y, z) {
    const m = this.m;
    m[9] += m[0] * x + m[3] * y + m[6] * z; m[10] += m[1] * x + m[4] * y + m[7] * z; m[11] += m[2] * x + m[5] * y + m[8] * z;
    return this;
  }
  mul(b) { // b: 9 numbers column-major
    const a = this.m, o = a.slice();
    for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2];
    this.m = o; return this;
  }
  rotateX(t) { const c = Math.cos(t), s = Math.sin(t); return this.mul([1, 0, 0, 0, c, s, 0, -s, c]); }
  rotateY(t) { const c = Math.cos(t), s = Math.sin(t); return this.mul([c, 0, -s, 0, 1, 0, s, 0, c]); }
  rotateZ(t) { const c = Math.cos(t), s = Math.sin(t); return this.mul([c, s, 0, -s, c, 0, 0, 0, 1]); }
  scale(x, y = x, z = x) { return this.mul([x, 0, 0, 0, y, 0, 0, 0, z]); }

  // ---- vertices ----------------------------------------------------------------------------
  /** add a vertex in local space; uv in metres (auto box-projected when omitted). Returns its index. */
  v(x, y, z, nx, ny, nz, u, w) {
    if (u === undefined) {
      const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      if (ay >= ax && ay >= az) { u = x; w = z; } else if (ax >= az) { u = z; w = y; } else { u = x; w = y; }
    }
    const m = this.m;
    this.p.push(m[0] * x + m[3] * y + m[6] * z + m[9], m[1] * x + m[4] * y + m[7] * z + m[10], m[2] * x + m[5] * y + m[8] * z + m[11]);
    // cofactor transform keeps normals right under non-uniform scale
    const c0 = [m[4] * m[8] - m[5] * m[7], m[5] * m[6] - m[3] * m[8], m[3] * m[7] - m[4] * m[6]];
    const c1 = [m[2] * m[7] - m[1] * m[8], m[0] * m[8] - m[2] * m[6], m[1] * m[6] - m[0] * m[7]];
    const c2 = [m[1] * m[5] - m[2] * m[4], m[2] * m[3] - m[0] * m[5], m[0] * m[4] - m[1] * m[3]];
    const q = norm([c0[0] * nx + c1[0] * ny + c2[0] * nz, c0[1] * nx + c1[1] * ny + c2[1] * nz, c0[2] * nx + c1[2] * ny + c2[2] * nz]);
    this.n.push(q[0], q[1], q[2]); this.t.push(u, w);
    const c = this.cc, a = this.ca;
    this.c.push(c[0], c[1], c[2], c[3]); this.a.push(a[0], a[1], a[2], a[3]);
    return this.p.length / 3 - 1;
  }
  get flipped() { const m = this.m; return m[0] * (m[4] * m[8] - m[5] * m[7]) - m[3] * (m[1] * m[8] - m[2] * m[7]) + m[6] * (m[1] * m[5] - m[2] * m[4]) < 0; }
  f(a, b, c) { if (this.flipped) this.i.push(a, c, b); else this.i.push(a, b, c); return this; }

  // ---- primitives --------------------------------------------------------------------------
  tri(a, b, c, uv) {
    const n = norm(cross(sub(b, a), sub(c, a)));
    const k = [a, b, c].map((p, i) => this.v(...p, ...n, ...(uv ? uv[i] : [])));
    return this.f(k[0], k[1], k[2]);
  }
  /** flat quad, counter-clockwise a,b,c,d */
  quad(a, b, c, d, uv) {
    let n = cross(sub(c, a), sub(d, b)); n = norm(n);
    const k = [a, b, c, d].map((p, i) => this.v(...p, ...n, ...(uv ? uv[i] : [])));
    this.f(k[0], k[1], k[2]); return this.f(k[0], k[2], k[3]);
  }
  /** Box centred on x,z with base at y (or centred if cy). bevel adds real chamfers that catch light. */
  box(w, h, d, { x = 0, y = 0, z = 0, bevel = 0, cy = false, skip = '' } = {}) {
    const X = w / 2, Z = d / 2, y0 = cy ? y - h / 2 : y, y1 = y0 + h, b = Math.min(bevel, w / 2.01, h / 2.01, d / 2.01);
    const P = (sx, sy, sz, ix, iy, iz) => [x + sx * (X - ix * b), sy > 0 ? y1 - iy * b : y0 + iy * b, z + sz * (Z - iz * b)];
    if (!skip.includes('f')) this.quad(P(-1, -1, 1, 1, 1, 0), P(1, -1, 1, 1, 1, 0), P(1, 1, 1, 1, 1, 0), P(-1, 1, 1, 1, 1, 0));
    if (!skip.includes('b')) this.quad(P(1, -1, -1, 1, 1, 0), P(-1, -1, -1, 1, 1, 0), P(-1, 1, -1, 1, 1, 0), P(1, 1, -1, 1, 1, 0));
    if (!skip.includes('r')) this.quad(P(1, -1, 1, 0, 1, 1), P(1, -1, -1, 0, 1, 1), P(1, 1, -1, 0, 1, 1), P(1, 1, 1, 0, 1, 1));
    if (!skip.includes('l')) this.quad(P(-1, -1, -1, 0, 1, 1), P(-1, -1, 1, 0, 1, 1), P(-1, 1, 1, 0, 1, 1), P(-1, 1, -1, 0, 1, 1));
    if (!skip.includes('t')) this.quad(P(-1, 1, 1, 1, 0, 1), P(1, 1, 1, 1, 0, 1), P(1, 1, -1, 1, 0, 1), P(-1, 1, -1, 1, 0, 1));
    if (!skip.includes('u')) this.quad(P(-1, -1, -1, 1, 0, 1), P(1, -1, -1, 1, 0, 1), P(1, -1, 1, 1, 0, 1), P(-1, -1, 1, 1, 0, 1));
    if (b > 0) {
      for (const s of [1, -1]) {
        // vertical edges
        this.quad(P(s, -1, s, 1, 1, 0), P(s, -1, s, 0, 1, 1), P(s, 1, s, 0, 1, 1), P(s, 1, s, 1, 1, 0));
        this.quad(P(s, -1, -s, 0, 1, 1), P(s, -1, -s, 1, 1, 0), P(s, 1, -s, 1, 1, 0), P(s, 1, -s, 0, 1, 1));
        // top edges
        this.quad(P(-s, 1, s, 1, 1, 0), P(s, 1, s, 1, 1, 0), P(s, 1, s, 1, 0, 1), P(-s, 1, s, 1, 0, 1));
        this.quad(P(s, 1, s, 0, 1, 1), P(s, 1, -s, 0, 1, 1), P(s, 1, -s, 1, 0, 1), P(s, 1, s, 1, 0, 1));
        // bottom edges
        this.quad(P(s, -1, s, 1, 1, 0), P(-s, -1, s, 1, 1, 0), P(-s, -1, s, 1, 0, 1), P(s, -1, s, 1, 0, 1));
        this.quad(P(s, -1, -s, 0, 1, 1), P(s, -1, s, 0, 1, 1), P(s, -1, s, 1, 0, 1), P(s, -1, -s, 1, 0, 1));
      }
      for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) {
        const a = P(sx, sy, sz, 1, 1, 0), c = P(sx, sy, sz, 0, 1, 1), e = P(sx, sy, sz, 1, 0, 1);
        if (sx * sy * sz > 0) this.tri(a, c, e); else this.tri(a, e, c);
      }
    }
    return this;
  }
  /** Surface over a (nu+1)x(nv+1) lattice. fn(u,v)->[x,y,z]. Normals are smooth finite differences. d/du x d/dv points outward. */
  grid(nu, nv, fn, { wrapU = false, wrapV = false, uv = null, flip = false } = {}) {
    const P = [], N = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(fn(i / nu, j / nv));
    const at = (i, j) => P[j * (nu + 1) + i];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const i0 = i > 0 ? i - 1 : wrapU ? nu - 1 : 0, i1 = i < nu ? i + 1 : wrapU ? 1 : nu;
      const j0 = j > 0 ? j - 1 : wrapV ? nv - 1 : 0, j1 = j < nv ? j + 1 : wrapV ? 1 : nv;
      let n = cross(sub(at(i1, j), at(i0, j)), sub(at(i, j1), at(i, j0)));
      if (Math.hypot(...n) < 1e-12) { // pole: borrow the neighbouring row
        const jj = j === 0 ? 1 : j === nv ? nv - 1 : j;
        n = cross(sub(at(i1, jj), at(i0, jj)), sub(at(i, Math.min(nv, jj + 1)), at(i, Math.max(0, jj - 1))));
      }
      n = norm(n); N.push(flip ? [-n[0], -n[1], -n[2]] : n);
    }
    const base = this.vertexCount;
    // arc-length uv in metres
    const L = []; for (let j = 0; j <= nv; j++) { let s = 0; for (let i = 0; i <= nu; i++) { if (i) s += Math.hypot(...sub(at(i, j), at(i - 1, j))); L.push(s); } }
    const V = []; for (let i = 0; i <= nu; i++) { let s = 0; for (let j = 0; j <= nv; j++) { if (j) s += Math.hypot(...sub(at(i, j), at(i, j - 1))); V[j * (nu + 1) + i] = s; } }
    for (let k = 0; k < P.length; k++) { const q = uv ? uv((k % (nu + 1)) / nu, Math.floor(k / (nu + 1)) / nv) : [L[k], V[k]]; this.v(...P[k], ...N[k], q[0], q[1]); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b = a + 1, c = b + nu + 1, d = a + nu + 1;
      if (flip) { this.f(a, c, b); this.f(a, d, c); } else { this.f(a, b, c); this.f(a, c, d); }
    }
    return this;
  }
  /** Revolve profile [[r,y],...] (listed bottom to top) around Y. Creases above `crease` radians stay sharp. */
  lathe(profile, seg = 24, { a0 = 0, a1 = TAU, crease = 0.6, lobes = 0, lobeDepth = 0 } = {}) {
    const S = []; // split profile into smooth runs
    let run = [profile[0]];
    for (let k = 1; k < profile.length; k++) {
      run.push(profile[k]);
      if (k < profile.length - 1) {
        const d1 = Math.atan2(profile[k][1] - profile[k - 1][1], profile[k][0] - profile[k - 1][0]);
        const d2 = Math.atan2(profile[k + 1][1] - profile[k][1], profile[k + 1][0] - profile[k][0]);
        let dd = Math.abs(d2 - d1); if (dd > Math.PI) dd = TAU - dd;
        if (dd > crease) { S.push(run); run = [profile[k]]; }
      }
    }
    S.push(run);
    const full = Math.abs(a1 - a0 - TAU) < 1e-6;
    for (const r of S) this.grid(seg, r.length - 1, (u, v) => {
      const k = v * (r.length - 1), q = r[Math.round(k)], t = a0 + (a1 - a0) * u;
      const rad = q[0] * (lobes ? 1 - lobeDepth * (0.5 - 0.5 * Math.cos(t * lobes)) : 1);
      return [Math.sin(t) * rad, q[1], Math.cos(t) * rad];
    }, { wrapU: full });
    return this;
  }
  cyl(r0, r1, h, seg = 16, { y = 0, caps = true } = {}) {
    this.push().translate(0, y, 0);
    this.lathe(caps ? [[0, 0], [r0, 0], [r1, h], [0, h]] : [[r0, 0], [r1, h]], seg);
    return this.pop();
  }
  sphere(r = 1, seg = 20, rings = 12, { sx = 1, sy = 1, sz = 1, x = 0, y = 0, z = 0, v0 = 0, v1 = 1 } = {}) {
    return this.grid(seg, rings, (u, v) => { const t = u * TAU, p = (v0 + (v1 - v0) * v - 0.5) * Math.PI; return [x + r * sx * Math.sin(t) * Math.cos(p), y + r * sy * Math.sin(p), z + r * sz * Math.cos(t) * Math.cos(p)]; }, { wrapU: true });
  }
  /** Round tube through points. r: number or fn(t 0..1). */
  tube(path, r, seg = 8, { closed = false, caps = true, squash = 1 } = {}) {
    const R = typeof r === 'function' ? r : () => r, n = path.length, F = [];
    let up = null;
    for (let k = 0; k < n; k++) {
      const a = path[closed ? (k - 1 + n) % n : Math.max(0, k - 1)], b = path[closed ? (k + 1) % n : Math.min(n - 1, k + 1)];
      const t = norm(sub(b, a));
      if (!up) up = Math.abs(t[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0];
      const s = norm(cross(t, up)); const w = norm(cross(s, t)); up = w; F.push([s, w]);
    }
    const m = closed ? n : n - 1;
    this.grid(seg, m, (u, v) => {
      const k = Math.round(v * m) % n, c = path[k], [s, w] = F[k], q = -u * TAU, rr = R(k / Math.max(1, n - 1)), cs = Math.cos(q) * rr, sn = Math.sin(q) * rr * squash;
      return [c[0] + s[0] * cs + w[0] * sn, c[1] + s[1] * cs + w[1] * sn, c[2] + s[2] * cs + w[2] * sn];
    }, { wrapU: true, wrapV: closed });
    if (caps && !closed) for (const e of [0, n - 1]) {
      const [s, w] = F[e], c = path[e], rr = R(e ? 1 : 0), d = norm(e ? sub(path[n - 1], path[n - 2]) : sub(path[0], path[1]));
      const ce = this.v(...c, ...d); let prev = null;
      for (let k = 0; k <= seg; k++) { const q = (k / seg) * TAU * (e ? 1 : -1), cs = Math.cos(q) * rr, sn = Math.sin(q) * rr * squash; const id = this.v(c[0] + s[0] * cs + w[0] * sn, c[1] + s[1] * cs + w[1] * sn, c[2] + s[2] * cs + w[2] * sn, ...d); if (prev !== null) this.f(ce, prev, id); prev = id; }
    }
    return this;
  }
  /** Extrude a 2D outline (XY plane, CCW) along +Z from z0 to z0+depth, with optional holes and front bevel. */
  extrude(outline, depth, { holes = [], z0 = 0, bevel = 0, back = true, front = true, crease = 0.7 } = {}) {
    const area = (p) => p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0);
    const O = area(outline) < 0 ? outline.slice().reverse() : outline;
    const Hs = holes.map((h) => (area(h) > 0 ? h.slice().reverse() : h));
    const inset = (p, d) => p.map((q, i) => { // offset toward solid
      const a = p[(i - 1 + p.length) % p.length], b = p[(i + 1) % p.length];
      const e1 = norm([q[0] - a[0], q[1] - a[1], 0]), e2 = norm([b[0] - q[0], b[1] - q[1], 0]);
      const n1 = [-e1[1], e1[0]], n2 = [-e2[1], e2[0]]; const s = 1 + n1[0] * n2[0] + n1[1] * n2[1];
      const k = d / Math.max(0.35, s); return [q[0] + (n1[0] + n2[0]) * k, q[1] + (n1[1] + n2[1]) * k];
    });
    const z1 = z0 + depth, cap = (o, h, z, dir) => {
      const all = [o, ...h].flat(), T = ShapeUtils.triangulateShape(o.map((p) => new Vector2(...p)), h.map((q) => q.map((p) => new Vector2(...p))));
      const b = this.vertexCount; for (const p of all) this.v(p[0], p[1], z, 0, 0, dir, p[0], p[1]);
      for (const t of T) dir > 0 ? this.f(b + t[0], b + t[1], b + t[2]) : this.f(b + t[0], b + t[2], b + t[1]);
    };
    if (front) cap(bevel ? inset(O, bevel) : O, bevel ? Hs.map((h) => inset(h, bevel)) : Hs, z1, 1);
    if (back) cap(O, Hs, z0, -1);
    for (const ring of [O, ...Hs]) {
      const m = ring.length, inn = bevel ? inset(ring, bevel) : null, en = ring.map((p, i) => { const q = ring[(i + 1) % m]; return norm([q[1] - p[1], p[0] - q[0], 0]); });
      let s = 0;
      for (let i = 0; i < m; i++) {
        const p = ring[i], q = ring[(i + 1) % m], n = en[i], pn = en[(i - 1 + m) % m], nn = en[(i + 1) % m], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
        const sm = (a, b) => (a[0] * b[0] + a[1] * b[1] > Math.cos(crease) ? norm([a[0] + b[0], a[1] + b[1], 0]) : a);
        const na = sm(n, pn), nb = sm(n, nn), zt = z1 - bevel;
        const a = this.v(p[0], p[1], z0, ...na, s, z0), b = this.v(q[0], q[1], z0, ...nb, s + L, z0), c = this.v(q[0], q[1], zt, ...nb, s + L, zt), d = this.v(p[0], p[1], zt, ...na, s, zt);
        this.f(a, b, c); this.f(a, c, d);
        if (bevel) {
          const pi = inn[i], qi = inn[(i + 1) % m], k = (v) => norm([v[0], v[1], 1]);
          const e = this.v(p[0], p[1], zt, ...k(na), s, zt), g = this.v(q[0], q[1], zt, ...k(nb), s + L, zt), h = this.v(qi[0], qi[1], z1, ...k(nb), s + L, z1), o = this.v(pi[0], pi[1], z1, ...k(na), s, z1);
          this.f(e, g, h); this.f(e, h, o);
        }
        s += L;
      }
    }
    return this;
  }
  /** Sweep an open 2D profile [[out,up],...] along a horizontal path [[x,y,z],...]. `out` is to the right-hand side of travel. Mitred corners. For mouldings, cornices, kerbs, parapets. */
  sweep(profile, path, { closed = false, caps = false, crease = 0.5 } = {}) {
    const n = path.length, M = [];
    for (let k = 0; k < n; k++) {
      const p = path[k], a = closed ? path[(k - 1 + n) % n] : path[k - 1], b = closed ? path[(k + 1) % n] : path[k + 1];
      const d1 = a ? norm([p[0] - a[0], 0, p[2] - a[2]]) : null, d2 = b ? norm([b[0] - p[0], 0, b[2] - p[2]]) : null;
      const r = (d) => [-d[2], 0, d[0]]; let o;
      if (d1 && d2) { const r1 = r(d1), r2 = r(d2), s = 1 + r1[0] * r2[0] + r1[2] * r2[2], q = Math.max(0.25, s); o = [(r1[0] + r2[0]) / q, 0, (r1[2] + r2[2]) / q]; } else o = r(d1 || d2);
      M.push(o);
    }
    const segs = closed ? n : n - 1; let s = 0;
    const pn = profile.slice(1).map((q, i) => { const p = profile[i]; return norm([q[1] - p[1], -(q[0] - p[0]), 0]); });
    for (let k = 0; k < segs; k++) {
      const A = path[k], B = path[(k + 1) % n], oa = M[k], ob = M[(k + 1) % n], d = norm([B[0] - A[0], 0, B[2] - A[2]]), r = [-d[2], 0, d[0]], L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
      let v = 0;
      for (let j = 0; j < profile.length - 1; j++) {
        const p = profile[j], q = profile[j + 1], n0 = pn[j], dl = Math.hypot(q[0] - p[0], q[1] - p[1]);
        const sm = (o) => (o && o[0] * n0[0] + o[1] * n0[1] > Math.cos(crease) ? norm([o[0] + n0[0], o[1] + n0[1], 0]) : n0);
        const na = sm(pn[j - 1]), nb = sm(pn[j + 1]), W = (m) => [r[0] * m[0], m[1], r[2] * m[0]], V = (P, o, c) => [P[0] + o[0] * c[0], P[1] + c[1], P[2] + o[2] * c[0]];
        const a = this.v(...V(A, oa, p), ...W(na), s, v), b = this.v(...V(B, ob, p), ...W(na), s + L, v), c = this.v(...V(B, ob, q), ...W(nb), s + L, v + dl), e = this.v(...V(A, oa, q), ...W(nb), s, v + dl);
        this.f(a, b, c); this.f(a, c, e); v += dl;
      }
      s += L;
    }
    if (caps && !closed) for (const e of [0, 1]) {
      const P = e ? path[n - 1] : path[0], o = e ? M[n - 1] : M[0], d = norm(e ? sub(path[n - 1], path[n - 2]) : sub(path[0], path[1]));
      const T = ShapeUtils.triangulateShape(profile.map((p) => new Vector2(...p)), []), b = this.vertexCount;
      for (const c of profile) this.v(P[0] + o[0] * c[0], P[1] + c[1], P[2] + o[2] * c[0], ...d, c[0], c[1]);
      for (const t of T) { const q = [0, 1, 2].map((i) => profile[t[i]]); const ccw = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]) > 0; (ccw === !e) ? this.f(b + t[0], b + t[1], b + t[2]) : this.f(b + t[0], b + t[2], b + t[1]); }
    }
    return this;
  }
  /** Skin a list of cross-sections (each an equal-length array of [x,y,z]). */
  loft(sections, { closed = true, capStart = false, capEnd = false, flip = false } = {}) {
    const m = sections[0].length, n = sections.length - 1, nu = closed ? m : m - 1;
    this.grid(nu, n, (u, v) => sections[Math.round(v * n)][Math.round(u * nu) % m], { wrapU: closed, flip });
    for (const [on, sec, e] of [[capStart, sections[0], 0], [capEnd, sections[n], 1]]) if (on) {
      const c = sec.reduce((s, p) => [s[0] + p[0] / m, s[1] + p[1] / m, s[2] + p[2] / m], [0, 0, 0]);
      for (let k = 0; k < m; k++) { const a = sec[k], b = sec[(k + 1) % m]; (!!e !== flip) ? this.tri(c, a, b) : this.tri(c, b, a); }
    }
    return this;
  }
  /** Append another Geo under the current transform. */
  add(g) {
    const b = this.vertexCount, m = this.m, fl = this.flipped;
    for (let k = 0; k < g.p.length; k += 3) {
      const x = g.p[k], y = g.p[k + 1], z = g.p[k + 2], nx = g.n[k], ny = g.n[k + 1], nz = g.n[k + 2];
      this.p.push(m[0] * x + m[3] * y + m[6] * z + m[9], m[1] * x + m[4] * y + m[7] * z + m[10], m[2] * x + m[5] * y + m[8] * z + m[11]);
      const q = norm([(m[4] * m[8] - m[5] * m[7]) * nx + (m[2] * m[7] - m[1] * m[8]) * ny + (m[1] * m[5] - m[2] * m[4]) * nz,
        (m[5] * m[6] - m[3] * m[8]) * nx + (m[0] * m[8] - m[2] * m[6]) * ny + (m[2] * m[3] - m[0] * m[5]) * nz,
        (m[3] * m[7] - m[4] * m[6]) * nx + (m[1] * m[6] - m[0] * m[7]) * ny + (m[0] * m[4] - m[1] * m[3]) * nz]);
      this.n.push(q[0], q[1], q[2]);
    }
    for (const v of g.t) this.t.push(v); for (const v of g.c) this.c.push(v); for (const v of g.a) this.a.push(v);
    for (let k = 0; k < g.i.length; k += 3) fl ? this.i.push(b + g.i[k], b + g.i[k + 2], b + g.i[k + 1]) : this.i.push(b + g.i[k], b + g.i[k + 1], b + g.i[k + 2]);
    return this;
  }
  /** Pack to typed arrays (32 bytes / vertex). */
  pack() {
    const n = this.vertexCount, nr = new Int8Array(n * 4);
    for (let k = 0; k < n; k++) for (let j = 0; j < 3; j++) nr[k * 4 + j] = Math.round(this.n[k * 3 + j] * 127);
    return { position: new Float32Array(this.p), normal: nr, uv: new Float32Array(this.t), color: new Uint8Array(this.c), aux: new Uint8Array(this.a), index: n > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i) };
  }
}

// ---- outline helpers (2D, CCW, y up) ---------------------------------------------------------
/** Rectangular opening with a semicircular head: w wide, springing at hs, base at y=0, centred on x=0 */
export function archOutline(w, hs, seg = 12) {
  const r = w / 2, o = [[-r, 0], [r, 0]];
  for (let k = 0; k <= seg; k++) { const t = (k / seg) * Math.PI; o.push([Math.cos(t) * r, hs + Math.sin(t) * r]); }
  return o;
}
/** Venetian ogee (inflected gothic) arch opening. rise = height of the head above the springing line. */
export function ogeeOutline(w, hs, rise = w * 0.95, seg = 8) {
  const r = w / 2, o = [[-r, 0], [r, 0]], R = [];
  // convex shoulder then concave sweep to the point
  for (let k = 0; k <= seg; k++) { const t = (k / seg) * 1.12; R.push([r * (1 - 0.62 * (1 - Math.cos(t * 1.25))), hs + rise * 0.62 * Math.sin(t * 1.25) / Math.sin(1.4)]); }
  const p = R[R.length - 1], e = [0, hs + rise];
  for (let k = 1; k <= seg; k++) { const t = k / seg; R.push([p[0] * (1 - t) ** 1.7, p[1] + (e[1] - p[1]) * (t ** 1.25)]); }
  R[R.length - 1] = e;
  for (const q of R) o.push(q);
  for (let k = R.length - 2; k >= 0; k--) o.push([-R[k][0], R[k][1]]);
  return o;
}
export function rectOutline(w, h, y = 0) { return [[-w / 2, y], [w / 2, y], [w / 2, y + h], [-w / 2, y + h]]; }
/** circle / foil outline centred at cx,cy */
export function foilOutline(r, foils = 4, seg = 32, cx = 0, cy = 0, depth = 0.28, rot = 0) {
  const o = []; for (let k = 0; k < seg; k++) { const t = (k / seg) * TAU, q = foils ? r * (1 - depth + depth * Math.abs(Math.cos((t + rot) * foils / 2)) ** 0.6) : r; o.push([cx + Math.cos(t) * q, cy + Math.sin(t) * q]); } return o;
}
/** turned stone baluster profile, height h, max radius r (for lathe) */
export function balusterProfile(h, r) {
  return [[0, 0], [r * .95, 0], [r * .95, h * .08], [r * .6, h * .1], [r * .55, h * .14], [r, h * .3], [r * .92, h * .38], [r * .45, h * .56], [r * .4, h * .66], [r * .62, h * .72], [r * .42, h * .77], [r * .5, h * .88], [r * .9, h * .91], [r * .9, h], [0, h]];
}
/** classical column (base, entasis, capital) for lathe; height h, radius r */
export function columnProfile(h, r) {
  const b = r * .9;
  return [[0, 0], [r * 1.45, 0], [r * 1.45, b * .3], [r * 1.38, b * .45], [r * 1.12, b * .62], [r * 1.22, b * .8], [r * 1.05, b], [r, b * 1.15], [r, h * .35], [r * .94, h * .65], [r * .84, h - r * 1.9], [r * .98, h - r * 1.85], [r * .98, h - r * 1.7], [r * .84, h - r * 1.6], [r * .95, h - r * 1.2], [r * 1.35, h - r * .55], [r * 1.42, h - r * .42], [r * 1.42, h], [0, h]];
}
