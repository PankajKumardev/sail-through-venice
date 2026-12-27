import * as THREE from 'three';
/** Uniforms shared by reference between every material in the world. */
export const WORLD = 2560; // metres covered by the raster maps, centred on the origin
const V = (x, y, z) => ({ value: new THREE.Vector3(x, y, z) });
export const G = {
  uTime: { value: 0 }, uNight: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 }, uWind: { value: 0.35 },
  uSunDir: V(0.6, 0.3, 0.5), uSunCol: V(10, 7, 4), uKeyIsMoon: { value: 0 },
  tSkyCube: { value: null }, uFog: { value: new THREE.Vector4(0.0011, 0.018, 0.5, 0) }, uFogSun: { value: 0.35 },
  tSkyVis: { value: null }, tLamp: { value: null }, tNoise: { value: null }, tLeaf: { value: null }, tAlb: { value: null }, tNrm: { value: null },
  tShore: { value: null }, tWater: { value: null }, tShadow: { value: null }, uShadowMat: { value: [0, 1, 2, 3].map(() => new THREE.Matrix4()) }, uShadowTexel: { value: new THREE.Vector4(0.01, 0.03, 0.1, 0.3) },
  uLampCol: V(1.0, 0.56, 0.27),
};
/** Resolve a file in /public for both dev server and relative production builds. */
export const asset = (u) => new URL((import.meta.env?.BASE_URL || './') + u, document.baseURI).href;
