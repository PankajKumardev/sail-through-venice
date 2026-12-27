import * as THREE from 'three';
import { G } from './globals.js';

/** Physically based sky: Rayleigh + Mie + ozone single scattering with a multiple-scattering lift, ray-marched clouds, stars and moon. */
const ATMO = /* glsl */`
const float RG=6360e3,RT=6460e3; const vec3 BR=vec3(5.802,13.558,33.1)*1e-6; const vec3 BO=vec3(.65,1.881,.085)*1e-6;
uniform float uHaze;
vec2 rs(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;if(h<0.)return vec2(1e9,-1e9);h=sqrt(h);return vec2(-b-h,-b+h);}
vec3 dens(float h){return vec3(exp(-h/8000.),exp(-h/1200.),max(0.,1.-abs(h-25000.)/15000.));}
vec3 ext(vec3 od){return exp(-(BR*od.x+vec3(4.44e-6*uHaze)*od.y+BO*od.z));}
vec3 odSun(vec3 p,vec3 s){float t=rs(p,s,RT).y;float dt=t/8.;vec3 o=vec3(0.);for(int i=0;i<8;i++){vec3 q=p+s*(float(i)+.5)*dt;o+=dens(length(q)-RG)*dt;}return o;}
vec3 atmosphere(vec3 d,vec3 s){
  vec3 o=vec3(0.,RG+60.,0.); float t=rs(o,d,RT).y; vec2 g=rs(o,d,RG); if(g.x>0.&&g.x<t)t=g.x;
  float mu=dot(d,s),pr=.0596831*(1.+mu*mu),gg=.78,pm=.1193662*(1.-gg*gg)*(1.+mu*mu)/((2.+gg*gg)*pow(1.+gg*gg-2.*gg*mu,1.5));
  vec3 L=vec3(0.),od=vec3(0.); float pt=0.;
  for(int i=0;i<30;i++){ float f=(float(i)+1.)/30.; float nt=t*f*f; float dt=nt-pt; vec3 p=o+d*(pt+dt*.5); pt=nt; float h=length(p)-RG; vec3 de=dens(h)*dt; od+=de*.5;
    float sh=smoothstep(-.02,.02,dot(normalize(p),s)+sqrt(max(0.,1.-pow(RG/(RG+max(h,0.)),2.))));
    vec3 T=ext(od+odSun(p,s))*sh; vec3 Tv=ext(od); vec3 sc=BR*de.x*pr+vec3(3.996e-6*uHaze)*de.y*pm;
    float ms=.055*smoothstep(-.14,.25,s.y); L+=sc*T+(BR*de.x+3.996e-6*uHaze*de.y)*Tv*ms*vec3(.92,.96,1.08)*exp(-max(0.,-s.y)*14.); od+=de*.5; }
  return L*22.;
}`;
const FS_VERT = `varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const LUTUV = /* glsl */`
vec2 lutUv(vec3 d){float e=asin(clamp(d.y,-1.,1.))/1.5707963;return vec2(atan(d.x,d.z)/6.2831853+.5,.5+.5*sign(e)*sqrt(abs(e)));}
vec3 lutDir(vec2 u){float a=(u.x-.5)*6.2831853,q=u.y*2.-1.,e=sign(q)*q*q*1.5707963;return vec3(sin(a)*cos(e),sin(e),cos(a)*cos(e));}`;

const CLOUD_FRAG = /* glsl */`
precision highp sampler3D; varying vec2 vUv; uniform sampler3D tN3; uniform sampler2D tLut,tNoise2; uniform vec3 uSun,uSunC; uniform float uT,uCover,uDens,uMoonK; uniform vec2 uOff;
${LUTUV}
vec3 cdir(vec2 u){float a=(u.x-.5)*6.2831853,e=u.y*u.y*1.5707963;return vec3(sin(a)*cos(e),sin(e),cos(a)*cos(e));}
const float B0=750.,B1=2300.;
float den(vec3 p,bool hi){ float h=(p.y-B0)/(B1-B0); if(h<0.||h>1.)return 0.; vec2 w=p.xz+uOff;
  float cov=textureLod(tNoise2,w*.0000165,0.).r*.6+textureLod(tNoise2,w*.000058+.3,0.).g*.4; cov=smoothstep(1.-uCover,1.-uCover+.38,cov);
  if(cov<=0.)return 0.; float prof=smoothstep(0.,.10,h)*smoothstep(1.,.35,h/(.35+.65*cov)); vec4 n=texture(tN3,vec3(w.x,p.y*1.2,w.y)*.00021);
  float d=n.r-(1.-cov*prof)*.95; if(d<=0.)return 0.; if(hi){float e=texture(tN3,vec3(w.x,p.y,w.y)*.00092+n.g*.05).g; d-=(1.-e)*.23*(1.-d);} return max(d,0.)*prof*uDens; }
float hg(float m,float g){return .0795775*(1.-g*g)/pow(1.+g*g-2.*g*m,1.5);}
void main(){
  vec3 d=cdir(vUv); float y=max(d.y,.004); float Rk=6360e3; float t0=sqrt(Rk*Rk*y*y+2.*Rk*B0+B0*B0)-Rk*y,t1=sqrt(Rk*Rk*y*y+2.*Rk*B1+B1*B1)-Rk*y; t1=min(t1,t0+9000.);
  float mu=dot(d,uSun); float ph=mix(hg(mu,.72),hg(mu,-.18),.42)+.06; vec3 zen=texture2D(tLut,lutUv(vec3(0.,1.,0.))).rgb,hor=texture2D(tLut,lutUv(normalize(vec3(d.x,.12,d.z)))).rgb;
  // coarse search, then fine steps once inside a cloud: crisp silhouettes without dithering noise
  float T=1.; vec3 L=vec3(0.); float dt=(t1-t0)/34.,df=dt*.16; float t=t0+dt*.5; float dist=0.,wsum=0.; bool fine=false; int empty=0;
  for(int i=0;i<170;i++){ if(T<.02||t>t1)break; vec3 p=d*t; p.y=p.y+t*t/(2.*Rk)*(1.-d.y*d.y); float s=den(p,fine);
    if(!fine){ if(s>0.){fine=true;empty=0;t-=dt*.8;}else t+=dt; continue; }
    if(s>0.){ empty=0;
      float od=0.; float st=90.; vec3 q=p; for(int j=0;j<5;j++){q+=uSun*st;od+=den(q,j<2)*st;st*=1.7;}
      float h=(p.y-B0)/(B1-B0); float beer=exp(-od*.016)*.72+exp(-od*.0035)*.28; vec3 sunL=uSunC*beer*ph*3.4*(1.-exp(-s*150.*.02-.35));
      vec3 am=mix(hor*.55,zen*1.05+hor*.28,h)*1.0; vec3 S=(sunL+am)*1.; float e=exp(-s*df*.010); L+=T*S*(1.-e); wsum+=T*(1.-e); dist+=T*(1.-e)*t; T*=e; } else if(++empty>10)fine=false;
    t+=df; }
  float a=1.-T; if(wsum>0.)dist/=wsum; float hz=exp(-dist*.000042); // aerial perspective pulls distant clouds into the horizon glow
  // high cirrus veil
  vec2 cu=d.xz/(d.y+.12)*.16+uOff*2e-6; float ci=texture2D(tNoise2,cu*vec2(.55,1.9)).r*.6+texture2D(tNoise2,cu*vec2(2.1,5.3)+.4).b*.4; ci=smoothstep(.52,.95,ci)*smoothstep(.02,.22,d.y)*.42;
  vec3 cc=uSunC*(hg(mu,.65)*1.5+.055)+zen*.8+hor*.25; vec3 o=L*hz+hor*a*(1.-hz)*.8; o+=cc*ci*T; a=a+ci*T*.8;
  float fade=smoothstep(.0,.035,d.y); gl_FragColor=vec4(o*fade,a*fade);
}`;

const DOME_FRAG = /* glsl */`
varying vec3 vD; uniform sampler2D tLut,tCA,tCB; uniform float uMix,uDisc,uNightK,uTime,uMoonPh,uExpose; uniform vec3 uSun,uMoon,uSunC;
${LUTUV}
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 stars(vec3 d){ vec3 c=vec3(0.); float s=170.; vec3 q=d*s,i=floor(q); for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 k=i+vec3(x,y,z); float h=h13(k); if(h>.9925){ vec3 o=vec3(h13(k+7.1),h13(k+3.7),h13(k+9.2)); vec3 p=normalize(k+o); float r=length(cross(d,p))*s; float m=pow((h-.9925)/.0075,7.)*1.5+.045; m*=.75+.25*sin(uTime*(2.+o.x*5.)+o.y*40.); c+=mix(vec3(1.,.82,.62),vec3(.68,.80,1.),o.z)*m*exp(-r*r*40.); } } return c; }
void main(){
  vec3 d=normalize(vD); vec3 e=vec3(d.x,max(d.y,0.),d.z); vec3 c=texture2D(tLut,lutUv(normalize(e+vec3(0.,.002,0.)))).rgb;
  float nk=uNightK; c+=vec3(.0042,.0068,.0135)*nk*(1.-.45*max(d.y,0.))+vec3(.020,.012,.006)*nk*exp(-max(d.y,0.)*7.);   // airglow and city glow
  float up=smoothstep(-.02,.03,d.y);
  if(uDisc>.5&&nk>.01) c+=stars(d)*nk*.55*up*smoothstep(0.,.25,d.y);
  float mm=dot(d,uMoon); float mr=acos(clamp(mm,-1.,1.)); vec3 moonC=vec3(1.,.95,.84); c+=moonC*nk*(.020*exp(-mr*16.)+.010*exp(-mr*4.));
  if(uDisc>.5&&mr<.03){ float r=mr/.0135; vec3 mx=normalize(cross(uMoon,vec3(0.,1.,0.))),my=cross(mx,uMoon); vec2 mu=vec2(dot(d,mx),dot(d,my))/.0135; float z=sqrt(max(0.,1.-dot(mu,mu))); float lit=smoothstep(-.12,.25,dot(vec3(mu,z),normalize(vec3(.55,.18,.8)))); float ma=.72+.28*sin(mu.x*4.2+sin(mu.y*5.1))*sin(mu.y*3.7+1.3); c+=moonC*smoothstep(1.03,.95,r)*lit*ma*1.5*nk; }
  if(uDisc>.5){ float sr=acos(clamp(dot(d,uSun),-1.,1.)); c+=uSunC*(smoothstep(.0085,.0068,sr)*26.+.35*exp(-sr*46.))*up; }
  if(d.y>0.){ float el=asin(clamp(d.y,0.,1.))/1.5707963; vec2 cu=vec2(atan(d.x,d.z)/6.2831853+.5,sqrt(el)); vec4 a=mix(texture2D(tCA,cu),texture2D(tCB,cu),uMix); c=c*(1.-min(a.a,1.))+a.rgb; }
  // below the horizon: dim sea and stone, so reflections and bounce stay believable
  if(d.y<0.){ vec3 g=c*vec3(.34,.36,.32); c=mix(c,g,smoothstep(0.,-.10,d.y)); }
  gl_FragColor=vec4(c*uExpose,1.);
}`;

export class Sky {
  constructor(renderer, noise3d, { cloudW = 2048, cloudH = 512 } = {}) {
    this.r = renderer; this.haze = 1.6; this.cover = 0.46; this.dens = 1; this.dirty = true; this.off = new THREE.Vector2(3100, 900);
    const hf = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping };
    this.lut = new THREE.WebGLRenderTarget(256, 160, hf); this.cl = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(cloudW, cloudH, hf)); this.k = 0; this.strip = 0; this.mix = 1;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.fs = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); this.fs.frustumCulled = false; this.fscene = new THREE.Scene(); this.fscene.add(this.fs); this.fscene.matrixWorldAutoUpdate = false;
    const mk = (f, u) => new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false });
    this.sun = new THREE.Vector3(0, 0.3, 1).normalize(); this.moon = new THREE.Vector3(0.3, 0.6, -0.6).normalize(); this.sunC = new THREE.Vector3(); this.key = new THREE.Vector3(); this.nightK = 0;
    this.mLut = mk(`varying vec2 vUv; uniform vec3 uSun; ${ATMO}${LUTUV} void main(){gl_FragColor=vec4(atmosphere(lutDir(vUv),uSun),1.);}`, { uSun: { value: this.sun }, uHaze: { value: 1 } });
    this.mCloud = mk(CLOUD_FRAG, { tN3: { value: noise3d }, tLut: { value: this.lut.texture }, tNoise2: G.tNoise, uSun: { value: this.key }, uSunC: { value: this.sunC }, uT: G.uTime, uCover: { value: .45 }, uDens: { value: 1 }, uOff: { value: this.off }, uMoonK: { value: 0 } });
    const du = { tLut: { value: this.lut.texture }, tCA: { value: this.cl[0].texture }, tCB: { value: this.cl[1].texture }, uMix: { value: 1 }, uSun: { value: this.sun }, uMoon: { value: this.moon }, uSunC: { value: new THREE.Vector3() }, uNightK: { value: 0 }, uTime: G.uTime, uMoonPh: { value: .5 }, uExpose: { value: 1 } }; this.du = du;
    const dome = (disc) => new THREE.ShaderMaterial({ vertexShader: `varying vec3 vD; void main(){vD=(modelMatrix*vec4(position,0.)).xyz;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*vD,1.);gl_Position=p.xyww;gl_Position.z*=.999999;}`, fragmentShader: DOME_FRAG, uniforms: { ...du, uDisc: { value: disc } }, side: THREE.DoubleSide, depthWrite: false });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), dome(1)); this.dome.frustumCulled = false; this.dome.renderOrder = 5; this.dome.userData.pass = { main: this.dome.material, refl: this.dome.material, depth: null };
    this.envScene = new THREE.Scene(); const e = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), dome(0)); e.frustumCulled = false; this.envScene.add(e);
    this.cube = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.cubeCam = new THREE.CubeCamera(0.1, 100, this.cube); G.tSkyCube.value = this.cube.texture;
  }
  pass(mat, target) { this.fs.material = mat; this.r.setRenderTarget(target); this.r.render(this.fscene, this.cam); }
  /** Direct sunlight after the atmosphere, evaluated on the CPU with the same coefficients. */
  sunTransmittance(y, haze) {
    const RG = 6360e3, RT = 6460e3, o = RG + 60, b = o * y, t = -b + Math.sqrt(Math.max(0, b * b - o * o + RT * RT)); let R = 0, M = 0, O = 0; const n = 24, dt = t / n;
    for (let i = 0; i < n; i++) { const s = (i + .5) * dt, h = Math.sqrt(o * o + s * s + 2 * o * s * y) - RG; if (h < 0) return [0, 0, 0]; R += Math.exp(-h / 8000) * dt; M += Math.exp(-h / 1200) * dt; O += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * dt; }
    return [[5.802e-6, .65e-6], [13.558e-6, 1.881e-6], [33.1e-6, .085e-6]].map(([br, bo]) => Math.exp(-(br * R + 4.44e-6 * haze * M + bo * O)));
  }
  /** Real solar position for Venice (45.437N 12.335E). hour = local CEST clock, day = day of year. */
  setTime(hour, day = 152) {
    const rad = Math.PI / 180, lat = 45.437 * rad, B = (360 / 365) * (day - 81) * rad, eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B), solar = hour - 2 + 12.335 / 15 + eot / 60;
    const dec = 23.45 * rad * Math.sin(B), H = (solar - 12) * 15 * rad; const sy = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H);
    const e = -Math.cos(dec) * Math.sin(H), n = Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.sin(lat) * Math.cos(H); this.sun.set(e, sy, -n).normalize();
    const a = ((hour - 21.5) / 24) * Math.PI * 2; this.moon.set(Math.sin(a + 2.3) * .75, .42 + .24 * Math.cos(a), -Math.cos(a + 2.3) * .75).normalize(); this.dirty = true;
  }
  /** Push light state to the shared uniforms. overcast 0..1 dims and greys the key light. */
  apply(overcast = 0) {
    const y = this.sun.y, T = this.sunTransmittance(Math.max(y, -0.012), this.haze), day = THREE.MathUtils.smoothstep(y, -0.03, 0.04), night = 1 - THREE.MathUtils.smoothstep(y, -0.13, 0.03), mk = THREE.MathUtils.smoothstep(-y, 0.045, 0.14);
    const k = 19 * day * (1 - overcast * 0.93); this.nightK = 1 - THREE.MathUtils.smoothstep(y, -0.17, -0.02); this.du.uSunC.value.set(T[0], T[1], T[2]).multiplyScalar(22 * day * (1 - overcast));
    if (mk > 0.001) { G.uSunDir.value.copy(this.moon); G.uSunCol.value.set(.62, .78, 1.0).multiplyScalar(.30 * mk * (1 - overcast * .85)); G.uKeyIsMoon.value = 1; this.key.copy(this.moon); this.sunC.set(.6, .75, 1).multiplyScalar(.10 * mk); }
    else { G.uSunDir.value.copy(this.sun); if (this.sun.y < .05) { G.uSunDir.value.y = .05; G.uSunDir.value.normalize(); } G.uSunCol.value.set(T[0], T[1], T[2]).multiplyScalar(k); G.uKeyIsMoon.value = 0; this.key.copy(this.sun); this.sunC.set(T[0], T[1], T[2]).multiplyScalar(20 * THREE.MathUtils.smoothstep(y, -.10, .02) * (1 - overcast * .8)); if (y < 0) { const w = Math.exp(y * 26); this.sunC.set(1.0, .36, .20).multiplyScalar(5 * w); } }
    G.uNight.value = Math.max(night, overcast * 0.18); this.du.uNightK.value = this.nightK * (1 - overcast * .7); this.mLut.uniforms.uHaze.value = this.haze; this.mCloud.uniforms.uCover.value = this.cover; this.mCloud.uniforms.uDens.value = this.dens; this.over = overcast;
    this.du.uExpose.value = 1 - overcast * .30;
  }
  /** full = render everything this frame (start-up, offline capture) */
  update(dt, full = false) {
    const r = this.r, old = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; this.off.x += dt * 14; this.off.y += dt * 5;
    if (this.dirty || full) { this.pass(this.mLut, this.lut); this.dirty = false; }
    const S = 24, tgt = this.cl[(this.k + 2) % 3];
    if (full) { for (const c of this.cl) this.pass(this.mCloud, c); this.mix = 1; this.strip = 0; } else {
      const w = tgt.width / S; tgt.scissorTest = true; tgt.scissor.set(Math.floor(this.strip * w), 0, Math.ceil(w), tgt.height); this.pass(this.mCloud, tgt); tgt.scissorTest = false; this.strip++; this.mix = Math.min(1, this.strip / S);
      if (this.strip >= S) { this.strip = 0; this.k = (this.k + 1) % 3; this.mix = 0; }
    }
    this.du.tCA.value = this.cl[this.k].texture; this.du.tCB.value = this.cl[(this.k + 1) % 3].texture; this.du.uMix.value = this.mix; this.fc = (this.fc || 0) + 1;
    if (full || this.fc % 6 === 0) this.cubeCam.update(r, this.envScene);
    r.setRenderTarget(old); r.autoClear = ac;
  }
}
