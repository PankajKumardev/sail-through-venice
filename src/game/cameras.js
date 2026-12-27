// Camera rig: over-the-stern chase, the gondolier's eyes, the passenger's seat, and free cinematic shots.
import * as THREE from 'three';
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), ease = (t) => t * t * t * (t * (6 * t - 15) + 10);
export const VIEWS = ['chase', 'gondolier', 'passenger'];
export class Rig {
  constructor(camera, world, player, hero) {
    this.cam = camera; this.world = world; this.p = player; this.hero = hero; this.mode = 'chase'; this.yaw = 0; this.pitch = .15; this.look = { yaw: 0, pitch: -.02 }; this.dist = 11; this.zoom = 1; this.free = 11; this.lift = 0; this.hy = player.yaw; this.idle = 9; this.blend = 1; this.blendT = 1.5; this.from = { p: new THREE.Vector3(), q: new THREE.Quaternion(), f: 50 }; this.now = { p: new THREE.Vector3(), q: new THREE.Quaternion(), f: 50 }; this.maxY = 50; this.shot = null; this.o = new THREE.Object3D(); this.o.rotation.order = 'YXZ'; this.lk = new THREE.Matrix4(); this.up = new THREE.Vector3(0, 1, 0); this.v = new THREE.Vector3(); this.w = new THREE.Vector3(); this.e = new THREE.Euler(0, 0, 0, 'YXZ'); this.dq = new THREE.Quaternion();
  }
  set(mode, time = 1.5) { if (mode === this.mode && mode !== 'shot') return; this.from.p.copy(this.now.p); this.from.q.copy(this.now.q); this.from.f = this.now.f; this.blend = time > 0 ? 0 : 1; this.blendT = time || 1; this.mode = mode; this.look.yaw = 0; this.look.pitch = mode === 'gondolier' ? -.10 : -.02; this.yaw = 0; this.zoom = 1; this.snap = time === 0; if (time === 0) this.hy = this.p.yaw; }
  next() { this.set(VIEWS[(VIEWS.indexOf(this.mode) + 1) % VIEWS.length]); return this.mode; }
  drag(dx, dy) { this.idle = 0; if (this.mode === 'chase') { this.yaw = wrap(this.yaw - dx * .0052); this.pitch = clamp(this.pitch + dy * .0036, -.02, 1.15); } else { this.look.yaw = clamp(this.look.yaw - dx * .0034 * this.zoom, -2.75, 2.75); this.look.pitch = clamp(this.look.pitch - dy * .0030 * this.zoom, -1.1, 1.15); } }
  wheel(d) { if (this.mode === 'chase') this.dist = clamp(this.dist * Math.exp(d * .0011), 7.5, 42); else this.zoom = clamp(this.zoom * Math.exp(d * .0011), .35, 1.2); }
  /** anything a camera should not be inside */
  solid(x, y, z) { const W = this.world, s = W.shoreAt(x, z); if (y < .28) return true; if (s < .3) { const h = W.heightAt(x, z); if (y < Math.max(h > 1.5 ? h + .7 : 0, 1.45)) return true; } const c = W.clearance(x, z); return c < 40 && y > c - .3 && y < W.floorAt(x, z) + 1.25; }
  /** clear length of a ray, metres */
  ray(a, d, L, step = .6) { for (let t = step; t <= L; t += step) if (this.solid(a.x + d.x * t, a.y + d.y * t, a.z + d.z * t)) return Math.max(0, t - step); return L; }
  sees(a, b) { this.w.subVectors(b, a); const L = this.w.length(); this.w.divideScalar(L); return this.ray(a, this.w, L - 1.2, .8) >= L - 2; }
  local(x, y, z, out = new THREE.Vector3()) { return this.hero.group.localToWorld(out.set(x, y, z)); }
  update(dt) {
    const p = this.p, n = this.now, k = (r) => (this.snap ? 1 : 1 - Math.exp(-dt * r)); this.idle += dt; this.hy += wrap(p.yaw - this.hy) * k(1.7); this.blend = Math.min(1, this.blend + dt / this.blendT);
    if (this.mode === 'chase') this.chase(dt, k); else if (this.mode === 'shot' && this.shot) { const s = this.shot(dt, n); if (s) { this.lk.lookAt(s.p, s.l, this.up); n.p.copy(s.p); n.q.setFromRotationMatrix(this.lk); if (s.roll) n.q.multiply(this.dq.setFromAxisAngle(this.v.set(0, 0, 1), s.roll)); n.f = s.f; } }
    else { const g = this.mode === 'gondolier', E = this.hero.eye[g ? 'gondolier' : 'passenger']; if (this.idle > 5 && Math.abs(p.speed) > .6) { this.look.yaw *= Math.exp(-dt * .5); } this.local(E.x, E.y - (g ? p.duck * .62 : 0), E.z - (g ? .10 + p.duck * .35 : 0), n.p); this.e.set(p.pitch * .6 + this.look.pitch, p.yaw + this.look.yaw, p.roll * .45); n.q.setFromEuler(this.e); n.f = (g ? 62 : 58) * this.zoom; }
    if (this.cam.aspect < 1) n.f = Math.min(88, n.f * 1.35); const c = this.cam, b = ease(this.blend); if (b < 1) { c.position.lerpVectors(this.from.p, n.p, b); const arc = Math.sin(b * Math.PI) * Math.min(2.2, this.from.p.distanceTo(n.p) * .12); c.position.y += arc * (this.world.clearance(c.position.x, c.position.z) < 40 ? 0 : 1); c.quaternion.slerpQuaternions(this.from.q, n.q, b); c.fov = this.from.f + (n.f - this.from.f) * b; } else { c.position.copy(n.p); c.quaternion.copy(n.q); c.fov = n.f; }
    c.updateProjectionMatrix(); c.updateMatrixWorld(); this.snap = false;
    this.inside = this.mode === 'gondolier' && this.blend > .72;
  }
  chase(dt, k) {
    const p = this.p, n = this.now, W = this.world, sp = p.speed; if (this.idle > 3.5 && Math.abs(sp) > .5) { this.yaw *= Math.exp(-dt * .9); this.pitch += (.15 - this.pitch) * (1 - Math.exp(-dt * .5)); }
    const [fx, fz] = p.fwd, T = this.v.set(p.x + fx * 1.2, 1.55 + p.y * .5, p.z + fz * 1.2), a = this.hy + this.yaw, D = this.dist + clamp(sp, 0, 5) * .35, dir = this.w; let best = 0, lift = 0, any = false;
    for (const L of [0, .18, .38, .62, .9]) { const q = Math.min(1.35, this.pitch + L); dir.set(Math.sin(a) * Math.cos(q), Math.sin(q), Math.cos(a) * Math.cos(q)); const f = this.ray(T, dir, D + .8); if (f > best + 1.2) { best = f; lift = L; } if (f >= Math.min(D, 8.2)) { any = true; break; } }
    this.lift += (lift - this.lift) * k(lift > this.lift ? 3.2 : 1.1); const want = clamp(best - .5, 3.6, D); this.free += (want - this.free) * k(want < this.free ? 9 : 1.6); const q = Math.min(1.35, this.pitch + this.lift); n.p.set(T.x + Math.sin(a) * Math.cos(q) * this.free, T.y + Math.sin(q) * this.free, T.z + Math.cos(a) * Math.cos(q) * this.free);
    // sink to pass beneath the arches the boat has just gone under
    const hx = T.x - n.p.x, hz = T.z - n.p.z, hl = Math.hypot(hx, hz) || 1; let top = 60; for (let d = -2.4; d < 8; d += .8) { const c = W.clearance(n.p.x + hx / hl * d, n.p.z + hz / hl * d); if (c < 40) top = Math.min(top, Math.max(.75, c - .55) + Math.max(0, Math.abs(d) - 2.4) * .5); } this.maxY = top < this.maxY ? top : this.maxY + (top - this.maxY) * k(1.3); n.p.y = Math.max(.5, Math.min(n.p.y, this.maxY));
    const L = this.w.set(T.x + fx * 1.6, T.y + .35, T.z + fz * 1.6); this.lk.lookAt(n.p, L, this.up); n.q.setFromRotationMatrix(this.lk); n.f = 50 + clamp(sp - 2.4, 0, 2) * 2.5;
  }
}
