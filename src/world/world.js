import * as THREE from 'three';
import { G, WORLD, asset } from '../render/globals.js';
import { deckY } from './bridge.js'; import { BRIDGES } from '../models/landmarks/bridges.js'; import { toLocal } from './landmarks.js';
const HALF = WORLD / 2;
export async function gunzip(u) { const r = await fetch(asset(u)); if (!r.ok) throw new Error('missing ' + u); const b = new Uint8Array(await r.arrayBuffer()); if (b[0] !== 0x1f || b[1] !== 0x8b) return b.buffer; return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }
/** Raster maps + vector data with CPU-side queries used by physics, traffic, cameras and tests. */
export class World {
  async load(onProgress = () => {}) {
    let n = 0; const T = async (p) => { const v = await p; onProgress(++n / 9); return v; };
    const [json, shore, nav, flow, vis, lamps, height, water] = await Promise.all([T(gunzip('data/world.json.gz').then((b) => JSON.parse(new TextDecoder().decode(b)))), T(gunzip('data/shore.bin.gz')), T(gunzip('data/nav.bin.gz')), T(gunzip('data/flow.bin.gz')), T(gunzip('data/skyvis.bin.gz')), T(gunzip('data/lamps.bin.gz')), T(gunzip('data/height.bin.gz')), T(gunzip('data/water.bin'))]);
    json.bridges = json.bridges.filter((b) => b[9] !== 'Ponte Compagnia della Vela' && b[9] !== 'Ponte dei Sospiri'); this.data = json; this.shore = new Uint8Array(shore); this.nav = new Uint8Array(nav); this.vis = new Uint8Array(vis); this.height = new Uint8Array(height); this.flow = new Uint8Array(flow);
    const tex = (d, s, f, mip = false, rep = false) => { const t = new THREE.DataTexture(new Uint8Array(d), s, s, f); t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = mip; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.unpackAlignment = 1; t.anisotropy = mip ? 8 : 1; t.needsUpdate = true; return t; };
    this.tShore = tex(shore, 4096, THREE.RedFormat); this.tFlow = tex(flow, 1024, THREE.RGFormat); this.tWater = tex(water, 512, THREE.RGBAFormat, true, true); G.tSkyVis.value = tex(vis, 1024, THREE.RGBAFormat); G.tLamp.value = tex(lamps, 2048, THREE.RGBAFormat);
    this.bgrid = new Map(); for (const b of json.bridges) { const r = b[3] / 2 + 5, k0 = Math.floor((b[0] - r) / 32), k1 = Math.floor((b[0] + r) / 32), j0 = Math.floor((b[1] - r) / 32), j1 = Math.floor((b[1] + r) / 32); for (let i = k0; i <= k1; i++) for (let j = j0; j <= j1; j++) { const k = i + ',' + j; (this.bgrid.get(k) || this.bgrid.set(k, []).get(k)).push(b); } }
    onProgress(1); return this;
  }
  s8(a, n, x, z) { const u = Math.min(n - 1.001, Math.max(0, (x + HALF) / WORLD * n - .5)), v = Math.min(n - 1.001, Math.max(0, (z + HALF) / WORLD * n - .5)), i = u | 0, j = v | 0, f = u - i, g = v - j, o = j * n + i; return ((a[o] * (1 - f) + a[o + 1] * f) * (1 - g) + (a[o + n] * (1 - f) + a[o + n + 1] * f) * g - 128) * .1; }
  /** signed metres to the nearest bank (positive = water) */
  shoreAt(x, z) { return this.s8(this.shore, 4096, x, z); }
  /** same, but moored craft, poles and pontoons count as solid */
  navAt(x, z) { return this.s8(this.nav, 4096, x, z); }
  navGrad(x, z, e = .5) { const a = this.navAt(x + e, z) - this.navAt(x - e, z), b = this.navAt(x, z + e) - this.navAt(x, z - e), l = Math.hypot(a, b) || 1; return [a / l, b / l]; }
  flowAt(x, z) { const i = Math.min(1023, Math.max(0, ((x + HALF) / WORLD * 1024) | 0)), j = Math.min(1023, Math.max(0, ((z + HALF) / WORLD * 1024) | 0)), o = (j * 1024 + i) * 2; return [(this.flow[o] - 128) / 127, (this.flow[o + 1] - 128) / 127]; }
  heightAt(x, z) { const i = Math.min(2047, Math.max(0, ((x + HALF) / WORLD * 2048) | 0)), j = Math.min(2047, Math.max(0, ((z + HALF) / WORLD * 2048) | 0)); return this.height[j * 2048 + i] / 2; }
  /** sky openness 0..1 at water level */
  openAt(x, z) { const i = Math.min(1023, Math.max(0, ((x + HALF) / WORLD * 1024) | 0)), j = Math.min(1023, Math.max(0, ((z + HALF) / WORLD * 1024) | 0)); return this.vis[(j * 1024 + i) * 4] / 255; }
  bridgesNear(x, z) { return this.bgrid.get(Math.floor(x / 32) + ',' + Math.floor(z / 32)) || []; }
  /** walking surface: pavement or bridge deck */
  floorAt(x, z) { let y = 1.1; for (const b of this.bridgesNear(x, z)) { const dx = x - b[0], dz = z - b[1], c = Math.cos(b[2]), s = Math.sin(b[2]), lx = dx * c + dz * s, lz = -dx * s + dz * c; if (Math.abs(lz) < b[4] / 2 + .2 && lx > -b[3] / 2 - b[5] && lx < b[3] / 2 + b[6]) y = Math.max(y, deckY(b, lx)); } for (const d of BRIDGES) { if (Math.abs(x - d.x) > 60 || Math.abs(z - d.z) > 60) continue; const [lx, lz] = toLocal(d, x, z), q = d.deck(lx, lz); if (q != null) y = Math.max(y, q); } return y; }
  /** clear height above the water at a point (Infinity when open to the sky) */
  clearance(x, z) { let c = Infinity; for (const b of this.bridgesNear(x, z)) { const dx = x - b[0], dz = z - b[1], k = Math.cos(b[2]), s = Math.sin(b[2]), lx = dx * k + dz * s, lz = -dx * s + dz * k, h = b[3] / 2; if (Math.abs(lx) < h && Math.abs(lz) < b[4] / 2 + .3) { const y0 = .25, R = ((h * h) / (b[7] - y0) + (b[7] - y0)) / 2; c = Math.min(c, b[7] - R + Math.sqrt(Math.max(0, R * R - lx * lx))); } } for (const d of BRIDGES) { if (Math.abs(x - d.x) > 60 || Math.abs(z - d.z) > 60) continue; const [lx, lz] = toLocal(d, x, z), q = Math.abs(lz) < (d.id === 'rialto' ? 11.6 : 3.8) ? d.soffit(lx) : null; if (q != null) c = Math.min(c, q); } return c; }
  /** lowest clearance directly overhead, for ducking, cameras and reverb */
  bridgeOver(x, z) { let best = 0; for (const b of this.bridgesNear(x, z)) { const dx = x - b[0], dz = z - b[1], c = Math.cos(b[2]), s = Math.sin(b[2]), lx = dx * c + dz * s, lz = -dx * s + dz * c; if (Math.abs(lx) < b[3] / 2 + .3) best = Math.max(best, 1 - Math.max(0, Math.abs(lz) - b[4] / 2) / 2.5); } return best; }
}
