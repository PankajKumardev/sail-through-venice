// Other boats: they keep right, slow for one another, call at the vaporetto stops and stir the same water you do.
import { passable } from './nav.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const TYPES = {
  gondola: { length: 10.8, beam: 1.42, draft: .10, max: [1.25, 1.7], ok: (e) => passable(e) && e.width > .95, lane: .55 },
  topa: { length: 7.8, beam: 1.95, draft: .15, max: [1.9, 2.5], ok: (e) => e.clear > 2.05 && e.width > 1.5, lane: .42 },
  taxi: { length: 9.3, beam: 2.28, draft: .22, max: [2.9, 3.9], ok: (e) => e.clear > 2.3 && e.width > 2.6, lane: .30 },
  vaporetto: { length: 23.6, beam: 4.25, draft: .42, max: [2.9, 3.3], ok: (e) => /^Canal Grande$|San Marco|Giudecca/.test(e.name) && e.width > 6 && e.clear > 4.2, lane: .20 },
};
export class Traffic {
  constructor(world, graph, { counts = { gondola: 9, topa: 5, taxi: 4, vaporetto: 3 }, make = null, seed = 7 } = {}) {
    this.world = world; this.g = graph; this.time = 0; this.boats = []; this.r = mulberry(seed); this.near = 34; this.far = 250; this.edgesFor = {}; let id = 0;
    for (const t in counts) { const T = TYPES[t], L = graph.edges.filter((e) => T.ok(e) && e.len > 12); this.edgesFor[t] = L; const set = new Set(L); for (let i = 0; i < counts[t]; i++) { const m = make ? make(t, i) : null; this.boats.push({ id: id++, type: t, T, length: T.length, beam: T.beam, draft: T.draft, model: m, set, live: false, x: 0, z: 0, yaw: 0, vx: 0, vz: 0, v: 0, max: T.max[0] + (T.max[1] - T.max[0]) * this.r(), seed: this.r(), y: 0, roll: 0, pitch: 0, phase: this.r() * 6, wait: 0, retry: 0 }); if (m) m.group.visible = false; } }
    this.docks = world.data.stops.filter((s) => s[0]).map((s) => ({ x: s[1], z: s[2], w: s[4] })).map((s) => ({ ...s, n: graph.nearest(s.x, s.z, (e) => TYPES.vaporetto.ok(e)) })).filter((s) => s.n && s.n.d < 45);
  }
  /** position on the lane at arc length s of the current leg, looking into the next one */
  lane(b, s) {
    let e = b.e, dir = b.dir, q = s; if (q > e.len) { if (b.next) { q -= e.len; dir = b.next.dir; e = b.next.e; } else q = e.len; } else if (q < 0) { if (b.prev) { q += b.prev.e.len; dir = b.prev.dir; e = b.prev.e; } else q = 0; }
    const S = (v) => (dir > 0 ? v : e.len - v), a = this.g.at(e, S(q)), p0 = this.g.at(e, S(clamp(q - 1.5, 0, e.len))), p1 = this.g.at(e, S(clamp(q + 1.5, 0, e.len))), l = Math.hypot(p1.x - p0.x, p1.z - p0.z) || 1, tx = (p1.x - p0.x) / l, tz = (p1.z - p0.z) / l;
    let off = a.c < 30 ? .12 : clamp(a.w - b.beam / 2 - .45, 0, a.w * b.T.lane + 1); off *= smooth(-1, 12, Math.min(q, e.len - q) + (e.len < 30 ? 6 : 0)) * .85 + .15; // starboard side of travel is (-tz, tx)
    if (b.type === 'vaporetto') for (const d of this.docks) { if (d.n.e !== e) continue; const ds = Math.abs(S(d.n.s) - q); if (ds > 62) continue; const side = -(d.x - a.x) * tz + (d.z - a.z) * tx, want = Math.sign(side) * Math.min(Math.max(0, a.w - b.beam / 2 - .3), Math.max(0, Math.abs(side) - d.w / 2 - b.beam / 2 - .5)); if (side < 0 && b.id % 2) continue; const k = smooth(62, 14, ds); off = off * (1 - k) + want * k; if (ds < 3) b.atDock = d; }
    return { x: a.x - tz * off, z: a.z + tx * off, w: a.w, c: a.c, tx, tz };
  }
  choose(b, node, from) { const L = this.g.adj[node].filter((e) => e !== from && b.set.has(e)); if (!L.length) return null; const e = L[Math.floor(this.r() * L.length)]; return { e, dir: e.a === node ? 1 : -1 }; }
  spawn(b, focus, visible) {
    const R = this.reach(b), G = this.g.grid; for (let k = 0; k < 26; k++) { const a = this.r() * 6.283, rad = R * Math.sqrt(this.r()), cell = G.get(Math.floor((focus.x + Math.cos(a) * rad) / 40) + "," + Math.floor((focus.z + Math.sin(a) * rad) / 40)); if (!cell) continue; const [e, i] = cell[Math.floor(this.r() * cell.length)]; if (!b.set.has(e) || (e.width < 4 && this.r() < .45)) continue; const s = e.s[i], p = this.g.at(e, s), d = Math.hypot(p.x - focus.x, p.z - focus.z); if (d > this.reach(b) * .94 || d < this.near + b.length || (d < this.reach(b) * .8 && visible && visible(p.x, p.z) && !this.fresh)) continue; if (this.boats.some((o) => o !== b && o.live && Math.hypot(o.x - p.x, o.z - p.z) < (o.length + b.length) / 2 + 6)) continue;
      Object.assign(b, { e, dir: this.r() < .5 ? 1 : -1, live: true, stuck: 0, wait: 0, off: null, prev: null, lastDock: null, atDock: null }); b.s = b.dir > 0 ? s : e.len - s; b.v = b.max * .8; b.next = this.choose(b, b.dir > 0 ? e.b : e.a, e); const q = this.lane(b, b.s); b.x = q.x; b.z = q.z; b.yaw = Math.atan2(-q.tx, -q.tz); b._w = null; if (this.clash(b, 3)) { b.live = false; continue; } return true; }
    return false;
  }
  reach(b) { return b.type === 'vaporetto' ? 420 : this.far; }
  /** repopulate around a new place at once, in plain sight */
  scatter(f) { this.fresh = true; for (const b of this.boats) { b.live = false; if (b.model) b.model.group.visible = false; this.spawn(b, f, null); } this.fresh = false; }
  clash(b, m) { return this.others.some((o) => Math.hypot(o.x - b.x, o.z - b.z) < (o.length + b.length) / 2 + m); }
  update(dt, focus, { player = null, visible = null, y = null } = {}) {
    this.time += dt; this.others = player ? [player] : [];
    for (const b of this.boats) {
      if (!b.live) { b.retry -= dt; if (b.retry <= 0) { b.retry = .4 + this.r(); this.spawn(b, focus, visible); } if (!b.live) continue; }
      const D = Math.hypot(b.x - focus.x, b.z - focus.z); if (D > this.reach(b) + 12 || (b.stuck > 14 && (D > 120 || !visible || !visible(b.x, b.z)))) { b.live = false; if (b.model) b.model.group.visible = false; continue; }
      // look down the lane for anyone in the way
      let v = b.max, block = null; const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw), see = 6 + b.v * 3.2; for (const o of [...this.boats, ...this.others]) { if (o === b || (o.live === false)) continue; const dx = o.x - b.x, dz = o.z - b.z, d = Math.hypot(dx, dz), R = (b.length + o.length) / 2; if (d > R + see) continue; const f = dx * fx + dz * fz, s = Math.abs(-dx * fz + dz * fx), al = Math.abs(Math.cos(o.yaw - b.yaw)), hw = (b.beam + o.beam * al + o.length * (1 - al)) / 2; if (f < 0 || s > hw + .35 + f * .05) continue; const cross = al < .6 && o.live && o.id > b.id && d > R * .55; if (cross) continue; const gap = f - (b.length + o.length * al + o.beam * (1 - al)) / 2, along = Math.max(0, ((o.vx || 0) * fx + (o.vz || 0) * fz)); const lim = Math.max(0, along + (gap - 1.2) * .5); if (lim < v) { v = lim; block = o; } }
      const nx = this.lane(b, b.s + 9), bend = Math.abs(wrap(Math.atan2(-nx.tx, -nx.tz) - b.yaw)); v = Math.min(v, b.max * (1 - .62 * smooth(.25, 1.2, bend)) * (nx.w < 3 ? .8 : 1)); if (b.type === 'taxi' && nx.w < 6) v = Math.min(v, 1.9);
      b.atDock = null; this.lane(b, b.s); if (b.atDock && b.atDock !== b.lastDock) { b.lastDock = b.atDock; b.wait = 7 + this.r() * 6; } if (b.wait > 0) { b.wait -= dt; v = 0; } else if (b.type === 'vaporetto') for (const d of this.docks) if (d.n.e === b.e && d !== b.lastDock) { const ds = (b.dir > 0 ? d.n.s : b.e.len - d.n.s) - b.s; if (ds > -1 && ds < 34) v = Math.min(v, .35 + ds * .095); }
      b.v += clamp(v - b.v, -dt * 1.3, dt * (b.type === 'vaporetto' ? .28 : .5)); b.v = Math.max(0, b.v); b.stuck = b.v < .12 && b.wait <= 0 ? b.stuck + dt : 0; b.s += b.v * dt; if (block && block === this.others[0] && b.stuck > 5) b.nudge = 1;
      while (b.s > b.e.len) { b.s -= b.e.len; b.prev = { e: b.e, dir: b.dir }; if (!b.next) { b.live = false; break; } b.e = b.next.e; b.dir = b.next.dir; b.next = this.choose(b, b.dir > 0 ? b.e.b : b.e.a, b.e); } if (!b.live) { if (b.model) b.model.group.visible = false; continue; }
      const h = b.length * .36, p = this.lane(b, b.s + h), q = this.lane(b, b.s - h), tx = (p.x + q.x) / 2, tz = (p.z + q.z) / 2, yaw = Math.atan2(-(p.x - q.x), -(p.z - q.z)), k = 1 - Math.exp(-dt * 2.2), ox = b.x, oz = b.z, oy = b.yaw; b.x += fx * b.v * dt; b.z += fz * b.v * dt; b.x += (tx - b.x) * k; b.z += (tz - b.z) * k; b.yaw += wrap(yaw - b.yaw) * k; b.vx = (b.x - ox) / dt; b.vz = (b.z - oz) / dt; const w = (b.yaw - oy) / dt;
      if (b.type === 'gondola') b.phase += dt * Math.PI * 2 * (.18 + .22 * clamp(b.v / 1.5, 0, 1)); const t = this.time, Y = y ? y(b.x, b.z) : 0; b.y += (Y - b.y) * Math.min(1, dt * 6); b.roll += (Math.sin(t * 1.1 + b.seed * 40) * .012 + clamp(w * b.v * (b.type === 'taxi' ? .10 : .05), -.08, .08) - b.roll) * Math.min(1, dt * 3); b.pitch = Math.sin(t * .9 + b.seed * 20) * .005 + (b.type === 'taxi' ? smooth(1.5, 4, b.v) * .035 : 0);
      if (b.model) { const m = b.model; m.group.visible = true; m.group.position.set(b.x, b.y, b.z); m.group.rotation.set(b.pitch, b.yaw, b.roll, 'YXZ'); if (D < 170 && b.type === 'gondola') m.update(t, dt, { row: b.phase, power: clamp(b.v / b.max, .15, 1) * .8, steer: clamp(-w * 1.6, -1, 1), duck: smooth(3.05, 2.45, Math.min(p.c, q.c, this.lane(b, b.s - 6).c)), heel: b.roll }); }
    }
  }
  wakes(out, f) { for (const b of this.boats) if (b.live && Math.hypot(b.x - f.x, b.z - f.z) < 95) { const w = b._w0 || (b._w0 = {}); if (!b._w) w._w = null; b._w = b._w || {}; out.push(Object.assign(w, { x: b.x, z: b.z, yaw: b.yaw, len: b.length, beam: b.beam, draft: b.draft, speed: b.v })); } return out; }
  engines() { return this.boats.filter((b) => b.live && b.type !== 'gondola').map((b) => ({ x: b.x, z: b.z, type: b.type })); }
}
export function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
