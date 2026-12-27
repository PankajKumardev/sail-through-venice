// Can the real hull get round every bend? Breadth-first search over (x, z, heading) with the gondola's own outline.
import { nav } from './harness.mjs';
const HULL = [[0, -5.35], [0, 5.3]]; for (let i = 0; i < 14; i++) { const z = -4.75 + i * .73, b = .71 * Math.sqrt(Math.max(0, 1 - Math.abs(z / 5.45) ** 2.4)); HULL.push([b, z], [-b, z]); }
const G = .35, NY = 72, ROT = [...Array(NY)].map((_, k) => { const c = Math.cos(k / NY * Math.PI * 2), s = Math.sin(k / NY * Math.PI * 2); return HULL.map(([a, b]) => [a * c + b * s, -a * s + b * c]); });
export function fits(field, A, B, R = 20, tol = -.05) {
  const cx = (A[0] + B[0]) / 2, cz = (A[1] + B[1]) / 2, n = Math.ceil(2 * R / G), seen = new Uint8Array(n * n * NY), ok = (i, j, k) => { const x = cx - R + i * G, z = cz - R + j * G; if (field(x, z) < .5) return false; for (const [a, b] of ROT[k]) if (field(x + a, z + b) < tol) return false; return true; };
  const near = (p) => { const o = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (Math.hypot(cx - R + i * G - p[0], cz - R + j * G - p[1]) < 1.6) for (let k = 0; k < NY; k++) if (ok(i, j, k)) o.push((j * n + i) * NY + k); return o; }, q = near(A), T = new Set(near(B)); if (!q.length || !T.size) return false; q.forEach((v) => { seen[v] = 1; });
  for (let h = 0; h < q.length; h++) { const v = q[h]; if (T.has(v)) return true; const k = v % NY, ij = (v - k) / NY, i = ij % n, j = (ij - i) / n; for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const I = i + a, J = j + b, K = (k + c + NY) % NY; if (I < 0 || J < 0 || I >= n || J >= n) continue; const m = (J * n + I) * NY + K; if (!seen[m] && ok(I, J, K)) { seen[m] = 1; q.push(m); } } } return false;
}
/** every turn between two canals and every sharp or narrow stretch inside one */
export function bends(N) {
  const out = []; N.nodes.forEach((_, id) => { const E = N.edges.filter((e) => nav.passable(e) && (e.a === id || e.b === id) && e.len > 9), g = (e) => { const d = Math.min(12, e.len * .8), s = N.at(e, e.a === id ? d : e.len - d); return [s.x, s.z, s.w]; }; for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) { const A = g(E[i]), B = g(E[j]); if (Math.min(A[2], B[2]) < 4.5) out.push({ name: [...new Set([E[i].name, E[j].name])].join(' / '), a: A, b: B, m: N.nodes[id] }); } });
  for (const e of N.edges) if (nav.passable(e)) for (let s = 12; s < e.len - 12; s += 3) { const a = N.at(e, s - 11), m = N.at(e, s), b = N.at(e, s + 11), t = Math.atan2(m.x - a.x, m.z - a.z) - Math.atan2(b.x - m.x, b.z - m.z); if ((Math.abs(Math.atan2(Math.sin(t), Math.cos(t))) > .6 || m.w < 1) && m.w < 4) out.push({ name: e.name, a: [a.x, a.z], b: [b.x, b.z], m: [m.x, m.z] }); } return out;
}
