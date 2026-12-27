import * as THREE from 'three';
import { dress, toGeometry } from '../render/shaders.js';
import { C, LEAFY, LODD } from './components.js';
import CityWorker from './city-worker.js?worker';
const CH = 128, HALF = 1280;

/** One component type at one level of detail, filled from visible chunks. */
class Batch {
  constructor(scene, type, lod, geo, proxy) {
    this.cap = 64; this.n = 0; const leaf = LEAFY.has(type); this.geo = new THREE.InstancedBufferGeometry(); const mk = (src, base, opt) => { const g = base || new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'uv', 'color', 'aux']) g.setAttribute(k, src.attributes[k]); g.setIndex(src.index); const m = dress(new THREE.Mesh(g, null), { inst: true, leaf, ...opt }); m.frustumCulled = false; m.name = type + lod; scene.add(m); return m; };
    if (lod > 1) { this.rg = new THREE.InstancedBufferGeometry(); this.fa = []; }
    this.meshes = lod > 1 ? [mk(geo, this.geo, { noRefl: true, noShadow: true }), mk(geo, this.rg, { noShadow: true })] : proxy ? [mk(geo, this.geo, { noRefl: true, noShadow: true }), (this.pg = new THREE.InstancedBufferGeometry(), mk(proxy, this.pg, {}))] : [mk(geo, this.geo, { noShadow: lod > 1 })]; if (proxy || lod > 1) { this.meshes[1].userData.pass.main = null; } this.alloc(64);
  }
  alloc(n) { this.cap = n; this.f = new Float32Array(n * 8); this.c = new Uint8Array(n * 8); this.fb = new THREE.InstancedInterleavedBuffer(this.f, 8); this.cb = new THREE.InstancedInterleavedBuffer(this.c, 8); this.fb.setUsage(THREE.DynamicDrawUsage); this.cb.setUsage(THREE.DynamicDrawUsage); for (const g of [this.geo, this.pg, this.rg]) if (g) { g.dispose(); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(this.fb, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(this.fb, 4, 4)); g.setAttribute('iC', new THREE.InterleavedBufferAttribute(this.cb, 4, 0, true)); g.setAttribute('iD', new THREE.InterleavedBufferAttribute(this.cb, 4, 4, true)); } }
  begin() { this.n = 0; if (this.fa) this.fa.length = 0; }
  /** beyond the mirror's range: drawn, but not reflected */
  later(a, c, i) { this.fa.push(a, c, i); }
  push(a, c, i) { if (this.n >= this.cap) { const f = this.f, q = this.c; this.alloc(this.cap * 2); this.f.set(f); this.c.set(q); } const o = this.n++ * 8, s = i * 8; for (let k = 0; k < 8; k++) { this.f[o + k] = a[s + k]; this.c[o + k] = c[s + k]; } }
  end() { const near = this.n; if (this.fa) { const f = this.fa; for (let k = 0; k < f.length; k += 3) this.push(f[k], f[k + 1], f[k + 2]); this.rg.instanceCount = near; } for (const g of [this.geo, this.pg]) if (g) g.instanceCount = this.n; for (const m of this.meshes) m.visible = this.n > 0; if (this.fa) this.meshes[1].visible = near > 0; if (this.n) { this.fb.clearUpdateRanges(); this.fb.addUpdateRange(0, this.n * 8); this.cb.clearUpdateRanges(); this.cb.addUpdateRange(0, this.n * 8); this.fb.needsUpdate = this.cb.needsUpdate = true; } }
}
const FACING = /^(w_|sh_|bay_|bar$|balc_|balu|door|gate|patera|modillion|flowers|ivy|lamp_wall|col_end|awning)/, MIRROR = 230 * 230;
export class City {
  constructor(scene, base, { workers = 3, exclude = [], radius = 900 } = {}) {
    this.scene = scene; this.chunks = new Map(); this.types = {}; this.radius = radius; this.pending = new Set(); this.group = new THREE.Group(); this.igroup = new THREE.Group(); scene.add(this.group, this.igroup); this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.last = new THREE.Vector3(1e9, 0, 0); this.lastDir = new THREE.Vector3(); this.dirty = true; this.dyn = new Map(); this.wide = 1; this.lodK = 1; this.box = new THREE.Box3();
    this.pool = Array.from({ length: workers }, () => { const w = new CityWorker(); w.busy = true; w.onmessage = (e) => this.recv(w, e.data); w.onerror = (e) => console.error('worker', e.message, e.filename, e.lineno); w.postMessage({ init: true, base, exclude }); return w; });
  }
  type(t) { if (this.types[t]) return this.types[t]; const f = C[t]; if (!f) { console.error('unknown component', t); return null; } const g = [0, 1, 2].map((l) => toGeometry(f(l).pack())); return (this.types[t] = { d: LODD[t] || LODD.default, lods: [new Batch(this.igroup, t, 0, g[0], g[1]), new Batch(this.igroup, t, 1, g[1]), new Batch(this.igroup, t, 2, g[2])] }); }
  /** register an external type (boats, people) with explicit geometries */
  register(t, geos, d, leafy = false) { if (leafy) LEAFY.add(t); const g = geos.map((x) => toGeometry(x.pack ? x.pack() : x)); const G = [g[0], g[1] || g[0], g[2] || g[1] || g[0]]; this.types[t] = { d, lods: [new Batch(this.igroup, t, 0, G[0], G[1]), new Batch(this.igroup, t, 1, G[1]), new Batch(this.igroup, t, 2, G[2])] }; }
  /** per-frame instances supplied by the game (people, birds): {n, a:Float32Array, c:Uint8Array} */
  setDynamic(t, data) { this.dyn.set(t, data); }
  /** moving types are refilled every frame without touching the static city */
  dynamic(t) { this.moving ||= new Set(); this.moving.add(t); }
  recv(w, d) {
    w.busy = false; if (d.ready) { w.ready = true; return; } this.pending.delete(d.key); const [cx, cz] = d.key.split(',').map(Number); if (d.geo.index.length === 0 && !d.inst.length) { this.chunks.set(d.key, { empty: true, cx, cz }); return; }
    const geo = toGeometry(d.geo), m = dress(new THREE.Mesh(geo, null), {}); geo.computeBoundingBox(); geo.computeBoundingSphere(); m.matrixAutoUpdate = false; this.group.add(m); const box = geo.boundingBox.clone(); box.max.y = Math.max(box.max.y, d.h); box.expandByScalar(3);
    for (const e of d.inst) if (FACING.test(e[0])) { const a = e[1], n = a.length / 8, f = new Float32Array(n * 2); for (let i = 0; i < n; i++) { f[i * 2] = Math.sin(a[i * 8 + 3]); f[i * 2 + 1] = Math.cos(a[i * 8 + 3]); } e[3] = f; }
    this.chunks.set(d.key, { mesh: m, inst: d.inst, box, cx, cz, x: -HALF + (cx + .5) * CH, z: -HALF + (cz + .5) * CH }); this.dirty = true;
  }
  /** request chunks nearest first */
  stream(p, all = false) {
    const free = this.pool.filter((w) => w.ready && !w.busy); if (!free.length) return; const L = [], R = all ? 9999 : this.radius; for (let z = 0; z < 20; z++) for (let x = 0; x < 20; x++) { const k = x + ',' + z; if (this.chunks.has(k) || this.pending.has(k)) continue; const d = Math.hypot(-HALF + (x + .5) * CH - p.x, -HALF + (z + .5) * CH - p.z); if (d < R) L.push([d, k]); } L.sort((a, b) => a[0] - b[0]); for (const w of free) { const q = L.shift(); if (!q) break; w.busy = true; this.pending.add(q[1]); w.postMessage({ key: q[1] }); }
    if (!all) for (const [k, c] of this.chunks) { const d = Math.hypot((c.x ?? -HALF + (c.cx + .5) * CH) - p.x, (c.z ?? -HALF + (c.cz + .5) * CH) - p.z); if (d > R + 260) { if (c.mesh) { this.group.remove(c.mesh); c.mesh.geometry.dispose(); } this.chunks.delete(k); this.dirty = true; } }
  }
  get loaded() { return this.pending.size === 0; }
  nearReady(p, r) { for (let z = 0; z < 20; z++) for (let x = 0; x < 20; x++) if (Math.hypot(-HALF + (x + .5) * CH - p.x, -HALF + (z + .5) * CH - p.z) < r && !this.chunks.has(x + ',' + z)) return false; return true; }
  update(camera, force = false) {
    const p = camera.position, d = camera.getWorldDirection(new THREE.Vector3()), M = this.moving, zoom = Math.tan(.39) / Math.tan(camera.fov * .00873) * this.lodK; this.stream(p); camera.updateMatrixWorld();
    if (M) { for (const t of M) for (const l of this.types[t].lods) l.begin(); for (const [t, q] of this.dyn) if (q.n) this.fill(t, q.a, q.c, q.n, p, zoom); for (const t of M) for (const l of this.types[t].lods) l.end(); }
    const moved = p.distanceToSquared(this.last) > 9 || d.dot(this.lastDir) < .992 || Math.abs(camera.fov - (this.lastFov || 0)) > 3; if (moved || this.dirty || force) { if (force || !this.queue?.length || this.dirty) { if (this.dirty || !this.byType) this.index(); this.queue = Object.keys(this.types).filter((t) => !M?.has(t)).concat(this.byType.size ? [...this.byType.keys()].filter((t) => !this.types[t]) : []); this.last.copy(p); this.lastDir.copy(d); this.lastFov = camera.fov; this.dirty = false; this.ref = { p: p.clone(), zoom };
      const f = camera.fov; camera.fov = Math.min(120, f * 1.28); camera.updateProjectionMatrix(); this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); camera.fov = f; camera.updateProjectionMatrix(); for (const c of this.chunks.values()) { if (!c.mesh) continue; const b = c.box, dx = Math.max(b.min.x - p.x, 0, p.x - b.max.x), dz = Math.max(b.min.z - p.z, 0, p.z - b.max.z); this.box.copy(b).expandByScalar(6); c.on = dx * dx + dz * dz < 4900 || this.fr.intersectsBox(this.box); } } }
    // a refill is spread over a few frames so that no frame uploads the whole city
    let left = force ? Infinity : 5200; while (this.queue?.length && left > 0) { const t = this.queue.shift(), T = this.type(t); if (!T) continue; for (const l of T.lods) l.begin(); for (const [c, a, q, f] of this.byType.get(t) || []) { left -= 40; if (!c.on) continue; left -= a.length / 32; this.fill(t, a, q, a.length / 8, this.ref.p, this.ref.zoom, f); } for (const l of T.lods) { l.end(); left -= l.n; } }
  }
  index() { this.byType = new Map(); for (const c of this.chunks.values()) if (c.mesh) for (const [t, a, q, f] of c.inst) (this.byType.get(t) || this.byType.set(t, []).get(t)).push([c, a, q, f]); }
  fill(t, a, q, n, p, zoom, f) { const T = this.type(t); if (!T) return; const D = T.d, d0 = (D[0] * zoom) ** 2, d1 = (D[1] * zoom) ** 2, d2 = (D[2] * zoom) ** 2, L = T.lods; for (let i = 0; i < n; i++) { const o = i * 8, x = a[o] - p.x, y = a[o + 1] - p.y, z = a[o + 2] - p.z, s = x * x + y * y + z * z; if (s > d2 || (f && s > 900 && x * f[i * 2] + z * f[i * 2 + 1] > 4)) continue; if (s < d0) L[0].push(a, q, i); else if (s < d1) L[1].push(a, q, i); else if (s < MIRROR) L[2].push(a, q, i); else L[2].later(a, q, i); } }
}
