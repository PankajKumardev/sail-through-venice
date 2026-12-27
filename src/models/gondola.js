// createGondola(): the player's boat and its traffic siblings. Geometry lives in model_gondola.js / model_gondolier.js.
import * as THREE from 'three';
import { meshFrom, uberMaterial, toGeometry } from '../render/shaders.js';
import { Geo } from '../core/kit.js';
import { packFine } from './model_util.js';
import { buildGondolaBoat, oarGeo, OAR, SEATS, crutch, parts } from './model_gondola.js';
import { buildGondolier, pose, oarPose, boneMatrices, BONES, EYE_GONDOLIER, head, Skin, LOOKS } from './model_gondolier.js';

// ---- GPU skinning grafted onto the shared uber shader ------------------------------------------
const SKIN_VERT = `attribute vec4 skI,skW; uniform vec4 uBone[${BONES * 3}]; vec3 skP,skN;
void skinIt(){ vec4 p=vec4(position,1.); vec3 n=normal.xyz; skP=vec3(0.); skN=vec3(0.);
  for(int i=0;i<4;i++){ float w=skW[i]; if(w>0.){ int k=int(skI[i]+.5)*3; vec4 a=uBone[k],b=uBone[k+1],c=uBone[k+2]; skP+=w*vec3(dot(a,p),dot(b,p),dot(c,p)); skN+=w*vec3(dot(a.xyz,n),dot(b.xyz,n),dot(c.xyz,n)); } } }
#define position skP
#define normal skN
void main(){ skinIt();`;
function skinned(pass, bones) {
  const b = uberMaterial({ pass }); return new THREE.ShaderMaterial({ name: b.name + '-skin', defines: { ...b.defines }, vertexShader: b.vertexShader.replace(/void\s+main\s*\(\s*\)\s*\{/, SKIN_VERT), fragmentShader: b.fragmentShader, uniforms: { ...b.uniforms, uBone: bones }, side: b.side, colorWrite: b.colorWrite, polygonOffset: b.polygonOffset, polygonOffsetFactor: b.polygonOffsetFactor, polygonOffsetUnits: b.polygonOffsetUnits });
}
const cache = new Map(), once = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
function gondolierMesh(hero, look) {
  const src = once('man' + hero + look, () => { const r = buildGondolier({ q: hero ? 1 : .4, look }), g = toGeometry(r.geo.pack()); g.setAttribute('skI', new THREE.BufferAttribute(new Uint8Array(r.index), 4, false)); g.setAttribute('skW', new THREE.BufferAttribute(new Float32Array(r.weight), 4)); return { g, rest: r.rest }; });
  const bones = { value: new Float32Array(BONES * 12) }, m = new THREE.Mesh(src.g); m.userData.pass = { main: skinned('main', bones), refl: skinned('refl', bones), depth: skinned('depth', bones) }; m.material = m.userData.pass.main; m.frustumCulled = false; return { mesh: m, bones: bones.value, rest: src.rest };
}

export function createGondola({ seed = 1, gondolier = true, passengers = 0, hero = false } = {}) {
  const group = new THREE.Group(), q = hero ? 1 : .4, geo = once('boat' + hero, () => { const g = buildGondolaBoat(q); return meshFrom(hero ? packFine(g) : g).geometry; });
  const boat = meshFrom(new Geo()); boat.geometry = geo; boat.name = 'gondola'; group.add(boat);
  const P = crutch(), oar = new THREE.Group(), om = meshFrom(new Geo()); om.geometry = once('oar' + hero, () => { const g = new Geo(); oarGeo(g, q); return meshFrom(g).geometry; }); oar.add(om); oar.position.set(...P); group.add(oar);
  const oarBlade = new THREE.Object3D(); oarBlade.position.set(OAR.out - .55, 0, 0); oar.add(oarBlade);
  const man = gondolier ? gondolierMesh(hero, seed) : null; if (man) { man.mesh.name = 'gondolier'; group.add(man.mesh); }
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), S = { power: null, steer: 0, duck: 0, heel: 0 };
  const update = (t = 0, dt = 0, state) => {
    const s = state || { row: t * 1.2, power: 1 }, k = S.power === null ? 1 : 1 - Math.exp(-Math.max(0, dt) * 5); // ease every control so inputs can be stepped
    for (const n of ['power', 'steer', 'duck', 'heel']) S[n] = (S[n] ?? 0) + ((s[n] || 0) - (S[n] ?? 0)) * k;
    const o = { ...S, t: t + seed * 3.7 }, ph = s.row || 0; const p = man ? pose(ph, o) : { oar: oarPose(ph, o), D: null }, a = p.oar;
    X.set(Math.cos(a.be) * Math.cos(a.al), -Math.sin(a.be), Math.cos(a.be) * Math.sin(a.al)); Y.copy(UP).addScaledVector(X, -X.y).normalize(); Z.crossVectors(X, Y); const c = Math.cos(a.ro), n = Math.sin(a.ro); const y = Y.clone().multiplyScalar(c).addScaledVector(Z, n); Z.crossVectors(X, y); M.makeBasis(X, y, Z); oar.quaternion.setFromRotationMatrix(M);
    if (man) boneMatrices(man.rest, p.bones, man.bones);
  };
  update(0, 0, { row: 0, power: 0 }); S.power = null;
  const seat = SEATS[3];
  return { group, update, oarBlade, eye: { passenger: new THREE.Vector3(seat[0], seat[1] + seat[4] + .765, seat[2] - .13), gondolier: new THREE.Vector3(...EYE_GONDOLIER) } };
}
export function previewGondola({ hero = '1', seed = 1, passengers = 0 } = {}) { const r = createGondola({ hero: hero !== '0' && hero !== false, seed: +seed, passengers: +passengers }); let n = 0; r.group.traverse((o) => { if (o.geometry) { const k = o.geometry.index.count / 3; n += k; console.log(o.name || 'part', k); } }); console.log('total', n, 'eye', r.eye.passenger.toArray().map((v) => v.toFixed(2)).join(), r.eye.gondolier.toArray().map((v) => v.toFixed(2)).join()); return r; }
export function previewPart({ part, q = 1 }) { const g = new Geo(); parts[part](g, +q); console.log('tris', g.triangleCount); return meshFrom(packFine(g)); }
export function previewHead({ look = 0 } = {}) { const sk = new Skin(); head(sk, { o: [0, 0, 0], m: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] }, LOOKS[+look], true); console.log(sk.g.triangleCount); return meshFrom(sk.g); }
