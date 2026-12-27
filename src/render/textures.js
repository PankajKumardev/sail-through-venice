import * as THREE from 'three';
import { G, asset } from './globals.js';
const N = 13;
const bin = async (u) => new Uint8Array(await (await fetch(asset(u))).arrayBuffer());
async function pixels(url, size) {
  const bmp = await createImageBitmap(await (await fetch(asset(url))).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', resizeWidth: size, resizeHeight: size, resizeQuality: 'high' });
  const c = new OffscreenCanvas(size, size), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0); bmp.close();
  return x.getImageData(0, 0, size, size).data;
}
export async function loadTextures(renderer, { size = 1024, onProgress = () => {} } = {}) {
  const alb = new Uint8Array(size * size * 4 * N), nrm = new Uint8Array(size * size * 4 * N); let done = 0;
  const put = async (u, dst, i) => { dst.set(await pixels(u, size), i * size * size * 4); onProgress(++done / (N * 2)); };
  const jobs = []; for (let i = 0; i < N; i++) { const k = String(i).padStart(2, '0'); jobs.push(put(`tex/alb_${k}.webp`, alb, i), put(`tex/nrm_${k}.webp`, nrm, i)); }
  const [n2, n3] = await Promise.all([bin('data/noise2d.bin'), bin('data/noise3d.bin'), ...jobs]);
  const arr = (d, cs) => { const t = new THREE.DataArrayTexture(d, size, size, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.colorSpace = cs; t.needsUpdate = true; return t; };
  G.tAlb.value = arr(alb, THREE.SRGBColorSpace); G.tNrm.value = arr(nrm, THREE.NoColorSpace);
  const t2 = new THREE.DataTexture(n2, 512, 512); t2.wrapS = t2.wrapT = THREE.RepeatWrapping; t2.minFilter = THREE.LinearMipmapLinearFilter; t2.magFilter = THREE.LinearFilter; t2.generateMipmaps = true; t2.anisotropy = 4; t2.needsUpdate = true; G.tNoise.value = t2;
  const t3 = new THREE.Data3DTexture(n3, 64, 64, 64); t3.format = THREE.RGFormat; t3.wrapS = t3.wrapT = t3.wrapR = THREE.RepeatWrapping; t3.minFilter = t3.magFilter = THREE.LinearFilter; t3.unpackAlignment = 1; t3.needsUpdate = true;
  G.tLeaf.value = leafAtlas();
  return { noise3d: t3 };
}
/** 2x2 foliage atlas painted leaf by leaf. (0,0)=broadleaf (1,0)=vine/ivy (0,1)=geranium blossom (1,1)=cypress/needle. v axis up. */
function leafAtlas() {
  const S = 512, c = new OffscreenCanvas(S * 2, S * 2), x = c.getContext('2d'); let s = 7; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const leaf = (px, py, len, wid, rot, col, tip = 1) => {
    x.save(); x.translate(px, py); x.rotate(rot); const g = x.createLinearGradient(-wid, 0, wid, 0); g.addColorStop(0, col(0.72)); g.addColorStop(0.49, col(1.0)); g.addColorStop(0.51, col(0.86)); g.addColorStop(1, col(1.12));
    x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(wid, -len * .25, wid * tip, -len * .7, 0, -len); x.bezierCurveTo(-wid * tip, -len * .7, -wid, -len * .25, 0, 0); x.fill();
    x.strokeStyle = col(1.25); x.lineWidth = Math.max(1, len * .02); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -len * .92); x.stroke(); x.restore();
  };
  const tone = (r, g, b) => (k) => `rgb(${Math.min(255, r * k) | 0},${Math.min(255, g * k) | 0},${Math.min(255, b * k) | 0})`;
  const cluster = (ox, oy, fn) => { x.save(); x.beginPath(); x.rect(ox + 2, oy + 2, S - 4, S - 4); x.clip(); x.translate(ox + S / 2, oy + S / 2); fn(); x.restore(); };
  cluster(0, 0, () => { for (let i = 0; i < 230; i++) { const a = R() * 6.283, r = Math.sqrt(R()) * S * .37, k = .55 + .55 * R() * (0.6 + i / 460); leaf(Math.cos(a) * r, Math.sin(a) * r, 34 + R() * 26, 11 + R() * 7, a + 1.57 + (R() - .5) * 1.6, tone(128 * k, 160 * k, 66 * k)); } });
  cluster(S, 0, () => { for (let i = 0; i < 300; i++) { const px = (R() - .5) * S * .86, py = (R() - .5) * S * .86, k = .5 + .6 * R() * (0.6 + i / 600); leaf(px, py, 24 + R() * 22, 13 + R() * 7, R() * 6.283, tone(112 * k, 156 * k, 62 * k), .55); } });
  cluster(0, S, () => {
    for (let i = 0; i < 150; i++) { const a = R() * 6.283, r = Math.sqrt(R()) * S * .40, k = .5 + .5 * R(); leaf(Math.cos(a) * r, Math.sin(a) * r * .8 + 30, 40, 19, R() * 6.283, tone(78 * k, 128 * k, 48 * k), .9); }
    for (let b = 0; b < 26; b++) { const a = R() * 6.283, r = Math.sqrt(R()) * S * .36, bx = Math.cos(a) * r, by = Math.sin(a) * r * .75 - 18, h = R(), col = h < .55 ? [216, 30, 34] : h < .8 ? [232, 86, 116] : [242, 196, 204];
      for (let i = 0; i < 22; i++) { const q = R() * 6.283, u = Math.sqrt(R()) * 27, k = .62 + .48 * R(); for (let p = 0; p < 5; p++) { const t = p * 1.257 + q; x.fillStyle = tone(col[0] * k, col[1] * k, col[2] * k)(1); x.beginPath(); x.ellipse(bx + Math.cos(q) * u + Math.cos(t) * 5, by + Math.sin(q) * u + Math.sin(t) * 5, 6, 4, t, 0, 6.3); x.fill(); } } }
  });
  cluster(S, S, () => { for (let i = 0; i < 900; i++) { const px = (R() - .5) * S * .74, py = (R() - .5) * S * .9, k = .5 + .6 * R(); x.strokeStyle = tone(96 * k, 128 * k, 72 * k)(1); x.lineWidth = 2.5 + R() * 2.5; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (R() - .5) * 26 + px * .06, py - 22 - R() * 26); x.stroke(); } });
  const im = x.getImageData(0, 0, S * 2, S * 2), d = im.data, out = new Uint8Array(d.length), avg = [[58, 74, 32], [52, 72, 30], [70, 60, 34], [44, 58, 33]];
  for (let y = 0; y < S * 2; y++) for (let q = 0; q < S * 2; q++) { const i = (y * S * 2 + q) * 4, o = ((S * 2 - 1 - y) * S * 2 + q) * 4, a = d[i + 3], t = avg[(y >= S ? 2 : 0) + (q >= S ? 1 : 0)]; for (let k = 0; k < 3; k++) out[o + k] = a > 8 ? d[i + k] : t[k] * 1.5; out[o + 3] = a; }
  const t = new THREE.DataTexture(out, S * 2, S * 2); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
/** atlas cell uv rect after the vertical flip: [u0,v0,u1,v1] */
export const LEAF_UV = { broad: [0, .5, .5, 1], vine: [.5, .5, 1, 1], flower: [0, 0, .5, .5], needle: [.5, 0, 1, .5] };
