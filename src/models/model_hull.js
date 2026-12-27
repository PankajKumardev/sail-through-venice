// Lofted hard-chine hulls from a table of offsets. DOM-free.
import { add, sub, mad, mix, norm, cross, dot, spline, clamp, sweep3 } from './model_util.js';

/**
 * rows, bow -> stern: [zSheer, ySheer, zBottom, yBottom, beamAtSheer, centreline x, beamAtChine, bulge?]
 * Every column becomes one C2 spline over a shared chord-length parameter, so the surface has no knuckles.
 */
export class Hull {
  constructor(rows, { bulge = .035, chineR = .0, keel = 0 } = {}) {
    const u = [0]; for (let i = 1; i < rows.length; i++) { const a = rows[i - 1], b = rows[i]; u.push(u[i - 1] + .5 * Math.hypot(b[0] - a[0], b[1] - a[1]) + .5 * Math.hypot(b[2] - a[2], b[3] - a[3])); }
    const L = u[u.length - 1]; this.u = u.map((v) => v / L); const col = (k) => spline(this.u, rows.map((r) => r[k] ?? bulge));
    [this.zs, this.ys, this.zb, this.yb, this.bs, this.cx, this.bb, this.bu] = [0, 1, 2, 3, 4, 5, 6, 7].map(col); this.chineR = chineR; this.keel = keel;
    this.zt = []; for (let i = 0; i <= 600; i++) this.zt.push(this.zs(i / 600));
    this.bt = []; for (let i = 0; i <= 600; i++) this.bt.push(this.zb(i / 600));
  }
  /** parameter u of the sheer at a given z */
  uz(z) { const t = this.zt; let a = 0, b = 600; while (b - a > 1) { const m = (a + b) >> 1; if (t[m] > z) b = m; else a = m; } return clamp((a + (z - t[a]) / (t[b] - t[a] || 1)) / 600); }
  half(u, side) { return Math.max(.004, this.bs(u) / 2 + side * this.cx(u)); }
  /** sheer point; side -1 port, +1 starboard; inset moves inboard */
  sheer(u, side, inset = 0, dy = 0) { return [side * Math.max(.002, this.half(u, side) - inset), this.ys(u) + dy, this.zs(u)]; }
  chine(u, side) { return [side * Math.max(.003, this.bb(u) / 2 + side * this.cx(u) * .9), this.yb(u), this.zb(u)]; }
  /** hull skin: v 0 chine .. 1 sheer */
  side(u, side, v, inset = 0) {
    const a = this.chine(u, side), b = this.sheer(u, side), bu = this.bu(u) * Math.min(1, this.bs(u) * 3), dx = Math.abs(b[0]) - Math.abs(a[0]), dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, s = Math.sin(Math.PI * v) * bu - inset;
    return [side * Math.max(.002, mix(Math.abs(a[0]), Math.abs(b[0]), v) + s * dy / l), mix(a[1], b[1], v) - s * dx / l, mix(a[2], b[2], v)];
  }
  /** unit outward normal of the skin */
  nrm(u, side, v) { const e = .002, a = sub(this.side(Math.min(1, u + e), side, v), this.side(Math.max(0, u - e), side, v)), v1 = Math.min(1, v + .02), v0 = Math.max(0, v - .02), b = sub(this.side(u, side, v1), this.side(u, side, v0)), n = norm(cross(b, a)); return dot(n, [side, 0, 0]) < 0 ? n.map((q) => -q) : n; }
  /** point on the skin measured down from the sheer by `drop` metres */
  drop(u, side, drop) { const a = this.chine(u, side), b = this.sheer(u, side), l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); return clamp(1 - drop / Math.max(l, .02), 0, 1); }
  /** outer planking both sides + bottom */
  skin(g, nu, nv, { u0 = 0, u1 = 1, inset = 0, inner = false, bottom = true, v0 = 0, v1 = 1, nb = 4 } = {}) {
    const U = (t) => u0 + (u1 - u0) * t;
    for (const s of [-1, 1]) g.grid(nv, nu, (a, b) => this.side(U(b), s, v0 + (v1 - v0) * a, inset), { flip: (s > 0) === inner });
    if (bottom) g.grid(nb, nu, (a, b) => { const p = this.chine(U(b), -1), q = this.chine(U(b), 1); return [mix(p[0], q[0], a), p[1] + inset, p[2]]; }, { flip: inner });
    return g;
  }
  /** moulding that follows the hull `drop` metres below the sheer */
  strake(g, side, drop, profile, { u0 = 0, u1 = 1, n = 100, off = 0, ...o } = {}) {
    const P = [], O = [], U = [];
    for (let i = 0; i <= n; i++) {
      const u = u0 + (u1 - u0) * i / n, v = this.drop(u, side, drop), p = this.side(u, side, v), N = this.nrm(u, side, v), e = .003, T = norm(sub(this.side(Math.min(1, u + e), side, v), this.side(Math.max(0, u - e), side, v)));
      let up = norm(cross(T, N)); if (up[1] < 0) up = up.map((q) => -q); P.push(mad(p, N, off)); O.push(N); U.push(up);
    }
    return sweep3(g, P, O, U, profile, o);
  }
}
export { add, sub, mad };
