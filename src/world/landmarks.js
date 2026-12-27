import * as THREE from 'three';
import { dress, toGeometry } from '../render/shaders.js';
import { BRIDGES } from '../models/landmarks/bridges.js'; import { MONUMENTS } from '../models/landmarks/monuments.js';
import LandmarkWorker from './landmarks-worker.js?worker';
export const LANDMARKS = [...BRIDGES, ...MONUMENTS]; export const EXCLUDE = LANDMARKS.flatMap((d) => d.osm);
export const toLocal = (d, x, z) => { const dx = x - d.x, dz = z - d.z, c = Math.cos(d.ry), s = Math.sin(d.ry); return [dx * c - dz * s, dx * s + dz * c]; };
export const toWorldXZ = (d, lx, lz) => { const c = Math.cos(d.ry), s = Math.sin(d.ry); return [d.x + lx * c + lz * s, d.z - lx * s + lz * c]; };
const NEAR = { rialto: 230, scalzi: 160, accademia: 160, costituzione: 150, sospiri: 130, salute: 260, ducale: 230, basilica: 230, campanile: 260, colonnaLeone: 120, colonnaTodaro: 120 };
/** Hand-built monuments. A light version always casts shadows and reflects; the full model takes over up close. */
export class Landmarks {
  constructor(scene) {
    this.items = LANDMARKS.map((d) => ({ d, lo: null, hi: null, asked: 0 })); this.group = new THREE.Group(); scene.add(this.group); this.w = new LandmarkWorker(); this.queue = []; this.busy = false; this.w.onerror = (e) => console.error('landmark worker', e.message, e.filename, e.lineno);
    this.w.onmessage = ({ data: { id, lod, geo } }) => { const it = this.items.find((i) => i.d.id === id), m = dress(new THREE.Mesh(toGeometry(geo), null), lod ? {} : { noRefl: true, noShadow: true }); m.position.set(it.d.x, 0, it.d.z); m.rotation.y = it.d.ry; m.geometry.computeBoundingSphere(); m.name = id + lod; this.group.add(m); if (lod) it.lo = m; else it.hi = m; m.updateMatrixWorld(); this.busy = false; this.pump(); };
  }
  ask(it, lod) { const f = lod ? 2 : 1; if (it.asked & f) return; it.asked |= f; this.queue.push([it, lod]); this.pump(); }
  pump() { if (this.busy || !this.queue.length) return; this.queue.sort((a, b) => a[0].dist - b[0].dist - (a[1] - b[1]) * 60); const [it, lod] = this.queue.shift(); this.busy = true; this.w.postMessage({ id: it.d.id, lod }); }
  update(p, zoom = 1) { for (const it of this.items) { const r = NEAR[it.d.id] * zoom; it.dist = Math.hypot(it.d.x - p.x, it.d.z - p.z); this.ask(it, 1); if (it.dist < r + 220) this.ask(it, 0); const near = it.hi && it.dist < r; if (it.hi) it.hi.visible = !!near; if (it.lo) { const pass = it.lo.userData.pass; it._m ||= pass.main; pass.main = near ? null : it._m; } } }
  ready(p, R) { return this.items.every((it) => { const d = Math.hypot(it.d.x - p.x, it.d.z - p.z); return d > R || (it.lo && (d > NEAR[it.d.id] || it.hi)); }); }
}
