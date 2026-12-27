import * as THREE from 'three';
import { G, asset } from './render/globals.js'; import { loadTextures } from './render/textures.js'; import { Sky } from './render/sky.js'; import { Pipeline } from './render/pipeline.js'; import { Water } from './render/water.js'; import { City } from './world/city.js'; import { World } from './world/world.js'; import { Landmarks, EXCLUDE } from './world/landmarks.js'; import { buildGondolaMoored, buildMotorboatMoored, buildTopaMoored, buildTaxiMoored } from './models/boats.js';
const EXPO = [[-.4, 4.2], [-.14, 3.3], [-.06, 2.0], [0, 1.15], [.06, .76], [.16, .54], [.3, .40], [.55, .28], [1, .22]];
export const lerpTable = (T, x) => { if (x <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (x <= T[i][0]) { const [a, b] = T[i - 1], [c, d] = T[i]; return b + (d - b) * (x - a) / (c - a); } return T.at(-1)[1]; };
/** Renderer, world and environment. Game logic lives on top of this. */
export class App {
  constructor(canvas, { quality = 'high' } = {}) {
    this.canvas = canvas; this.quality = quality; const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false, stencil: false, preserveDrawingBuffer: !!globalThis.__capture }); r.setPixelRatio(1); this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(50, 1, .12, 6000); this.pipe = new Pipeline(r, this.scene, this.camera); this.hour = 19.15; this.weather = { cover: .52, over: 0, rain: 0, wet: 0, haze: 1.5, wind: .3 }; this.expo = 1; this.expAdapt = 1;
  }
  async load(progress = () => {}) {
    const P = [0, 0]; const rep = () => progress(P[0] * .45 + P[1] * .55); this.world = new World(); const [{ noise3d }] = await Promise.all([loadTextures(this.renderer, { size: this.quality === 'low' ? 512 : 1024, onProgress: (v) => { P[0] = v; rep(); } }), this.world.load((v) => { P[1] = v; rep(); })]);
    this.sky = new Sky(this.renderer, noise3d); this.pipe.sky = this.sky; this.scene.add(this.sky.dome); this.water = new Water(this.renderer, { shore: this.world.tShore, flow: this.world.tFlow, water: this.world.tWater }); this.pipe.water = this.water; this.scene.add(this.water.mesh);
    const base = new URL('./', asset('x')).href; this.city = new City(this.scene, base, { exclude: EXCLUDE, workers: Math.min(4, Math.max(2, (navigator.hardwareConcurrency || 4) - 3)) }); const L3 = (f) => [0, 1, 2].map(f); this.city.register('moor_gondola', L3(buildGondolaMoored), [16, 55, 330]); this.city.register('moor_motor', L3(buildMotorboatMoored), [18, 55, 300]); this.city.register('moor_topa', L3(buildTopaMoored), [18, 55, 300]); this.city.register('moor_taxi', [buildTaxiMoored(), buildTaxiMoored(), buildMotorboatMoored(2)], [20, 70, 300]); this.landmarks = new Landmarks(this.scene); this.setHour(this.hour); return this;
  }
  setHour(h) { this.hour = ((h % 24) + 24) % 24; this.sky.setTime(this.hour); this.applyEnv(); }
  applyEnv() {
    const w = this.weather, s = this.sky; s.cover = w.cover + w.over * .55; s.dens = 1 + w.over * 1.4; s.haze = w.haze + w.over * 2.5; s.apply(w.over); G.uRain.value = w.rain; G.uWet.value = w.wet; G.uWind.value = w.wind; const y = s.sun.y; this.expo = lerpTable(EXPO, y) * (1 + w.over * (y > 0 ? 1.0 : .15));
    const golden = Math.exp(-(((y - .10) / .13) ** 2)); G.uFog.value.set(.00046 + .00050 * golden + w.over * .0011 + w.rain * .0014, .020, 0, 0); G.uFogSun.value = .30 + .42 * golden; this.pipe.opt.volK = (.45 + 1.05 * golden) * (1 - w.over) * (G.uKeyIsMoon.value ? 4 : 1); this.pipe.bloomK = .030 + .03 * golden + .05 * G.uNight.value; this.water && (this.water.u.uChop.value = .045 + .05 * w.wind + .05 * w.rain); this.pipe.fin.uLensRain.value = w.lens ?? 0;
  }
  resize(w, h, scale = 1) { this.renderer.setSize(w, h, false); this.canvas.style.width = '100%'; this.canvas.style.height = '100%'; const W = Math.round(w * scale), H = Math.round(h * scale); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.pipe.setSize(W, H); this.dim = [w, h, scale]; }
  /** boats & probes feed the wave simulation */
  frame(dt, { boats = [], focus = this.camera.position, probes = null, full = false, target = null } = {}) {
    G.uTime.value += dt; const o = this.world.openAt(this.camera.position.x, this.camera.position.z), tgt = 1 + (1 - o) * (.85 - 1.2 * G.uNight.value) * (this.camera.position.y < 12 ? 1 : 0); this.expAdapt += (tgt - this.expAdapt) * (full && !this.keepAdapt ? 1 : Math.min(1, dt * 1.2)); this.pipe.fin.uExp.value = this.expo * this.expAdapt * (this.expMul || 1);
    this.landmarks.update(this.camera.position, Math.tan(.42) / Math.tan(this.camera.fov * .00873)); this.city.update(this.camera, full); this.water.step(dt, focus, boats, probes); this.pipe.render(dt, { full, target });
  }
}
