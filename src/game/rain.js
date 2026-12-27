// Falling rain: streaks wrapped in a box around the camera, dry under bridges.
import * as THREE from 'three';
import { G } from '../render/globals.js';
export class Rain {
  constructor(scene, n = 5200) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const s = new Float32Array(n * 4); for (let i = 0; i < s.length; i++) s[i] = Math.random(); g.setAttribute('s', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n;
    this.u = { uTime: G.uTime, uRain: G.uRain, uK: { value: 1 }, uDry: { value: new THREE.Vector4(0, 0, 0, 0) } };
    const m = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: `attribute vec4 s; uniform float uTime,uRain; uniform vec4 uDry; varying vec2 vQ; varying float vA;
void main(){ vec3 B=vec3(26.,17.,26.); vec3 v=vec3(1.1,-9.2-2.2*s.w,.5); vec3 q=s.xyz*B+v*uTime; vec3 c=cameraPosition; vec3 p=mod(q-c+B*.5,B)-B*.5+c; vec3 d=normalize(v); vec3 V=normalize(p-c); vec3 r=normalize(cross(d,V)); float D=length(p-c); p+=r*position.x*(.0035+D*.00042)-d*position.y*(.34+.3*s.w); vQ=position.xy; vA=smoothstep(.6,2.2,D)*smoothstep(13.,8.,D)*step(s.w,uRain*1.05)*step(0.,p.y)*(1.-uDry.w*smoothstep(uDry.z+2.,uDry.z,distance(p.xz,uDry.xy))); gl_Position=vA<=0.?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform float uK; varying vec2 vQ; varying float vA; void main(){ float a=(1.-vQ.x*vQ.x)*smoothstep(0.,.25,vQ.y)*smoothstep(1.,.5,vQ.y); gl_FragColor=vec4(vec3(.74,.84,.95)*uK*a*vA,1.); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 40; this.mesh.userData.pass = { main: m, refl: null, depth: null }; scene.add(this.mesh);
  }
  update(world, cam, exposure) { const r = G.uRain.value; this.mesh.visible = r > .01; if (r <= .01) return; this.u.uK.value = .26 / Math.max(.05, exposure); const c = world.bridgeOver(cam.x, cam.z); this.u.uDry.value.set(cam.x, cam.z, 3.2, cam.y < 4 ? c : 0); }
}
