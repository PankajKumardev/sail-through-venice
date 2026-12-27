// The cinematic tour: the gondola rows itself through a day in the city while a small film crew decides where to stand.
import * as THREE from 'three';
import { mulberry } from './traffic.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), mix = (a, b, t) => a + (b - a) * t, soft = (t) => t * t * (3 - 2 * t);
/** boat-space camera moves: from -> to, looking from -> to. Bow is -z. */
const MOVES = [
  { n: 'stern', a: [1.8, 2.5, 11], b: [-1.2, 3.3, 13.5], la: [0, 1.7, -14], lb: [0, 2.2, -16], f: 44, d: 9 },
  { n: 'bow', a: [2.6, .72, -13.5], b: [1.5, .85, -10.2], la: [0, 1.35, 0], lb: [0, 1.4, 1], f: 38, d: 8, dof: .013 },
  { n: 'beam', a: [-7.8, 1.15, -4], b: [-6.8, 1.5, 3], la: [0, 1.25, -1], lb: [0, 1.35, 1.2], f: 42, d: 7.5, dof: .010 },
  { n: 'beam2', a: [7.4, 1.3, 5], b: [7.8, 1.0, -4], la: [0, 1.3, 2], lb: [0, 1.25, -1.5], f: 42, d: 7.5, dof: .010 },
  { n: 'crane', a: [3, 2.2, 14], b: [5, 9.5, 24], la: [0, 2, -12], lb: [0, 4, -46], f: 46, d: 10 },
  { n: 'high', a: [10, 10.5, 27], b: [-4, 14, 32], la: [0, 4, -34], lb: [0, 4, -50], f: 42, d: 10 },
  { n: 'seat', a: [-.30, 1.22, .72], b: [-.30, 1.24, .60], la: [1.6, 2.6, -14], lb: [-1.2, 3.2, -14], f: 56, d: 8.5 },
  { n: 'ferro', a: [-1.5, 1.35, -1.6], b: [-1.1, 1.5, -2.2], la: [.1, 1.25, -7], lb: [.3, 1.5, -9], f: 46, d: 6.5 },
  { n: 'oar', a: [4.3, .95, -1.2], b: [4.0, 1.25, 1.0], la: [.3, 1.05, 2.9], lb: [.2, 1.3, 3.1], f: 36, d: 6.5, dof: .016 },
];
export const CHAPTERS = [
  { t: 'Bacino di San Marco', s: 'first light', a: [560, 520], b: [840, 440], hour: 6.35, w: { cover: .45 } },
  { t: 'Rio del Palazzo', s: 'beneath the Bridge of Sighs', a: [783, 345], b: [757, 60], hour: 9.2, w: { cover: .35 } },
  { t: 'Rialto', s: 'the market is waking', a: [285, -20], b: [408, -260], hour: 8.1, w: { cover: .5 } },
  { t: 'Cannaregio', s: 'where the city lives', a: [-60, -960], b: [300, -640], hour: 11.2, w: { cover: .42 } },
  { t: 'Canal Grande', s: 'past the Ca\u2019 d\u2019Oro', a: [330, -390], b: [40, -600], hour: 17.6, w: { cover: .55 } },
  { t: 'Dorsoduro', s: 'an afternoon shower', a: [-398, 720], b: [-290, 420], hour: 16.2, w: { cover: .8, over: .75, rain: .65, wet: 1 } },
  { t: 'Accademia', s: 'the long gold hour', a: [-240, 455], b: [70, 590], hour: 19.1, w: { cover: .52 } },
  { t: 'Santa Maria della Salute', s: 'the last sun', a: [150, 580], b: [420, 575], hour: 19.75, w: { cover: .6 } },
  { t: 'Punta della Dogana', s: 'blue hour', a: [600, 510], b: [200, 580], hour: 20.7, w: { cover: .4 } },
  { t: 'Rialto', s: 'when the lamps are lit', a: [420, -300], b: [300, -60], hour: 22.4, w: { cover: .25 } },
];
export class Tour {
  constructor(game) { this.g = game; this.on = false; this.i = 0; this.p = V(); this.l = V(); this.r = mulberry(21); this.yaw = 0; }
  start(i = 0) { this.on = true; this.i = i - 1; this.phase = 'out'; this.fade = this.g.fade; this.wait = 0; }
  stop() { if (!this.on) return; this.on = false; this.g.app.pipe.fin.uDofK.value = 0; this.g.pilot.stop(); this.g.rig.set('chase', 1.8); this.phase = null; }
  chapter() {
    const g = this.g, c = CHAPTERS[(this.i = (this.i + 1) % CHAPTERS.length)], r = g.nav.route(...c.a, ...c.b); const [a, b] = [r.pts[0], r.pts[Math.min(4, r.pts.length - 1)]]; g.player.place(a[0], a[1], Math.atan2(-(b[0] - a[0]), -(b[1] - a[1]))); const [fx, fz] = g.player.fwd; g.player.vx = fx * 1.6; g.player.vz = fz * 1.6; g.pilot.follow(r.pts, { speed: 2.25 }); g.weather({ cover: .5, over: 0, rain: 0, wet: 0, ...c.w }, 0); g.app.setHour(c.hour); g.clock = 0; g.app.water.reset(); g.traffic.others = [g.player]; g.traffic.scatter(g.player); this.yaw = g.player.yaw; this.time = 0; this.used = []; this.shot = null; this.cap = c; this.phase = 'load'; this.stay = Math.min(44, r.len / 2.25 - 3);
  }
  B(q, yaw, x, z, y = 0, o = V()) { const c = Math.cos(yaw), s = Math.sin(yaw); return o.set(x + q[0] * c + q[2] * s, q[1] + y * .7, z - q[0] * s + q[2] * c); }
  /** choose a move that stays out of walls and keeps the boat in sight for its whole length */
  pick() {
    const g = this.g, R = g.rig, p = g.player, L = MOVES.filter((m) => !this.used.slice(-4).includes(m.n)); for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(this.r() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } if (!this.used.length) L.sort((a, b) => (b.n === 'crane' || b.n === 'high') - (a.n === 'crane' || a.n === 'high')); const w = g.world.navAt(p.x, p.z);
    const bank = w > 4 && this.used.length && !this.used.slice(-3).includes('bank') && this.r() < .5 ? this.bank() : null; if (bank) return bank;
    const path = this.ahead(9); for (const m of L) { const ok = path.every(([x, z, yaw], i) => { const t = i / (path.length - 1), q = [0, 1, 2].map((k) => mix(m.a[k], m.b[k], t)), c = this.B(q, yaw, x, z); if (m.n === 'seat' || m.n === 'ferro') return true; if (R.solid(c.x, c.y - .3, c.z) || R.solid(c.x, c.y + .4, c.z)) return false; if (!R.sees(c, V(x, 1.5, z))) return false; const L = this.B([0, 1, 2].map((k) => mix(m.la[k], m.lb[k], t)), yaw, x, z).sub(c), h = Math.atan2(L.x, L.z), D = Math.min(12, Math.hypot(L.x, L.z)); return [-.42, -.24, .24, .42].filter((e) => !R.sees(c, V(c.x + Math.sin(h + e) * D, c.y, c.z + Math.cos(h + e) * D))).length < (c.y > 6 ? 1 : 2); }); if (ok) return { ...m, t: 0 }; }
    return { ...MOVES[6], t: 0 };
  }
  ahead(T) { const g = this.g, R = g.pilot.route, o = [[g.player.x, g.player.z, this.yaw]]; if (!R) return o; for (const s of [.25, .5, .75, 1]) { const i = Math.min(R.length - 2, g.pilot.i + Math.round(T * s * 2.2 / 2.5)), a = R[i], b = R[Math.min(R.length - 1, i + 2)]; o.push([a[0], a[1], Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])) || this.yaw]); } return o; }
  bank() { const g = this.g, R = g.pilot.route; if (!R) return null; const i = g.pilot.i + 9; if (i > R.length - 4) return null; const [x, z] = R[i], [X, Z] = R[i + 2], l = Math.hypot(X - x, Z - z) || 1, s = this.r() < .5 ? 1 : -1; for (const k of [s, -s]) for (const d of [7, 5, 3.4]) { const c = V(x - (Z - z) / l * k * d, 1.15 + this.r() * .8, z + (X - x) / l * k * d); if (g.world.navAt(c.x, c.z) < .7) continue; if (this.ahead(8).every(([a, b]) => g.rig.sees(c, V(a, 1.4, b)))) return { n: 'bank', world: c, f: 36, d: 8.5, t: 0, dof: .008 }; } return null; }
  update(dt) {
    if (!this.on) return; const g = this.g, F = g.app.pipe.fin; if (this.phase === 'out') { g.fade = Math.max(0, g.fade - dt / .9); if (g.fade <= 0) this.chapter(); return; }
    if (this.phase === 'load') { g.fade = 0; this.wait += dt; g.warm = true; if (g.app.city.nearReady(g.player, 330) && g.app.landmarks.ready(g.player, 330) || this.wait > 14) { this.wait = 0; this.phase = 'run'; g.sign(this.cap.t, this.cap.s, 5.5); } else return; }
    g.fade = Math.min(1, g.fade + dt / 1.4); this.time += dt; const p = g.player; this.yaw += Math.atan2(Math.sin(p.yaw - this.yaw), Math.cos(p.yaw - this.yaw)) * (1 - Math.exp(-dt * 1.3)); g.app.setHour(g.app.hour + dt * .0035);
    if (!this.shot || this.shot.t >= this.shot.d) { this.shot = this.pick(); this.used.push(this.shot.n); g.rig.shot = (d) => this.frame(); g.rig.set('shot', 0); this.cut = true; } this.shot.t += dt; F.uDofK.value = this.shot.dof || 0; F.uFocus.value = Math.max(2, this.p.distanceTo(this.l.set(p.x, 1.3, p.z)) - 1);
    if (this.time > this.stay || g.pilot.done || !g.pilot.route) { this.phase = 'out'; }
  }
  frame() { if (!this.shot) return { p: this.B([2, 3, 11], this.yaw, this.g.player.x, this.g.player.z, 0, this.p), l: V(this.g.player.x, 1.5, this.g.player.z), f: 45 }; const m = this.shot, p = this.g.player, t = Math.min(1, m.t / m.d), u = mix(t, soft(t), .5); if (m.world) { this.p.copy(m.world); this.l.lerp(V(p.x, 1.45, p.z), 1); return { p: this.p, l: this.l, f: mix(m.f, m.f * .86, u) }; } const q = [0, 1, 2].map((k) => mix(m.a[k], m.b[k], u)), l = [0, 1, 2].map((k) => mix(m.la[k], m.lb[k], u)); this.B(q, this.yaw, p.x, p.z, p.y, this.p); if (m.n === 'seat') this.g.rig.local(...q, this.p); const L = this.B(l, this.yaw, p.x, p.z, p.y, V()); const top = this.g.world.clearance(this.p.x, this.p.z); if (top < 40) this.p.y = Math.min(this.p.y, top - .45); return { p: this.p, l: L, f: m.f }; }
}
