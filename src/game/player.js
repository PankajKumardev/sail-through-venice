// Rowing physics for the gondola. No rendering dependencies, so the navigation tests drive exactly this code.
import { swellCPU } from '../render/water.js';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** outline of the hull, [starboard, aft] */
const HULL = [[0, -5.35], [0, 5.3]]; for (let i = 0; i < 14; i++) { const z = -4.75 + i * .73, b = .71 * Math.sqrt(Math.max(0, 1 - Math.abs(z / 5.45) ** 2.4)); HULL.push([b, z], [-b, z]); }
const INERTIA = 9.2, STEP = 1 / 120;
export class Player {
  constructor(world) { this.world = world; this.length = 10.8; this.beam = 1.42; this.draft = .2; this.x = 0; this.z = 0; this.yaw = 0; this.input = { thrust: 0, steer: 0, boost: false }; this.on = { stroke: () => {}, bump: () => {} }; this.boats = []; this.probe = null; this.t = 0; this.place(0, 0, 0); }
  place(x, z, yaw) { Object.assign(this, { x, z, yaw, vx: 0, vz: 0, w: 0, phase: Math.PI, power: 0, steer: 0, y: 0, vy: 0, pitch: 0, vp: 0, roll: 0, vr: 0, duck: 0, acc: 0, hits: 0, jam: 0, wedge: 0, slip: null, contact: 0, turned: 0 }); return this; }
  get fwd() { return [-Math.sin(this.yaw), -Math.cos(this.yaw)]; }
  get speed() { const [a, b] = this.fwd; return this.vx * a + this.vz * b; }
  /** boat space -> world */
  at(x, z) { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); return [this.x + x * c + z * s, this.z - x * s + z * c]; }
  update(dt, time) { this.acc = Math.min(this.acc + dt, .1); while (this.acc >= STEP) { this.acc -= STEP; this.step(STEP); } this.float(Math.min(dt, .05), time); }
  step(h) {
    const I = this.input, th = clamp(I.thrust, -1, 1), st = clamp(I.steer, -1, 1), E = 1 - Math.exp(-h * 4.5), W = this.world; this.power += (Math.abs(th) * (I.boost ? 1 : .78) - this.power) * E; this.steer += (st - this.steer) * E;
    // the stroke: drive while the blade bites (sin > 0), feather on the return
    const rowing = Math.max(this.power, Math.abs(this.steer) * .55), old = this.phase; if (rowing > .04) this.phase += h * Math.PI * 2 * mix(.40, I.boost ? .62 : .50, rowing); else { const r = Math.ceil(this.phase / Math.PI) | 0, home = (r % 2 ? r : r + 1) * Math.PI; if (this.phase < home - .02) this.phase += Math.min(home - this.phase, h * 1.8); }
    const T = Math.PI * 2; if (Math.floor(old / T) !== Math.floor(this.phase / T) && rowing > .12) this.on.stroke(clamp(rowing * (I.boost ? 1 : .75), 0, 1)); const bite = Math.max(0, Math.sin(this.phase));
    const [fx, fz] = this.fwd, rx = -fz, rz = fx, cur = W.flowAt(this.x, this.z), cx = cur[0] * .2, cz = cur[1] * .2; let u = (this.vx - cx) * fx + (this.vz - cz) * fz, s = (this.vx - cx) * rx + (this.vz - cz) * rz;
    const F = th >= 0 ? th * (I.boost ? 1.95 : .92) * (.35 + 1.3 * bite) : th * .55 * (.5 + bite); u += (F - .10 * u - .072 * u * Math.abs(u)) * h; s -= (1.15 * s + 1.3 * s * Math.abs(s)) * h; this.vx = cx + fx * u + rx * s; this.vz = cz + fz * u + rz * s;
    // steering is leverage of the oar plus the bite of the hull; positive steer = starboard = yaw falls
    this.w += (-this.steer * (.58 + .13 * Math.min(4, Math.abs(u))) + (th > 0 ? .022 * Math.sin(this.phase) * this.power : 0) - 1.62 * this.w - .5 * this.w * Math.abs(this.w)) * h; this.yaw += this.w * h; this.x += this.vx * h; this.z += this.vz * h; this.contact = Math.max(0, this.contact - h * 2); if (this.slip) this.ease(h); else { this.push(h); this.walls(); } if (this.boats.length) this.fend();
    const L = 1262; if (Math.abs(this.x) > L || Math.abs(this.z) > L) { this.x = clamp(this.x, -L, L); this.z = clamp(this.z, -L, L); this.vx *= .9; this.vz *= .9; }
  }
  /** wedged against a wall, a gondolier sets a foot to the stones and swings the boat back along the canal */
  push(h) {
    const I = this.input, on = this.guide && this.contact > .2 && (Math.abs(I.thrust) + Math.abs(I.steer) > .1); this.jam = on && Math.hypot(this.vx, this.vz) < .45 ? Math.min(1, (this.jam || 0) + h * .8) : Math.max(0, (this.jam || 0) - h * .7); this.wedge = this.jam > .95 && Math.hypot(this.vx, this.vz) < .25 ? (this.wedge || 0) + h : Math.max(0, (this.wedge || 0) - h * .5); if (this.wedge > 5) { const q = this.berth(); this.wedge = 0; if (q) { this.heave(q); return; } } if (!(this.jam > .05)) return; this.look = (this.look || 0) - h; if (this.look <= 0) { this.look = .2; this.axis = this.guide(this.x, this.z); } const A = this.axis; if (!A) return;
    let d = A.yaw - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) > Math.PI / 2) d -= Math.sign(d) * Math.PI; if (this.jam > .9 && Math.abs(d) > .05 && !this.turned) this.turned = 1; const k = this.jam; this.w += (clamp(d * 3, -1.1, 1.1) - this.w * 1.2) * k * h; const cx = A.x - this.x, cz = A.z - this.z, l = Math.hypot(cx, cz); if (l > .15) { const f = Math.min(l, 1) * .55 * k * h / l; this.vx += cx * f; this.vz += cz * f; }
  }
  open(x, z, yaw, m = .06) { const c = Math.cos(yaw), s = Math.sin(yaw); for (const [a, b] of HULL) if (this.world.navAt(x + a * c + b * s, z - a * s + b * c) < m) return false; return true; }
  /** heave the boat bodily to a clear berth: the last resort after several seconds of honest effort */
  heave(q) { this.slip = { ...q, t: 0 }; this.wedge = 0; }
  berth() { let best = null, bd = 1e9; for (let ds = -24; ds <= 24; ds += 1.5) { const a = this.guide(this.x, this.z, ds); if (!a) return null; let d = a.yaw - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) > Math.PI / 2) d -= Math.sign(d) * Math.PI; const l = Math.hypot(a.x - this.x, a.z - this.z) + Math.abs(d) * 3; if (l < bd && this.open(a.x, a.z, this.yaw + d)) { bd = l; best = { x: a.x, z: a.z, yaw: this.yaw + d }; } } return best; }
  ease(h) { const q = this.slip, dx = q.x - this.x, dz = q.z - this.z, l = Math.hypot(dx, dz); let d = q.yaw - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); q.t += h; this.power = this.steer = 0; if (l < .2 && Math.abs(d) < .05 || q.t > 20) { if (q.t > 20) Object.assign(this, { x: q.x, z: q.z, yaw: q.yaw }); this.slip = null; return; } const v = Math.min(1.1, l * 1.2 + .06) * Math.min(1, q.t * 2) / (l || 1), k = 1 - Math.exp(-h * 5); this.vx += (dx * v - this.vx) * k; this.vz += (dz * v - this.vz) * k; this.w += (clamp(d * 1.6, -.5, .5) - this.w) * k; }
  impulse(px, pz, nx, nz, pen, vx = 0, vz = 0, bounce = .18) {
    const ox = px - this.x, oz = pz - this.z, k = 1 - Math.min(.6, pen); this.x += nx * pen * .55; this.z += nz * pen * .55; const tq = oz * nx - ox * nz; this.yaw += clamp(tq * pen * .02, -.01, .01) * k; // rotation.y grows from +x toward -z
    const wx = this.vx + this.w * oz - vx, wz = this.vz - this.w * ox - vz, vn = wx * nx + wz * nz; if (vn >= 0) return 0; const j = -(1 + bounce) * vn / (1 + tq * tq / INERTIA); this.vx += nx * j; this.vz += nz * j; this.w += tq * j / INERTIA; const tx = -nz, tz = nx, vt = wx * tx + wz * tz, fr = clamp(-vt * .06, -j * .25, j * .25); this.vx += tx * fr; this.vz += tz * fr; return -vn;
  }
  walls() { const W = this.world; if (W.navAt(this.x, this.z) > 5.6) return; let hit = 0; for (const [a, b] of HULL) { const [px, pz] = this.at(a, b), d = W.navAt(px, pz); if (d < .04) { const [nx, nz] = W.navGrad(px, pz); hit = Math.max(hit, this.impulse(px, pz, nx, nz, .04 - d)); } } if (hit) { if (hit > .14 && this.contact < .2) { this.on.bump(clamp(hit / 2.2, 0, 1)); this.hits++; } this.contact = 1; } }
  /** capsule against capsule */
  fend() { for (const o of this.boats) { const R = (this.length + o.length) / 2; if ((o.x - this.x) ** 2 + (o.z - this.z) ** 2 > R * R) continue; const n1 = 9, n2 = Math.max(3, Math.ceil(o.length / o.beam) + 1), r2 = o.beam / 2, h1 = this.length / 2 - .5, h2 = o.length / 2 - r2, s = Math.sin(o.yaw), c = Math.cos(o.yaw); let best = null, bd = 1e9; for (let i = 0; i < n1; i++) { const t = mix(-h1, h1, i / (n1 - 1)), [ax, az] = this.at(0, t), ra = .71 * (1 - .55 * (t / h1) ** 4); for (let j = 0; j < n2; j++) { const q = mix(-h2, h2, j / (n2 - 1)), bx = o.x + q * s, bz = o.z + q * c, d = Math.hypot(ax - bx, az - bz) - ra - r2; if (d < bd) { bd = d; best = [ax, az, bx, bz]; } } } if (bd < 0) { const [ax, az, bx, bz] = best, l = Math.hypot(ax - bx, az - bz) || 1, nx = (ax - bx) / l, nz = (az - bz) / l, v = this.impulse(ax, az, nx, nz, Math.min(.4, -bd), o.vx || 0, o.vz || 0, .1); if (v > .14 && this.contact < .2) { this.on.bump(clamp(v / 2.5, 0, 1)); this.hits++; } if (v) this.contact = 1; o.touched = 1; } } }
  /** buoyancy: four floats on the swell and the live wave field, sprung and damped */
  float(dt, time) {
    const W = this.world, P = [[0, -4.6], [0, 4.4], [-.7, 0], [.7, 0]], H = P.map(([a, b], i) => { const [x, z] = this.at(a, b), d = W.shoreAt(x, z); return swellCPU(x, z, d > 12 ? 60 : d * 2.2, time, this.chop ?? .06) + (this.probe ? clamp(this.probe[i * 4], -.22, .22) : 0); });
    const ty = (H[0] + H[1] + H[2] + H[3]) / 4, tp = Math.atan((H[0] - H[1]) / 9) * .8, u = this.speed, bite = Math.max(0, Math.sin(this.phase)) * this.power, tr = Math.atan((H[3] - H[2]) / 1.4) * .5 + clamp(this.w * u * .055, -.09, .09) - bite * .014 + this.steer * .008;
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; for (let i = 0; i < n; i++) { this.vy += ((ty - this.y) * 60 - this.vy * 5) * h; this.y += this.vy * h; this.vp += ((tp + bite * .0035 + (this.power * .004) - this.pitch) * 26 - this.vp * 3.4) * h; this.pitch += this.vp * h; this.vr += ((tr - this.roll) * 17 - this.vr * 2.1) * h; this.roll += this.vr * h; }
    let c = 9; for (let k = -1.5; k <= 5; k += .8) c = Math.min(c, W.clearance(...this.at(0, 3.1 - k * Math.sign(u || 1)))); const want = smooth(3.05, 2.45, c); this.duck += (want - this.duck) * (1 - Math.exp(-dt * 4)); this.clear = c;
  }
  probes() { return [this.at(0, -6), this.at(0, 5.9), this.at(-1.5, 0), this.at(1.5, 0)]; }
  wake() { return (this._wake = Object.assign(this._wake || {}, { x: this.x, z: this.z, yaw: this.yaw, len: this.length, beam: 1.3, draft: .10, speed: Math.hypot(this.vx, this.vz) })); }
}
/** Follows a polyline with the ordinary controls: used by click-to-row, the tour and the tests. */
export class Autopilot {
  constructor(player) { this.p = player; this.route = null; }
  follow(pts, { speed = 2.3, loop = false } = {}) { this.route = pts; this.i = 0; this.speed = speed; this.loop = loop; this.stuck = 0; this.back = 0; this.siar = false; this.done = false; this.recoveries = 0; this.heaves = 0; this.held = 0; this.far = 0; let b = 1e9; pts.forEach((q, i) => { const d = Math.hypot(q[0] - this.p.x, q[1] - this.p.z); if (d < b - .5 && i < 60) { b = d; this.i = i; } }); return this; }
  stop() { this.route = null; this.p.input = { thrust: 0, steer: 0, boost: false }; }
  get left() { return this.route ? Math.max(0, (this.route.length - 1 - this.i) * 2.5) : 0; }
  update(dt) {
    const p = this.p, R = this.route; if (!R) return; if (p.slip) return; const u = p.speed; if (this.i > this.far + 2) { this.far = this.i; this.held = 0; } else if ((this.held += dt) > 24) { this.held = 0; for (let k = this.i + 1; k < R.length - 1; k++) { const y = Math.atan2(-(R[k + 1][0] - R[k - 1][0]), -(R[k + 1][1] - R[k - 1][1])); if (p.open(...R[k], y)) { p.heave({ x: R[k][0], z: R[k][1], yaw: y }); this.heaves++; this.far = k; return; } if (k > this.i + 14) break; } } while (this.i < R.length - 1) { const a = R[this.i], b = R[this.i + 1]; if ((b[0] - a[0]) * (p.x - a[0]) + (b[1] - a[1]) * (p.z - a[1]) > .5 * ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2)) this.i++; else break; }
    const e = R.at(-1), left = Math.hypot(e[0] - p.x, e[1] - p.z); if (this.i >= R.length - 3 && left < 5 || left < 8 && this.held > 5) { this.done = true; this.stop(); return; }
    // the bow is five metres ahead, so aim past it; the bend ahead sets the pace
    const look = clamp(5.2 + u * 1.3, 5.2, 9), aim = (d) => { let i = this.i, l = d; while (i < R.length - 1) { const s = Math.hypot(R[i + 1][0] - R[i][0], R[i + 1][1] - R[i][1]); if (s > l) return [R[i][0] + (R[i + 1][0] - R[i][0]) * l / s, R[i][1] + (R[i + 1][1] - R[i][1]) * l / s]; l -= s; i++; } return R.at(-1); }, dir = (q) => { let a = Math.atan2(-(q[0] - p.x), -(q[1] - p.z)) - p.yaw; return Math.atan2(Math.sin(a), Math.cos(a)); };
    const q0 = aim(look), room = p.world.navAt(p.x, p.z); let err = dir(q0); // no room to swing eleven metres of boat: go stern first, as gondoliers do
    if (this.siar ? Math.abs(err) < 1.1 || room > 5.9 : Math.abs(err) > 1.95 && room < 5.5) { this.siar = !this.siar; this.stuck = 0; } if (this.siar) { const q = aim(5.5), es = Math.atan2(q[0] - p.x, q[1] - p.z) - p.yaw, e2 = Math.atan2(Math.sin(es), Math.cos(es)); this.stuck = Math.hypot(p.vx, p.vz) < .1 ? this.stuck + dt : 0; if (this.back > 0) this.back -= dt; else if (this.stuck > 3.5) { this.back = 2; this.stuck = 0; this.recoveries++; } p.input = this.back > 0 ? { thrust: .7, steer: clamp(-e2, -1, 1), boost: false } : { thrust: -1 + Math.min(.6, Math.abs(e2)), steer: clamp(-e2 * 2.2 + p.w * 1.5, -1, 1), boost: false }; return; }
    const far = Math.abs(dir(aim(look + 7))), tight = Math.max(Math.abs(err), far * .75), v = Math.min(this.speed, mix(this.speed, .75, smooth(.25, 1.0, tight)), left < 14 ? .5 + left * .12 : 9);
    let steer = clamp(-err * 2.4 + p.w * 1.5, -1, 1), thrust = clamp((v - u) * 1.6 + v * .33, -.6, 1); if (Math.abs(err) > 1.9) thrust = Math.min(thrust, u > .4 ? -.4 : 0);
    if (this.back > 0) { this.back -= dt; thrust = -1; steer = clamp(-err * 1.6, -1, 1); } else { this.stuck = Math.hypot(p.vx, p.vz) < .16 ? this.stuck + dt : Math.max(0, this.stuck - dt * 2); if (this.stuck > 3.5 && Math.abs(err) < 1.9 || this.stuck > 7) { this.back = 2.6; this.stuck = 0; this.recoveries++; } }
    p.input = { thrust, steer, boost: this.speed > 2.6 && thrust > .8 };
  }
}
