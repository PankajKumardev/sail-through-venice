import * as THREE from 'three';
import { G, WORLD } from './globals.js';
import { LIGHTING } from './shaders.js';

const WAVES = [ // dir.x, dir.z, wavelength, amplitude, speed factor
  [0.81, 0.59, 9.7, 0.34, 1.0], [-0.42, 0.91, 6.1, 0.24, 1.0], [0.97, -0.24, 4.3, 0.17, 1.0], [-0.74, -0.67, 2.9, 0.11, 1.0], [0.19, -0.98, 15.5, 0.40, 1.0]];
const WGLSL = /* glsl */`
uniform float uChop;
vec3 swell(vec2 p,float amp,float t){ vec3 r=vec3(0.); ${WAVES.map(([x, z, l, a]) => { const k = (2 * Math.PI) / l, w = Math.sqrt(9.81 * k); return `{float ph=dot(p,vec2(${(x * k).toFixed(5)},${(z * k).toFixed(5)}))-t*${w.toFixed(4)};float a=amp*${a.toFixed(3)};r+=vec3(a*sin(ph),a*cos(ph)*${(x * k).toFixed(5)},a*cos(ph)*${(z * k).toFixed(5)});}`; }).join('\n')} return r; }
float swellAmp(float d){return uChop*(.10+.90*smoothstep(5.,60.,d));}`;
export function swellCPU(x, z, sdf, t, chop) { const q = Math.min(1, Math.max(0, (sdf - 5) / 55)), A = chop * (.10 + .90 * q * q * (3 - 2 * q)); let h = 0; for (const [dx, dz, l, a] of WAVES) { const k = (2 * Math.PI) / l; h += A * a * Math.sin((x * dx + z * dz) * k - t * Math.sqrt(9.81 * k)); } return h; }

const SIM = /* glsl */`
varying vec2 vUv; uniform sampler2D tS,tShore; uniform vec2 uShift,uCentre; uniform float uSize,uDt,uRainS,uT; uniform vec4 uBA[12],uBB[12],uBC[12]; uniform int uNB; uniform vec4 uDrop[8]; uniform float uDropF[8]; const float N=1024.;
float shore(vec2 w){return (texture2D(tShore,w/${WORLD.toFixed(1)}+.5).r*255.-128.)*.1;}
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float hull(vec2 w,vec2 c,vec2 d,float hl,float hb){vec2 r=w-c;vec2 q=vec2(dot(r,d)/hl,dot(r,vec2(-d.y,d.x))/hb);float a=max(0.,1.-q.x*q.x*q.x*q.x),b=max(0.,1.-q.y*q.y);return a*b;}
void main(){ vec2 px=vec2(1./N),uv=vUv+uShift; vec2 w=uCentre+(vUv-.5)*uSize; vec4 s=(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.)?vec4(0.):texture2D(tS,uv); float d=shore(w); if(d<-.35){gl_FragColor=vec4(0.);return;}
  float dx=uSize/N,sum=0.,fs=0.; for(int i=0;i<4;i++){ vec2 o=i==0?vec2(1.,0.):i==1?vec2(-1.,0.):i==2?vec2(0.,1.):vec2(0.,-1.); vec4 q=texture2D(tS,uv+o*px); bool wall=shore(w+o*dx)<-.05; sum+=wall?s.r:q.r; fs+=wall?s.b:q.b; }
  float c2=1.55; float v=s.g+c2*(sum-4.*s.r)/(dx*dx)*uDt; v*=1.-.30*uDt; float h=s.r+v*uDt; h*=1.-.12*uDt; float f=mix(s.b,fs*.25,.10); f*=1.-.42*uDt; f=max(0.,f-.010*uDt);
  for(int i=0;i<uNB;i++){ vec4 A=uBA[i],B=uBB[i],C=uBC[i]; if(distance(w,A.xy)>C.x*1.6+3.)continue; float n=hull(w,A.xy,B.xy,C.x,C.y),p=hull(w,A.zw,B.zw,C.x,C.y); h+=(p-n)*C.z; float sp=C.w; vec2 r=w-A.xy; float al=dot(r,B.xy),la=abs(dot(r,vec2(-B.y,B.x)));
    float bow=exp(-pow((al-C.x*.86)/(.35+C.y*.4),2.)-pow((la-C.y*.55)/(C.y*.55),2.)); v+=bow*sp*sp*.34*uDt*min(C.z*5.,1.); float st=exp(-pow((al+C.x*.98)/(.5+C.y*.4),2.)-pow(la/(C.y*.9),2.)); f+=(bow*.55+st*1.3)*smoothstep(1.4,4.2,sp)*uDt*5.*step(.12,C.z)+bow*.35*smoothstep(.8,2.2,sp)*uDt; v+=st*(h12(w*3.1+uT)-.5)*sp*.22*uDt*8.*step(.12,C.z); }
  for(int i=0;i<8;i++){ if(uDrop[i].z<=0.)continue; float r=distance(w,uDrop[i].xy)/uDrop[i].z; float e=exp(-r*r*2.); v+=uDrop[i].w*e*(1.-r*r); f+=uDropF[i]*e; }
  if(uRainS>0.){ vec2 cell=floor(w*2.4); float q=h12(cell+floor(uT*30.)*vec2(17.3,9.1)); if(q>1.-uRainS*.03){ vec2 o=(vec2(h12(cell+3.),h12(cell+8.))-.5)*.6; float r=length(w*2.4-cell-.5-o); v-=.55*exp(-r*r*26.); } }
  vec2 e=smoothstep(vec2(0.),vec2(.05),vUv)*smoothstep(vec2(1.),vec2(.95),vUv); float k=e.x*e.y; h*=mix(.9,1.,k); v*=mix(.9,1.,k); gl_FragColor=vec4(clamp(h,-.6,.6),clamp(v,-4.,4.),min(f,1.6),1.); }`;

const VERT = /* glsl */`
uniform float uTime; uniform sampler2D tShore,tSim; uniform vec4 uSim; varying vec3 vW; varying vec3 vS; varying float vD;
${WGLSL}
void main(){ vec3 p=position; p.xz+=floor(cameraPosition.xz*4.)/4.; float d=(textureLod(tShore,p.xz/${WORLD.toFixed(1)}+.5,0.).r*255.-128.)*.1; if(abs(p.x)>1278.||abs(p.z)>1278.)d=12.7; float dd=d>12.?60.:d*2.2; float cd=length(position.xz);
  vec3 s=swell(p.xz,swellAmp(dd),uTime)*smoothstep(420.,60.,cd)*smoothstep(-.2,.8,d); vec2 u=(p.xz-uSim.xy)/uSim.z+.5; if(all(greaterThan(u,vec2(.002)))&&all(lessThan(u,vec2(.998)))) s.x+=textureLod(tSim,u,0.).r*smoothstep(.5,.42,max(abs(u.x-.5),abs(u.y-.5)));
  p.y=s.x; vW=p; vS=s; vD=dd; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;

const FRAG = /* glsl */`
#include <common>
varying vec3 vW; varying vec3 vS; varying float vD; uniform sampler2D tShore,tSim,tRefl,tFlow,tWater; uniform vec4 uSim; uniform mat4 uReflVP; uniform vec3 uDeep,uShallow; uniform float uClarity;
${LIGHTING}
${WGLSL}
float shore(vec2 w){ if(abs(w.x)>1278.||abs(w.y)>1278.) return 12.7; return (texture2D(tShore,w/WORLD+.5).r*255.-128.)*.1; }
vec4 W(vec2 u){vec4 t=texture2D(tWater,u);return vec4((t.xy*255.-128.)/127.,t.zw);}
void main(){
  vec3 V=cameraPosition-vW; float dist=length(V); V/=dist; float d=shore(vW.xz); if(d<-.6) discard;
  // ---- currents carry the ripples: two-phase flow mapping through the solved velocity field
  vec2 fl=(texture2D(tFlow,vW.xz/WORLD+.5).rg*255.-128.)/127.; float P=6.5; float t0=fract(uTime/P),t1=fract(uTime/P+.5); float bl=abs(t0*2.-1.); vec2 p0=vW.xz-fl*t0*P*.42,p1=vW.xz-fl*t1*P*.42+3.7; vec2 wind=vec2(.21,.13)*uTime;
  vec2 dn=vec2(0.); float hf=0.; float open=smoothstep(3.,40.,vD); 
  vec4 a=mix(W(p0/3.1+wind*.10),W(p1/3.1+wind*.10),bl),b=mix(W(p0.yx/9.3-wind*.035),W(p1.yx/9.3-wind*.035),bl),c=W(vW.xz/31.+wind*.012),e=mix(W(p0/.97-wind*.21),W(p1/.97-wind*.21),bl);
  float k=1.+uRain*.7; float f3=smoothstep(26.,3.,dist),f1=smoothstep(120.,14.,dist),f2=smoothstep(420.,50.,dist);
  float calm=.62+.75*smoothstep(.35,.75,texture2D(tNoise,vW.xz*.011+wind*.004).r); k*=calm;
  dn+=a.xy*.115*f1*k+b.yx*.12*f2*k*(.7+.6*open)+c.xy*.075*(.4+.9*open)*k+e.xy*.06*f3*k; hf=a.z*.4+b.z*.6;
  vec3 S=swell(vW.xz,swellAmp(vD),uTime); dn+=S.yz*smoothstep(700.,60.,dist)*.9;
  // ---- live wave simulation
  float foam=0.; vec2 u=(vW.xz-uSim.xy)/uSim.z+.5; float inS=smoothstep(.5,.44,max(abs(u.x-.5),abs(u.y-.5))); if(inS>0.){ float q=1./1024.; vec4 s0=texture2D(tSim,u); float hx=texture2D(tSim,u+vec2(q,0.)).r-texture2D(tSim,u-vec2(q,0.)).r,hz=texture2D(tSim,u+vec2(0.,q)).r-texture2D(tSim,u-vec2(0.,q)).r; dn+=vec2(hx,hz)/(2.*uSim.z*q)*inS*1.15; foam=s0.b*inS; }
  if(uRain>.02&&dist<45.){ for(int i=0;i<2;i++){ vec2 c2=vW.xz*(i==0?2.1:3.7)+float(i)*7.3; vec2 ic=floor(c2),fc=fract(c2)-.5; float h=hash12(ic+float(i)*9.),tt=fract(uTime*(1.1+.5*h)+h*9.); vec2 o=fc-(vec2(hash12(ic+4.),hash12(ic+6.))-.5)*.55; float r=length(o); dn+=o/max(r,.01)*sin((r-tt*.45)*46.)*smoothstep(.10,.0,abs(r-tt*.45))*(1.-tt)*.55*uRain*step(h,uRain)*smoothstep(45.,8.,dist); } }
  float var=(.0065*(1.-f1)+.008*(1.-f2)+.004*(1.-f3))*k*k; vec3 N=normalize(vec3(-dn.x,1.,-dn.y)); float nv=dot(N,V); if(nv<.02){N=normalize(N+V*(.03-nv));nv=.03;}
  float rough=sqrt(.0028+var*1.6+uRain*.004);
  // ---- reflection: march the mirrored ray to the nearest facade, then look it up in the mirrored render
  vec3 R=reflect(-V,N); R.y=max(R.y,.015); float D=clamp(max(d,1.5)*1.5+3.,4.,60.); vec3 hit=vW+R*D; vec4 c4=uReflVP*vec4(hit.x,-hit.y,hit.z,1.); vec2 ruv=c4.xy/c4.w*.5+.5; vec3 sky=textureLod(tSkyCube,R,rough*4.).rgb; float edge=smoothstep(0.,.04,ruv.x)*smoothstep(1.,.96,ruv.x)*smoothstep(1.,.95,ruv.y)*smoothstep(0.,.03,ruv.y)*step(0.,c4.w);
  float sp=rough*(.16+.10*smoothstep(5.,90.,dist)); vec3 rc=vec3(0.); float ws=0.; float jn=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5; for(int i=-3;i<=3;i++){ float o=(float(i)+jn*.9)/3.; float w=exp(-o*o*1.8); rc+=min(texture2D(tRefl,clamp(ruv+vec2(o*sp*.12,o*sp),.002,.998)).rgb,vec3(30.))*w; ws+=w; } rc/=ws; vec3 refl=mix(sky,rc,edge);
  float F=.02+.98*pow(1.-nv,5.)/(1.+rough*4.); F=clamp(F*.96,0.,1.);
  // ---- the body of the water: turquoise single scattering, brighter where light enters
  float sv=skyVisibility(vW+vec3(0.,.4,0.),vec3(0.,1.,0.)),sh=sunShadow(vW,vec3(0.,1.,0.)); vec3 L=uSunDir; float nl=max(dot(N,L),0.);
  vec3 bounce=vec3(.50,.36,.25)*(uSunCol*(.018+.04*L.y)*(.4+.6*sv)+skyIrradiance(vec3(0.,1.,0.))*.16*(1.-sv*.5)); vec3 amb=skyIrradiance(vec3(0.,1.,0.))*sv+bounce; 
  float turb=texture2D(tNoise,vW.xz*.017-fl*uTime*.004).r*.6+texture2D(tNoise,vW.xz*.0043+fl*uTime*.001).g*.6-.1; vec3 body=mix(uDeep,uShallow,clamp(.18+.34*turb+.50*smoothstep(2.6,.2,d)+(hf-.5)*.35,0.,1.));
  float sss=pow(max(dot(V,normalize(vec3(-L.x,.12,-L.z))),0.),4.)*max(0.,.35+vS.x*3.+dn.x*L.x*2.+dn.y*L.z*2.); vec3 scat=body*(amb*1.15+uSunCol*sh*(.13*sqrt(max(L.y,0.))+.10*nl+.10*sss)); scat+=body*lampLight(vW,vec3(0.,1.,0.))*.42;
  // ---- submerged walls and steps show through the first metre
  vec3 T=refract(-V,N,.75); float hl=max(length(T.xz),.05); vec2 hd=T.xz/hl; float ap=(d-shore(vW.xz+hd*.6))/.6; float path=max(d,0.)/max(ap,.04)/hl; float op=1.-exp(-uClarity*min(path,30.)-.10); 
  // ---- sun and moon glitter
  vec3 H=normalize(V+L); float al=max(rough*rough*1.6,.0011); float spec=D_GGX(max(dot(N,H),0.),al)*V_Smith(max(nv,.05),max(nl,.02),al)*(.02+.98*pow(1.-max(dot(V,H),0.),5.))*nl; vec3 gl=uSunCol*min(spec,uKeyIsMoon>.5?6.:26.)*sh;
  // ---- foam: wakes, wash against stone, wind streaks
  float cells=mix(W(p0/1.9).w,W(p1/1.9).w,bl)*.6+W(vW.xz/.73+wind*.05).w*.4; float lap=.5+.5*sin(uTime*1.25+texture2D(tNoise,vW.xz*.05).r*18.); float edgeF=smoothstep(.34+.16*lap,.02,d)*(.30+.55*cells)*.62; float wf=smoothstep(.10,.95,foam*(.45+1.1*cells)+foam*foam*.35); float ff=clamp(wf*.85+edgeF*.55,0.,.92);
  vec3 fc=vec3(.80,.84,.80)*(amb*.9+uSunCol*sh*(.06+.24*max(L.y,0.)+.12*nl)+lampLight(vW,vec3(0.,1.,0.)));
  vec3 col=scat*(1.-F)*op+refl*F+gl; float A=1.-(1.-F)*(1.-op); col=mix(col,fc,ff); A=mix(A,1.,ff); 
  vec3 fog=applyFog(col/max(A,1e-3),vW); gl_FragColor=vec4(max(fog*A,0.),A);
}`;

export class Water {
  constructor(renderer, { shore, flow, water, simSize = 150 }) {
    this.r = renderer; this.size = simSize; this.visible = true; this.boats = []; this.drops = []; this.acc = 0; const hf = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }; this.a = new THREE.WebGLRenderTarget(1024, 1024, hf); this.b = new THREE.WebGLRenderTarget(1024, 1024, hf);
    this.u = { ...G, tShore: { value: shore }, tFlow: { value: flow }, tWater: { value: water }, tSim: { value: this.a.texture }, uSim: { value: new THREE.Vector4(0, 0, simSize, 0) }, tRefl: { value: null }, uReflVP: { value: new THREE.Matrix4() }, uDeep: { value: new THREE.Vector3(.012, .098, .076) }, uShallow: { value: new THREE.Vector3(.086, .228, .178) }, uClarity: { value: 1.5 }, uChop: { value: .06 } }; G.tShore.value = shore; G.tWater.value = water;
    const R = 190, S = 400, pos = [], idx = []; for (let j = 0; j <= R; j++) { const t = j / R, r = j === 0 ? 0 : .25 + 46 * t * t + 4200 * t ** 7; for (let i = 0; i < S; i++) { const a = ((i + (j % 2) * .5) / S) * Math.PI * 2; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); } } for (let j = 0; j < R; j++) for (let i = 0; i < S; i++) { const a = j * S + i, b = j * S + (i + 1) % S, c = a + S, d = b + S; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, transparent: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, depthWrite: true });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; this.mesh.userData.pass = { main: this.mat, refl: null, depth: null };
    const v4 = (n) => Array.from({ length: n }, () => new THREE.Vector4()); this.su = { tS: { value: null }, tShore: { value: shore }, uShift: { value: new THREE.Vector2() }, uCentre: { value: new THREE.Vector2() }, uSize: { value: simSize }, uDt: { value: 1 / 60 }, uRainS: { value: 0 }, uT: { value: 0 }, uBA: { value: v4(12) }, uBB: { value: v4(12) }, uBC: { value: v4(12) }, uNB: { value: 0 }, uDrop: { value: v4(8) }, uDropF: { value: new Array(8).fill(0) } };
    const V = `varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`, M = (f, u) => new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false }); this.sm = M(SIM, this.su);
    this.pu = { tS: { value: null }, uP: { value: v4(4) }, uSim: this.u.uSim }; this.pm = M(`varying vec2 vUv; uniform sampler2D tS; uniform vec4 uP[4]; uniform vec4 uSim; void main(){int i=int(vUv.x*4.);vec2 u=(uP[i].xy-uSim.xy)/uSim.z+.5;gl_FragColor=vec4(texture2D(tS,u).r,0.,0.,1.);}`, this.pu); this.prt = new THREE.WebGLRenderTarget(4, 1, { type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.probe = new Float32Array(16); this.pbuf = new Float32Array(16);
    this.scene = new THREE.Scene(); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.scene.add(this.q); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.c = new THREE.Vector2(1e6, 1e6);
  }
  /** boats: [{x,z,yaw,len,beam,draft,speed}] ; wakes come from hull motion between steps */
  step(dt, focus, boats, probes) {
    const r = this.r, old = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; const tx = this.size / 1024, nx = Math.round(focus.x / tx) * tx, nz = Math.round(focus.z / tx) * tx; this.acc = Math.min(this.acc + dt, .05); let first = true; const B = boats.slice().sort((a, b) => (a.x - focus.x) ** 2 + (a.z - focus.z) ** 2 - (b.x - focus.x) ** 2 - (b.z - focus.z) ** 2).filter((b) => Math.hypot(b.x - focus.x, b.z - focus.z) < this.size * .52).slice(0, 12); const n = Math.floor(this.acc / (1 / 60) + 1e-4);
    for (let k = 0; k < n; k++) { this.acc -= 1 / 60; const s = this.su; s.uT.value = G.uTime.value + k / 60; s.uRainS.value = G.uRain.value; s.uShift.value.set(first ? (nx - this.c.x) / this.size : 0, first ? (nz - this.c.y) / this.size : 0); if (first) { this.c.set(nx, nz); s.uCentre.value.copy(this.c); }
      B.forEach((b, i) => { const p = b._w || (b._w = { x: b.x, z: b.z, yaw: b.yaw }), t = (k + 1) / n; let x0 = p.x, z0 = p.z, y0 = p.yaw; if (Math.hypot(b.x - x0, b.z - z0) > 3) { x0 = b.x; z0 = b.z; y0 = b.yaw; } const L = (a, c, q) => a + (c - a) * q, f = 1 / (n - k); const x1 = L(x0, b.x, f), z1 = L(z0, b.z, f), y1 = L(y0, b.yaw, Math.abs(b.yaw - y0) > 1 ? 1 : f); s.uBA.value[i].set(x1, z1, x0, z0); s.uBB.value[i].set(-Math.sin(y1), -Math.cos(y1), -Math.sin(y0), -Math.cos(y0)); s.uBC.value[i].set(b.len / 2, b.beam / 2, b.draft, b.speed); p.x = x1; p.z = z1; p.yaw = y1; }); s.uNB.value = B.length;
      for (let i = 0; i < 8; i++) { const d = first ? this.drops.shift() : null; if (d) { s.uDrop.value[i].set(d.x, d.z, d.r, d.a); s.uDropF.value[i] = d.f || 0; } else s.uDrop.value[i].z = 0; } s.tS.value = this.a.texture; this.q.material = this.sm; r.setRenderTarget(this.b); r.render(this.scene, this.cam); [this.a, this.b] = [this.b, this.a]; first = false; }
    this.u.tSim.value = this.a.texture; this.u.uSim.value.set(this.c.x, this.c.y, this.size, 0);
    if (probes && !this.reading) { probes.forEach((p, i) => this.pu.uP.value[i].set(p[0], p[1], 0, 0)); this.pu.tS.value = this.a.texture; this.q.material = this.pm; r.setRenderTarget(this.prt); r.render(this.scene, this.cam); if (this.syncProbe) { r.readRenderTargetPixels(this.prt, 0, 0, 4, 1, this.probe); } else { this.reading = true; r.readRenderTargetPixelsAsync(this.prt, 0, 0, 4, 1, this.pbuf).then((b) => { this.probe.set(b); this.reading = false; }).catch(() => { this.reading = false; }); } }
    r.setRenderTarget(old); r.autoClear = ac;
  }
  reset() { const r = this.r, o = r.getRenderTarget(); for (const t of [this.a, this.b]) { r.setRenderTarget(t); r.setClearColor(0, 0); r.clear(); } r.setRenderTarget(o); }
  setReflection(tex, camera, m = camera) { this.u.tRefl.value = tex; this.u.uReflVP.value.multiplyMatrices(m.projectionMatrix, camera.matrixWorldInverse); }
}
