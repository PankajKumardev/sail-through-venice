import * as THREE from 'three';
import { G } from './globals.js';
/** Four cascades packed in one 4096 depth atlas; distant cascades refresh less often. */
export class Shadows {
  constructor(renderer, size = 4096) {
    this.r = renderer; this.size = size; this.R = [13, 46, 170, 680]; this.every = [1, 1, 3, 9]; this.f = 0;
    const d = new THREE.DepthTexture(size, size, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
    this.rt = new THREE.WebGLRenderTarget(size, size, { depthTexture: d, depthBuffer: true, format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    G.tShadow.value = d; this.cams = this.R.map((R) => new THREE.OrthographicCamera(-R, R, R, -R, 1, 2200)); G.uShadowTexel.value.fromArray(this.R.map((R) => (2 * R) / (size / 2)));
    this.x = new THREE.Vector3(); this.y = new THREE.Vector3(); this.c = new THREE.Vector3(); this.fw = new THREE.Vector3();
  }
  update(scene, camera, full = false) {
    const L = G.uSunDir.value, r = this.r, h = this.size / 2; this.x.set(0, 1, 0).cross(L).normalize(); this.y.copy(L).cross(this.x); camera.getWorldDirection(this.fw);
    const old = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; r.setRenderTarget(this.rt);
    if (!this.init) { r.clear(true, true, true); this.init = true; full = true; }
    for (let i = 0; i < 4; i++) {
      if (!full && (this.f + i) % this.every[i]) continue; const R = this.R[i], cam = this.cams[i], t = (2 * R) / h, c = this.c.setFromMatrixPosition(camera.matrixWorld).addScaledVector(this.fw, R * .62); if (i > 1) c.y = Math.min(c.y, 30);
      const cx = Math.round(c.dot(this.x) / t) * t, cy = Math.round(c.dot(this.y) / t) * t, cz = c.dot(L); c.set(0, 0, 0).addScaledVector(this.x, cx).addScaledVector(this.y, cy).addScaledVector(L, cz);
      cam.matrixWorld.makeBasis(this.x, this.y, L).setPosition(c.x + L.x * 1100, c.y + L.y * 1100, c.z + L.z * 1100); cam.matrixAutoUpdate = false; cam.matrixWorldAutoUpdate = false; cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.updateProjectionMatrix();
      const ox = (i % 2) * h, oy = (i >> 1) * h; this.rt.viewport.set(ox, oy, h, h); this.rt.scissor.set(ox, oy, h, h); this.rt.scissorTest = true; r.setRenderTarget(this.rt); r.clearDepth(); r.render(scene, cam);
      G.uShadowMat.value[i].set(.25, 0, 0, .25 + (i % 2) * .5, 0, .25, 0, .25 + (i >> 1) * .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    }
    this.f++; this.rt.scissorTest = false; r.setRenderTarget(old); r.autoClear = ac;
  }
}
