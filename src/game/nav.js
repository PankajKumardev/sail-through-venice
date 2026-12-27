// The canal network: centrelines pulled under the crown of every bridge, with routing and nearest-point queries.
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export class NavGraph {
  constructor(world) {
    const { nav } = world.data; this.world = world; this.names = nav.names; this.nodes = nav.nodes; this.adj = nav.nodes.map(() => []);
    this.edges = nav.edges.map(([a, b, n, , , flat], id) => {
      let p = []; for (let i = 0; i < flat.length; i += 2) p.push([flat[i], flat[i + 1]]);
      p = resample(p, 3); this.crown(p); p = this.relax(resample(p, 1.5)); const m = p.length, s = new Float32Array(m), w = new Float32Array(m), c = new Float32Array(m);
      for (let i = 0; i < m; i++) { if (i) s[i] = s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); w[i] = world.navAt(...p[i]); c[i] = Math.min(world.clearance(...p[i]), 40); }
      const e = { id, a, b, name: nav.names[n] || '', n, p, s, w, c, len: s[m - 1], clear: Math.min(...c), width: Math.min(...w.subarray(1, Math.max(2, m - 1))) }; e.tight = DOGLEG.some(([x, z]) => p.some((q) => Math.hypot(q[0] - x, q[1] - z) < 7)); this.adj[a].push(e); if (a !== b) this.adj[b].push(e); return e;
    });
    this.grid = new Map(); for (const e of this.edges) e.p.forEach((q, i) => { const k = Math.floor(q[0] / 40) + ',' + Math.floor(q[1] / 40); (this.grid.get(k) || this.grid.set(k, []).get(k)).push([e, i]); });
  }
  /** bend a centreline so that it passes under the highest part of each arch */
  crown(p) {
    const W = this.world, seen = new Set(), sh = p.map(() => [0, 0]);
    for (let i = 0; i < p.length; i++) for (const b of W.bridgesNear(...p[i])) {
      if (seen.has(b)) continue; let bi = -1, bd = 1e9; for (let j = Math.max(0, i - 2); j < Math.min(p.length, i + 14); j++) { const d = Math.hypot(p[j][0] - b[0], p[j][1] - b[1]); if (d < bd) { bd = d; bi = j; } }
      const ax = Math.cos(b[2]), az = Math.sin(b[2]), dx = p[bi][0] - b[0], dz = p[bi][1] - b[1], lx = dx * ax + dz * az, lz = -dx * az + dz * ax; if (Math.abs(lx) > b[3] / 2 + 1 || Math.abs(lz) > b[4] / 2 + 3) continue; seen.add(b);
      let k = -lx; for (let q = 0; q < 6 && W.navAt(p[bi][0] + ax * k, p[bi][1] + az * k) < .9; q++) k *= .8; // stay off moored craft beside the arch
      for (let j = Math.max(0, bi - 9); j <= Math.min(p.length - 1, bi + 9); j++) { const w = Math.exp(-(((j - bi) * 3 / 9) ** 2)); if (w * Math.abs(k) > Math.hypot(...sh[j])) { sh[j][0] = ax * k * w; sh[j][1] = az * k * w; } }
    }
    for (let i = 1; i < p.length - 1; i++) { const q = [p[i][0] + sh[i][0], p[i][1] + sh[i][1]]; if (W.navAt(...q) > Math.min(.85, W.navAt(...p[i]))) p[i] = q; }
  }
  /** room at a point: distance to anything solid, or headroom under an arch, whichever is tighter */
  room(x, z) { const n = this.world.navAt(x, z), c = this.world.clearance(x, z); return c < 30 ? Math.min(n, (c - 1.75) * 1.8) : n; }
  /** slide tight stretches of a surveyed centreline into the open water between walls and moored boats */
  relax(p) {
    const T = 2.1, n = p.length; let any = false; const act = p.map((q) => { const t = this.room(...q) < T; any ||= t; return t; }); if (!any) return p; const near = act.map((_, i) => act[i] || act[i - 1] || act[i + 1] || act[i - 2] || act[i + 2] || act[i - 3] || act[i + 3]);
    for (let k = 0; k < 90; k++) for (let i = 1; i < n - 1; i++) { if (!near[i]) continue; let [x, z] = p[i], r = this.room(x, z); if (r < T) { let bx = x, bz = z, b = r; for (let a = 0; a < 8; a++) for (const d of [.25, .8]) { const X = x + Math.cos(a * .7854) * d, Z = z + Math.sin(a * .7854) * d, q = this.room(X, Z); if (q > b + .01) { b = q; bx = X; bz = Z; } } x = bx; z = bz; r = b; } const X = x * .5 + (p[i - 1][0] + p[i + 1][0]) * .25, Z = z * .5 + (p[i - 1][1] + p[i + 1][1]) * .25; if (this.room(X, Z) > Math.min(r - .04, T)) { x = X; z = Z; } p[i] = [x, z]; }
    return p;
  }
  /** nearest point on the network */
  nearest(x, z, ok = () => true, R = 6) {
    let best = null, bd = 1e18; const i0 = Math.floor(x / 40), j0 = Math.floor(z / 40);
    for (let r = 0; r <= R; r++) { for (let i = i0 - r; i <= i0 + r; i++) for (let j = j0 - r; j <= j0 + r; j++) { if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== r) continue; for (const [e, k] of this.grid.get(i + ',' + j) || []) { if (!ok(e)) continue; const d = (e.p[k][0] - x) ** 2 + (e.p[k][1] - z) ** 2; if (d < bd) { bd = d; best = { e, i: k }; } } } if (best && bd < (r * 40) ** 2) break; }
    if (!best) return null; const { e, i } = best; let o = { e, s: e.s[i], d: Math.sqrt(bd) }; for (const j of [i - 1, i]) { if (j < 0 || j + 1 >= e.p.length) continue; const [ax, az] = e.p[j], [bx, bz] = e.p[j + 1], L = (bx - ax) ** 2 + (bz - az) ** 2 || 1, t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L, 0, 1), d = Math.hypot(ax + (bx - ax) * t - x, az + (bz - az) * t - z); if (d < o.d) o = { e, s: e.s[j] + (e.s[j + 1] - e.s[j]) * t, d }; } return o;
  }
  idx(e, s) { let a = 0, b = e.s.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (e.s[m] <= s) a = m; else b = m; } return a; }
  /** point, half width and clearance at arc length s */
  at(e, s) { s = clamp(s, 0, e.len); const i = this.idx(e, s), j = Math.min(i + 1, e.p.length - 1), L = e.s[j] - e.s[i] || 1, t = clamp((s - e.s[i]) / L, 0, 1), m = (a) => a[i] + (a[j] - a[i]) * t; return { x: e.p[i][0] + (e.p[j][0] - e.p[i][0]) * t, z: e.p[i][1] + (e.p[j][1] - e.p[i][1]) * t, w: m(e.w), c: Math.min(e.c[i], e.c[j]) }; }
  /** direction of the canal and its middle, for pushing off walls */
  axis(x, z, ds = 0) { const o = this.nearest(x, z, undefined, 1); if (!o || o.d > 14) return null; o.s = clamp(o.s + ds, 0, o.e.len); const a = this.at(o.e, o.s - 4), b = this.at(o.e, o.s + 4), m = this.at(o.e, o.s); return { x: m.x, z: m.z, yaw: Math.atan2(-(b.x - a.x), -(b.z - a.z)) }; }
  slice(e, s0, s1) { const a = this.at(e, s0), b = this.at(e, s1), o = [[a.x, a.z]]; if (s1 >= s0) { for (let i = 0; i < e.p.length; i++) if (e.s[i] > s0 + .5 && e.s[i] < s1 - .5) o.push(e.p[i]); } else for (let i = e.p.length - 1; i >= 0; i--) if (e.s[i] < s0 - .5 && e.s[i] > s1 + .5) o.push(e.p[i]); o.push([b.x, b.z]); return o; }
  /** shortest water route; returns {pts:[[x,z]], len} or null */
  route(ax, az, bx, bz, ok = passable) {
    const A = this.nearest(ax, az, ok), B = this.nearest(bx, bz, ok); if (!A || !B) return null; const N = this.nodes.length, dist = new Float64Array(N).fill(Infinity), from = new Array(N).fill(null), done = new Uint8Array(N);
    let best = A.e === B.e ? { d: Math.abs(A.s - B.s), direct: true } : { d: Infinity }; dist[A.e.a] = A.s; if (A.e.len - A.s < dist[A.e.b]) dist[A.e.b] = A.e.len - A.s;
    const cost = (e) => e.len * (e.width < 1.3 ? 1.35 : 1); for (;;) { let u = -1, d = Infinity; for (let i = 0; i < N; i++) if (!done[i] && dist[i] < d) { d = dist[i]; u = i; } if (u < 0 || d >= best.d) break; done[u] = 1; if (u === B.e.a && d + B.s < best.d) best = { d: d + B.s, u, end: 0 }; if (u === B.e.b && d + B.e.len - B.s < best.d) best = { d: d + B.e.len - B.s, u, end: 1 }; for (const e of this.adj[u]) { if (!ok(e)) continue; const v = e.a === u ? e.b : e.a, q = d + cost(e); if (q < dist[v]) { dist[v] = q; from[v] = [u, e]; } } }
    if (best.d === Infinity) return null; if (best.direct) return this.finish(this.slice(A.e, A.s, B.s)); const seq = []; let u = best.u; while (from[u]) { seq.unshift([from[u][1], u]); u = from[u][0]; }
    let pts = this.slice(A.e, A.s, u === A.e.a && !(u === A.e.b && A.e.len - A.s < A.s) ? 0 : A.e.len); for (const [e, v] of seq) pts.push(...(e.b === v && e.a !== v ? e.p : e.p.slice().reverse()).slice(1)); pts.push(...this.slice(B.e, best.end ? B.e.len : 0, B.s).slice(1)); return this.finish(pts);
  }
  /** round the junction corners, keeping clear of walls */
  finish(pts) { let p = resample(pts, 2.5); for (let k = 0; k < 8; k++) p = p.map((q, i) => { if (!i || i === p.length - 1) return q; const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], n = [q[0] * .4 + (a[0] + b[0]) * .3, q[1] * .4 + (a[1] + b[1]) * .3]; const r = this.room(...n); return r > Math.min(1.5, this.room(...q)) ? n : q; }); let len = 0; for (let i = 1; i < p.length; i++) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return { pts: p, len }; }
  /** name of the canal at a position */
  nameAt(x, z) { const o = this.nearest(x, z, (e) => e.name, 2); return o && o.d < 60 ? o.e.name : ''; }
  /** connected components over passable edges */
  components(ok = passable) { const id = new Int32Array(this.nodes.length).fill(-1); let n = 0; for (let i = 0; i < id.length; i++) { if (id[i] >= 0) continue; const st = [i]; id[i] = n; while (st.length) { const u = st.pop(); for (const e of this.adj[u]) { if (!ok(e)) continue; const v = e.a === u ? e.b : e.a; if (id[v] < 0) { id[v] = n; st.push(v); } } } n++; } return { id, n }; }
}
/** a gondola fits: 1.42 m of beam and a ferro 1.5 m above the water */
export const passable = (e) => e.clear > 1.55 && e.width > .72 && !e.tight;
/** doglegs that eleven metres of rigid hull cannot turn (found by tests/fit.mjs): open to the curious, never routed */
const DOGLEG = [[82, 368], [104, 386]];
export function resample(p, step) { const o = [p[0]]; let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (L < step) return [p[0], p.at(-1)]; const n = Math.max(1, Math.round(L / step)), h = L / n; let i = 1, a = p[0], acc = 0; for (let k = 1; k < n; k++) { let need = h; while (i < p.length) { const d = Math.hypot(p[i][0] - a[0], p[i][1] - a[1]); if (d >= need) { a = [a[0] + (p[i][0] - a[0]) * need / d, a[1] + (p[i][1] - a[1]) * need / d]; break; } need -= d; a = p[i++]; } o.push(a); } o.push(p.at(-1)); return o; }
