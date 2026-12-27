import * as THREE from 'three';
import { G } from './globals.js';
import { LIGHTING } from './shaders.js';
import { Shadows } from './shadows.js';

const V = `varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const RECON = /* glsl */`uniform highp sampler2D tDepth; uniform mat4 uIP,uIV; uniform vec2 uNF;
vec3 viewPos(vec2 uv){float z=texture2D(tDepth,uv).r;vec4 p=uIP*vec4(uv*2.-1.,z*2.-1.,1.);return p.xyz/p.w;}`;

const AO = /* glsl */`varying vec2 vUv; ${RECON} uniform vec2 uPx; uniform float uProj,uFrame;
void main(){
  float z0=texture2D(tDepth,vUv).r; if(z0>=.99999){gl_FragColor=vec4(1.,1e4,0.,1.);return;}
  vec3 P=viewPos(vUv),a=viewPos(vUv+vec2(uPx.x,0.))-P,b=P-viewPos(vUv-vec2(uPx.x,0.)),c=viewPos(vUv+vec2(0.,uPx.y))-P,d=P-viewPos(vUv-vec2(0.,uPx.y));
  vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d)),W=normalize(-P); float R=1.9; float rp=min(R*uProj/-P.z,.22);
  float n=fract(52.9829189*fract(dot(gl_FragCoord.xy+uFrame*5.588,vec2(.06711056,.00583715)))),n2=fract(n*7.13+.31); float occ=0.;
  const int D=3,S=5; for(int i=0;i<D;i++){ float t=(float(i)+n)*3.14159/float(D); vec2 dir=vec2(cos(t),sin(t)*uPx.y/uPx.x);
    for(int s=-1;s<=1;s+=2){ float h=0.; for(int j=0;j<S;j++){ float q=(float(j)+n2)/float(S); q*=q; vec2 uv=vUv+dir*float(s)*(q*rp+uPx.x*1.5); vec3 v=viewPos(uv)-P; float l=length(v); float e=dot(v/l,N)-.12; h=max(h,e*clamp(1.-l*l/(R*R),0.,1.)); } occ+=h; } }
  occ/=float(D*2); gl_FragColor=vec4(clamp(1.-occ*1.75,0.,1.),-P.z,0.,1.);
}`;
const AOBLUR = /* glsl */`varying vec2 vUv; uniform sampler2D tAO; uniform vec2 uDir; void main(){vec2 c=texture2D(tAO,vUv).rg;float s=c.r,w=1.;for(int i=-3;i<=3;i++){if(i==0)continue;vec2 q=texture2D(tAO,vUv+uDir*float(i)).rg;float k=exp(-abs(q.g-c.g)/(c.g*.02+.05))*exp(-float(i*i)*.12);s+=q.r*k;w+=k;}gl_FragColor=vec4(s/w,c.g,0.,1.);}`;
const VOL = /* glsl */`#include <common>
varying vec2 vUv; ${LIGHTING} ${RECON} uniform float uVol,uFrame; uniform vec3 uEye;
void main(){
  vec3 vp=viewPos(vUv); vec3 w=(uIV*vec4(vp,1.)).xyz-uEye; float L=length(w); vec3 d=w/L; L=min(L,230.); float mu=dot(d,uSunDir);
  float g=.72,ph=.0795775*(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)*.75+.03; float n=fract(52.9829189*fract(dot(gl_FragCoord.xy+uFrame*5.588,vec2(.06711056,.00583715)))); const int S=22; float acc=0.,pt=0.;
  for(int i=0;i<S;i++){ float q=(float(i)+n)/float(S); float t=L*q*q; float dt=t-pt; pt=t; vec3 p=uEye+d*t; float de=exp(-max(p.y,0.)*.045)*(.55+.9*texture2D(tNoise,p.xz*.006+vec2(p.y*.01,uTime*.002)).r);
    float s=1.; bool hit=false; for(int c=0;c<4;c++){ if(hit)break; vec4 q4=uShadowMat[c]*vec4(p,1.); vec2 cell=vec2(c==1||c==3?.5:0.,c>=2?.5:0.); vec2 l=(q4.xy-cell)*2.; if(l.x>.01&&l.x<.99&&l.y>.01&&l.y<.99){s=texture(tShadow,vec3(q4.xy,q4.z));hit=true;} }
    acc+=s*de*dt; }
  gl_FragColor=vec4(uSunCol*ph*acc*uVol*.0016,min(length(vp),1e4));
}`;
const VBLUR = /* glsl */`varying vec2 vUv; uniform sampler2D tV; uniform vec2 uDir; void main(){vec4 c=texture2D(tV,vUv);vec3 s=c.rgb;float w=1.;for(int i=-4;i<=4;i++){if(i==0)continue;vec4 q=texture2D(tV,vUv+uDir*float(i));float k=exp(-abs(q.a-c.a)/(c.a*.12+.5))*exp(-float(i*i)*.07);s+=q.rgb*k;w+=k;}gl_FragColor=vec4(s/w,c.a);}`;
const DOWN = /* glsl */`varying vec2 vUv; uniform sampler2D tS; uniform vec2 uPx; uniform float uFirst; vec3 T(float x,float y){vec3 c=texture2D(tS,vUv+uPx*vec2(x,y)).rgb;return uFirst>.5?min(c,vec3(60.))/(1.+max(c.r,max(c.g,c.b))*.12):c;}
void main(){vec3 e=T(0.,0.);vec3 r=e*.125+(T(-2.,2.)+T(2.,2.)+T(-2.,-2.)+T(2.,-2.))*.03125+(T(0.,2.)+T(-2.,0.)+T(2.,0.)+T(0.,-2.))*.0625+(T(-1.,1.)+T(1.,1.)+T(-1.,-1.)+T(1.,-1.))*.125;gl_FragColor=vec4(max(r,0.),1.);}`;
const UP = /* glsl */`varying vec2 vUv; uniform sampler2D tS; uniform vec2 uPx; uniform float uK; vec3 T(float x,float y){return texture2D(tS,vUv+uPx*vec2(x,y)).rgb;} void main(){vec3 r=T(0.,0.)*4.+(T(1.,0.)+T(-1.,0.)+T(0.,1.)+T(0.,-1.))*2.+T(1.,1.)+T(-1.,1.)+T(1.,-1.)+T(-1.,-1.);gl_FragColor=vec4(r/16.*uK,1.);}`;
const FINAL = /* glsl */`varying vec2 vUv; uniform sampler2D tC,tAO,tV,tB,tNoiseF; uniform highp sampler2D tDepth; uniform float uExp,uBloom,uTimeF,uVig,uGrain,uSat,uWarm,uLensRain,uFade,uAoK,uDofK,uFocus,uLinear; uniform vec2 uPx,uNF;
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 agx(vec3 v){ const mat3 M=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104),I=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);
  v=M*max(v,1e-10); v=clamp((log2(v)+12.47393)/(4.026069+12.47393),0.,1.); vec3 x2=v*v,x4=x2*x2; v=15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232;
  v=pow(max(v,0.),vec3(1.19)); float l=dot(v,vec3(.2126,.7152,.0722)); v=l+uSat*(v-l); return I*v; }
float lz(float z){return uNF.x*uNF.y/(uNF.y-z*(uNF.y-uNF.x));}
vec3 scene(vec2 uv){ vec3 c=texture2D(tC,uv).rgb; float ao=texture2D(tAO,uv).r; c*=mix(1.,ao,uAoK/(1.+dot(c,vec3(.12)))); return c+texture2D(tV,uv).rgb; }
void main(){
  vec2 uv=vUv;
  if(uLensRain>.01){ for(int k=0;k<2;k++){ float s=k==0?9.:17.; vec2 g=vec2(vUv.x*uPx.y/uPx.x*s,vUv.y*s); vec2 id=floor(g); float h=h12(id+float(k)*31.),h2=h12(id+9.7); float life=fract(uTimeF*.13*(.5+h)+h2); vec2 o=fract(g)-.5-vec2(h-.5,h2-.5)*.6; o.y+=life*life*.3; float r=length(o*vec2(1.,.8)); float R=.13*(1.-life)*step(h,.34*uLensRain); if(r<R) uv-=o/R*.028*sqrt(max(0.,1.-r*r/(R*R)))*-1.; } }
  vec3 c;
  if(uDofK>.001){ float d=lz(texture2D(tDepth,uv).r); float coc=clamp(abs(d-uFocus)/d*uDofK,0.,.010); vec3 a=vec3(0.); float w=0.; for(int i=0;i<28;i++){ float r=sqrt((float(i)+.5)/28.),t=float(i)*2.399963; vec2 q=uv+vec2(cos(t)*uPx.x/uPx.y,sin(t))*r*coc; float dd=lz(texture2D(tDepth,q).r); float cc=clamp(abs(dd-uFocus)/dd*uDofK,0.,.010); float k=dd<d-.5?smoothstep(r*coc*.8,r*coc,cc+1e-5):1.; vec3 s=scene(q); k*=1.+min(dot(s,vec3(.33)),12.)*.12; a+=s*k; w+=k; } c=a/max(w,1e-3); } else c=scene(uv);
  vec3 b=texture2D(tB,uv).rgb; c=mix(c,b,uBloom); 
  if(uLinear>.5){gl_FragColor=vec4(c*uExp,1.);return;}
  vec2 p=(vUv-.5)*vec2(1.,.82); c*=mix(1.,smoothstep(.92,.28,length(p)),uVig); c*=uExp;
  c=agx(c); float l=dot(c,vec3(.3,.59,.11));
  c+=uWarm*(vec3(.026,.006,-.024)*smoothstep(.35,.95,l)+vec3(-.016,.004,.018)*smoothstep(.55,.0,l)); // travel-film split tone
  c=clamp(c,0.,1.); c=mix(c,c*c*(3.-2.*c),.55); c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.03);
  c+=(h12(gl_FragCoord.xy+fract(uTimeF)*vec2(91.7,37.1))-.5)*uGrain; gl_FragColor=vec4(c*uFade,1.);
}`;

export class Pipeline {
  constructor(renderer, scene, camera) {
    this.r = renderer; this.scene = scene; this.camera = camera; this.shadows = new Shadows(renderer); this.water = null; this.sky = null; this.opt = { ao: true, vol: true, bloom: true, refl: 0.6, volK: 1 };
    renderer.autoClear = false; renderer.info.autoReset = false; renderer.shadowMap.enabled = false; renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.fs = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.fs.frustumCulled = false; this.fscene = new THREE.Scene(); this.fscene.add(this.fs); this.fscene.matrixWorldAutoUpdate = false;
    const mk = (f, u, x = {}) => new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, ...x }), v2 = () => ({ value: new THREE.Vector2() });
    const rec = { tDepth: { value: null }, uIP: { value: new THREE.Matrix4() }, uIV: { value: new THREE.Matrix4() }, uNF: v2() }; this.rec = rec; this.uFrame = { value: 0 };
    this.mAO = mk(AO, { ...rec, uPx: v2(), uProj: { value: 1 }, uFrame: this.uFrame }); this.mAOB = mk(AOBLUR, { tAO: { value: null }, uDir: v2() });
    this.mVol = mk(VOL, { ...G, ...rec, uVol: { value: 1 }, uFrame: this.uFrame, uEye: { value: new THREE.Vector3() } }, { defines: { CHEAP: 1 } }); this.mVB = mk(VBLUR, { tV: { value: null }, uDir: v2() });
    this.mDown = mk(DOWN, { tS: { value: null }, uPx: v2(), uFirst: { value: 0 } }); this.mUp = mk(UP, { tS: { value: null }, uPx: v2(), uK: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.white.needsUpdate = true; this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
    this.fin = { tC: { value: null }, tAO: { value: null }, tV: { value: null }, tB: { value: null }, tDepth: rec.tDepth, uNF: rec.uNF, uExp: { value: 1 }, uBloom: { value: .055 }, uTimeF: { value: 0 }, uVig: { value: .32 }, uGrain: { value: .018 }, uSat: { value: 1.20 }, uWarm: { value: 1 }, uLensRain: { value: 0 }, uFade: { value: 1 }, uAoK: { value: .9 }, uDofK: { value: 0 }, uFocus: { value: 12 }, uLinear: { value: 0 }, uPx: v2() };
    this.mFin = mk(FINAL, this.fin); this.mirror = new THREE.PerspectiveCamera(); this.mirror.matrixAutoUpdate = false; this.mirror.matrixWorldAutoUpdate = false; this.reflMat = new THREE.Matrix4();
  }
  setSize(w, h) {
    this.w = w; this.h = h; for (const t of this.rts || []) t.dispose(); const hf = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    const d = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); this.main = new THREE.WebGLRenderTarget(w, h, { ...hf, depthBuffer: true, samples: 4, depthTexture: d });
    const H = (k) => [Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))];
    this.refl = new THREE.WebGLRenderTarget(...H(this.opt.refl), { ...hf, depthBuffer: true }); this.ao1 = new THREE.WebGLRenderTarget(...H(.5), hf); this.ao2 = new THREE.WebGLRenderTarget(...H(.5), hf); this.v1 = new THREE.WebGLRenderTarget(...H(.33), hf); this.v2 = new THREE.WebGLRenderTarget(...H(.33), hf);
    this.bl = [.5, .25, .125, .0625, .03125, .015625].map((k) => new THREE.WebGLRenderTarget(...H(k), hf)); this.rts = [this.main, this.refl, this.ao1, this.ao2, this.v1, this.v2, ...this.bl]; this.fin.uPx.value.set(1 / w, 1 / h); this.fin.uPx.value.set(h, w).divideScalar(h * w);
  }
  pass(m, t) { this.fs.material = m; this.r.setRenderTarget(t); this.r.render(this.fscene, this.oc); }
  collect() { const L = this.list || (this.list = []); L.length = 0; const go = (o) => { if (!o.visible) return; if (o.userData.pass) L.push(o); for (const c of o.children) go(c); }; go(this.scene); return L; }
  swap(L, p) { for (const o of L) { const m = o.userData.pass[p]; if (m) { o.material = m; o.layers.mask = 1; } else o.layers.mask = 0; } }
  /** @param target null = canvas */
  render(dt, { full = false, target = null } = {}) {
    const { r, scene, camera, rec } = this; camera.updateMatrixWorld(); scene.updateMatrixWorld(); scene.matrixWorldAutoUpdate = false; r.info.reset(); this.uFrame.value = (this.uFrame.value + 1) % 64;
    const L = this.collect(); this.sky?.update(dt, full);
    this.swap(L, 'depth'); this.shadows.update(scene, camera, full);
    if (this.water && this.water.visible) {
      const m = this.mirror; m.matrixWorld.copy(this.reflMat.makeScale(1, -1, 1)).multiply(camera.matrixWorld); m.matrixWorldInverse.copy(m.matrixWorld).invert(); m.projectionMatrix.copy(camera.projectionMatrix); m.projectionMatrix.elements[0] *= .80; m.projectionMatrix.elements[5] *= .80; m.projectionMatrixInverse.copy(m.projectionMatrix).invert(); // overscan keeps reflections intact at the screen edges
      this.swap(L, 'refl'); r.setRenderTarget(this.refl); r.setClearColor(0x000000, 1); r.clear();
      // a mirrored camera flips winding; three derives front faces from object determinant only, so flip globally
      const gl = r.getContext(), fw = gl.frontFace; let want = this.ff || gl.CCW; const inv = (x) => (x === gl.CCW ? gl.CW : gl.CCW); gl.frontFace = (x) => { want = x; fw.call(gl, inv(x)); }; fw.call(gl, inv(want));
      r.render(scene, m); gl.frontFace = fw; fw.call(gl, want);
      this.water.setReflection(this.refl.texture, camera, m);
    }
    this.swap(L, 'main'); r.setRenderTarget(this.main); r.setClearColor(0x000000, 1); r.clear(); r.render(scene, camera); scene.matrixWorldAutoUpdate = true;
    for (const o of L) o.layers.mask = 1;
    rec.tDepth.value = this.main.depthTexture; rec.uIP.value.copy(camera.projectionMatrixInverse); rec.uIV.value.copy(camera.matrixWorld); rec.uNF.value.set(camera.near, camera.far); this.calls = r.info.render.calls; this.tris = r.info.render.triangles;
    const f = this.fin; f.tC.value = this.main.texture;
    if (this.opt.ao) { this.mAO.uniforms.uPx.value.set(1 / this.ao1.width, 1 / this.ao1.height); this.mAO.uniforms.uProj.value = camera.projectionMatrix.elements[0] * .5; this.pass(this.mAO, this.ao1); for (const [a, b, x, y] of [[this.ao1, this.ao2, 1, 0], [this.ao2, this.ao1, 0, 1]]) { this.mAOB.uniforms.tAO.value = a.texture; this.mAOB.uniforms.uDir.value.set(x / a.width, y / a.height); this.pass(this.mAOB, b); } f.tAO.value = this.ao1.texture; } else f.tAO.value = this.white;
    if (this.opt.vol) { this.mVol.uniforms.uVol.value = this.opt.volK; this.mVol.uniforms.uEye.value.setFromMatrixPosition(camera.matrixWorld); this.pass(this.mVol, this.v1); for (const [a, b, x, y] of [[this.v1, this.v2, 1, 0], [this.v2, this.v1, 0, 1]]) { this.mVB.uniforms.tV.value = a.texture; this.mVB.uniforms.uDir.value.set(x / a.width, y / a.height); this.pass(this.mVB, b); } f.tV.value = this.v1.texture; } else f.tV.value = this.black;
    if (this.opt.bloom) { let s = this.main; this.bl.forEach((t, i) => { this.mDown.uniforms.tS.value = s.texture; this.mDown.uniforms.uPx.value.set(1 / s.width, 1 / s.height); this.mDown.uniforms.uFirst.value = i ? 0 : 1; this.pass(this.mDown, t); s = t; }); for (let i = this.bl.length - 1; i > 0; i--) { const a = this.bl[i]; this.mUp.uniforms.tS.value = a.texture; this.mUp.uniforms.uPx.value.set(1 / a.width, 1 / a.height); this.mUp.uniforms.uK.value = .9; this.pass(this.mUp, this.bl[i - 1]); } f.tB.value = this.bl[0].texture; f.uBloom.value = this.bloomK ?? .035; } else { f.tB.value = this.black; f.uBloom.value = 0; }
    f.uTimeF.value = G.uTime.value % 100; this.pass(this.mFin, target); r.setRenderTarget(null);
  }
}
