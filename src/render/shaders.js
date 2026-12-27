import * as THREE from 'three';
import { G, WORLD } from './globals.js';

/** Lighting model shared by the city, the boats and the water. */
export const LIGHTING = /* glsl */`
#ifndef PI
#define PI 3.141592653589793
#endif
#define WORLD ${WORLD.toFixed(1)}
uniform float uTime,uNight,uWet,uRain,uFogSun,uKeyIsMoon;
uniform vec3 uSunDir,uSunCol,uLampCol; uniform vec4 uFog;
uniform samplerCube tSkyCube;
uniform sampler2D tSkyVis,tLamp,tNoise;
uniform highp sampler2DShadow tShadow; uniform mat4 uShadowMat[4]; uniform vec4 uShadowTexel;
float hash12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float sat(float x){return clamp(x,0.,1.);}
vec2 worldUv(vec3 p){return p.xz/WORLD+.5;}
/* Baked irradiance volume: sky visibility at 4 heights above every point of the city */
float skyVisibility(vec3 wp,vec3 n){
  vec2 uv=worldUv(wp+vec3(n.x,0.,n.z)*1.8);
  if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) return 1.;
  vec4 v=texture2D(tSkyVis,uv); float h=wp.y+max(n.y,0.)*.5;
  float r=h<6.?mix(v.x,v.y,sat((h-.5)/5.5)):h<12.?mix(v.y,v.z,(h-6.)/6.):h<18.?mix(v.z,v.w,(h-12.)/6.):mix(v.w,1.,sat((h-18.)/10.));
  return r;
}
float shadowTap(vec2 uv,float z){return texture(tShadow,vec3(uv,z));}
float sunShadow(vec3 wp,vec3 n){
  for(int c=0;c<4;c++){
    float tx=c==0?uShadowTexel.x:c==1?uShadowTexel.y:c==2?uShadowTexel.z:uShadowTexel.w;
    vec4 s=uShadowMat[c]*vec4(wp+n*tx*1.6+uSunDir*tx*.6,1.);
    vec2 cell=vec2(c==1||c==3?.5:0.,c>=2?.5:0.); vec2 l=(s.xy-cell)*2.;
    if(l.x>.012&&l.x<.988&&l.y>.012&&l.y<.988&&s.z<1.){
      vec2 px=vec2(1./4096.); float z=s.z;
      #ifdef CHEAP
      return shadowTap(s.xy,z);
      #else
      float w=c==0?2.2:c==1?1.5:1.1; vec2 o=px*w;
      float r=shadowTap(s.xy,z)*4.;
      r+=(shadowTap(s.xy+vec2(o.x,0.),z)+shadowTap(s.xy-vec2(o.x,0.),z)+shadowTap(s.xy+vec2(0.,o.y),z)+shadowTap(s.xy-vec2(0.,o.y),z))*2.;
      r+=shadowTap(s.xy+o,z)+shadowTap(s.xy-o,z)+shadowTap(s.xy+vec2(o.x,-o.y),z)+shadowTap(s.xy+vec2(-o.x,o.y),z);
      return r/16.;
      #endif
    }
  }
  return 1.;
}
vec3 skyIrradiance(vec3 n){return textureLod(tSkyCube,n,5.).rgb;}
vec3 lampLight(vec3 wp,vec3 n){
  vec4 l=texture2D(tLamp,worldUv(wp)); if(uNight<.01||l.r<.004) return vec3(0.);
  vec3 d=normalize(vec3(l.g*2.-1.,.35+max(3.2-wp.y,-2.)*.22,l.b*2.-1.)+1e-4);
  float h=exp(-pow((wp.y-2.6)/5.,2.));
  return uLampCol*l.r*l.r*h*(.25+.75*max(dot(n,d),0.))*uNight*3.2;
}
float D_GGX(float nh,float a){float a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(PI*d*d);}
float V_Smith(float nv,float nl,float a){float a2=a*a;return .5/(nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2)+1e-5);}
vec3 F_Schlick(vec3 f0,float vh){return f0+(1.-f0)*pow(1.-vh,5.);}
vec3 envBRDF(vec3 f0,float rough,float nv){ // Karis analytic fit
  vec4 c0=vec4(-1.,-.0275,-.572,.022),c1=vec4(1.,.0425,1.04,-.04),r=rough*c0+c1; float a=min(r.x*r.x,exp2(-9.28*nv))*r.x+r.y;
  vec2 ab=vec2(-1.04,1.04)*a+r.zw; return f0*ab.x+ab.y;
}
/* Height fog lit by the sky in the view direction, with forward scattering toward the sun */
vec3 applyFog(vec3 col,vec3 wp){
  vec3 v=wp-cameraPosition; float d=length(v); v/=d; float k=uFog.y,ky=k*v.y;
  float od=uFog.x*exp(-k*max(cameraPosition.y,0.))*(abs(ky*d)<1e-3?d:(1.-exp(-ky*d))/ky);
  float T=exp(-max(od,0.)); vec3 hd=normalize(vec3(v.x,max(v.y,0.)+.06,v.z));
  float mu=max(dot(v,uSunDir),0.); float ph=.25*pow(mu,6.)+.9*pow(mu,48.);
  vec3 ins=textureLod(tSkyCube,hd,3.).rgb*.92+uSunCol*ph*uFogSun*.12;
  return mix(ins,col,T);
}
/* full shading for opaque surfaces */
vec3 shade(vec3 wp,vec3 N,vec3 Ng,vec3 alb,float rough,float metal,float ao,float trans,float specOcc){
  vec3 V=normalize(cameraPosition-wp),L=uSunDir; float nv=max(dot(N,V),1e-3),nl=dot(N,L);
  vec3 f0=mix(vec3(.04),alb,metal),dif=alb*(1.-metal);
  float sv=skyVisibility(wp,Ng); float sh=1.;
  if(nl>0.||trans>0.) sh=sunShadow(wp,Ng*(dot(Ng,L)>0.?1.:-1.));
  vec3 H=normalize(V+L); float a=max(rough*rough,.003),nh=max(dot(N,H),0.),vh=max(dot(V,H),0.),NL=max(nl,0.);
  vec3 direct=dif/PI*NL; direct+=min(D_GGX(nh,a)*V_Smith(nv,NL,a),40.)*F_Schlick(f0,vh)*NL;
  if(trans>0.) direct+=dif/PI*trans*(pow(max(dot(V,-L),0.),3.)*1.6+.35*max(-nl,0.)+.15);
  vec3 col=direct*uSunCol*sh;
  // --- indirect: sky through the visibility volume + warm single-bounce from sunlit masonry and water
  float up=.5+.5*N.y; vec3 sky=skyIrradiance(normalize(N+vec3(0.,.25,0.)))*sv*mix(.45,1.,up);
  float sunUp=max(uSunDir.y,0.); vec3 bc=mix(vec3(.62,.42,.28),vec3(.50,.47,.36),up);
  vec3 bounce=bc*(uSunCol*(.018+.05*sat(sunUp*1.5))*(.35+.65*sv)+skyIrradiance(vec3(0.,1.,0.))*.20*(1.-sv*.6))*mix(1.35,.7,up);
  vec3 lamp=lampLight(wp,N);
  col+=dif*(sky+bounce)*ao+dif*lamp*ao;
  vec3 R=reflect(-V,N); float ry=R.y,hz=smoothstep(-.06,.42,ry+wp.y*.012); R.y=mix(R.y,abs(R.y),.5); float occ=mix(sv*sv,1.,sat(R.y*.5+.1))*specOcc*hz; // low rays meet facades and water before they meet the sky
  occ*=1.-.86*(1.-sh)*smoothstep(.25,.9,dot(R,L)); // whatever hides the sun hides its glare too
  vec3 es=textureLod(tSkyCube,R,sqrt(rough)*5.5).rgb*occ+bounce*max(1.-occ,0.)*mix(.28,.9,smoothstep(-.35,.12,ry))+lamp*.35;
  col+=es*envBRDF(f0,rough,nv)*ao;
  return col;
}
`;

export const NOISE_LIB = /* glsl */`
vec3 perturb(vec3 N,vec3 wp,vec2 uv,vec3 t,float k){
  vec3 dx=dFdx(wp),dy=dFdy(wp); vec2 ux=dFdx(uv),uy=dFdy(uv);
  vec3 r1=cross(dy,N),r2=cross(N,dx); vec3 T=r1*ux.x+r2*uy.x,B=r1*ux.y+r2*uy.y;
  float im=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20)); if(!(im<1e9)) return N;
  return normalize(T*(im*t.x*k)+B*(im*t.y*k)+N*max(t.z,.05));
}`;

const UBER_VERT = /* glsl */`
#include <common>
attribute vec4 color; attribute vec4 aux;
#ifdef INST
attribute vec4 iA,iB,iC,iD;
#endif
uniform float uTime,uWind;
varying vec3 vW; varying vec3 vN; varying vec2 vUv; varying vec4 vC; flat varying vec4 vX; varying vec3 vL; flat varying vec2 vI;
void main(){
  vec3 p=position,n=normal; vec4 c=vec4(color.rgb*color.rgb,color.a); vL=position; vec2 seed=vec2(0.);
  #ifdef INST
    float cs=cos(iA.w),sn=sin(iA.w); p*=iB.xyz; n/=iB.xyz;
    if(iB.w>=2.){ float q=iB.w*41.; float ro=.030*sin(uTime*.83+q)+.014*sin(uTime*1.9+q*2.3),pi=.010*sin(uTime*.61+q*1.7); p.y+=.030*sin(uTime*.72+q*1.3)+p.x*ro+p.z*pi; p.x-=p.y*ro; n.x-=n.y*ro; } p=vec3(cs*p.x+sn*p.z,p.y,-sn*p.x+cs*p.z); n=normalize(vec3(cs*n.x+sn*n.z,n.y,-sn*n.x+cs*n.z));
    p+=iA.xyz; seed=vec2(iB.w,iC.a);
    if(aux.w>1.5) c.rgb*=iD.rgb*iD.rgb; else if(aux.w>.5) c.rgb*=iC.rgb*iC.rgb;
  #endif
  vec4 w=modelMatrix*vec4(p,1.); n=normalize(mat3(modelMatrix)*n);
  float fx=aux.z/255.;
  if(fx>0.){ float t=uTime*(1.1+uWind); float ph=w.x*.35+w.z*.29+seed.x*6.; w.xyz+=fx*(.35+uWind)*vec3(sin(t*1.3+ph)+.5*sin(t*3.1+w.y*1.7+ph*2.),.35*sin(t*2.3+ph*1.7+w.x*2.),cos(t*1.1+ph*1.3)+.5*sin(t*2.7+w.x*1.9))*.12; }
  vW=w.xyz; vN=n; vUv=uv; vC=c; vX=aux; vI=seed;
  #ifdef INST
    if(aux.x<.5&&iC.a>.5&&aux.w>.5&&aux.w<1.5){ vX.x=2.; vUv=uv+iA.xz; }
  #endif
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

const UBER_FRAG = /* glsl */`
precision highp sampler2DArray;
#include <common>
varying vec3 vW; varying vec3 vN; varying vec2 vUv; varying vec4 vC; flat varying vec4 vX; varying vec3 vL; flat varying vec2 vI;
uniform sampler2DArray tAlb,tNrm; uniform sampler2D tLeaf; uniform float uOpacity;
#ifdef DEPTH
void main(){
  #ifdef LEAF
  if(vX.x>23.5&&vX.x<24.5&&texture2D(tLeaf,vUv).a<.45) discard;
  #endif
  gl_FragColor=vec4(1.);
}
#else
${LIGHTING}
${NOISE_LIB}
#if !defined(REFL)
uniform sampler2D tShore,tWater;
/* Gibigiana: sunlight bounced off moving water onto walls, arches and hulls. The wall point is traced back along the mirrored sun ray to the water. */
vec3 gibigiana(vec3 wp,vec3 N){
  float ly=max(uSunDir.y,.10); vec2 q=wp.xz+uSunDir.xz*min(wp.y/ly,26.); vec2 u=q/WORLD+.5; if(wp.y<.02||wp.y>13.) return vec3(0.); float d=(texture2D(tShore,u).r*255.-128.)*.1; if(d<.1) return vec3(0.);
  vec3 up=normalize(vec3(uSunDir.x,-ly,uSunDir.z)); float nl=max(dot(N,up),0.); if(nl<.01) return vec3(0.); float sh=sunShadow(vec3(q.x,.05,q.y),vec3(0.,1.,0.)); if(sh<.01) return vec3(0.);
  vec2 s=vec2(dot(wp.xz,vec2(-uSunDir.z,uSunDir.x)),wp.y*1.7); vec2 o1=(texture2D(tWater,q*.05+uTime*vec2(.017,.011)).rg-.5)*.55,o2=(texture2D(tWater,q*.09-uTime*vec2(.021,.014)).rg-.5)*.5; float a=texture2D(tWater,s*.17+o1+uTime*.012).a,b=texture2D(tWater,s*.23+o2-uTime*.016).a; float c=pow(clamp(min(a,b)*1.5+.35*a*b,0.,1.),1.7)*2.4+.10;
  float fr=.05+.62*pow(1.-ly,5.); return uSunCol*c*nl*sh*fr*exp(-wp.y*.10)*smoothstep(.1,1.2,d)*(1.-uRain*.8);
}
#endif
vec3 A(float l,vec2 uv){return texture(tAlb,vec3(uv,l)).rgb;}
vec4 NM(float l,vec2 uv){vec4 t=texture(tNrm,vec3(uv,l));vec2 n=t.xy*2.-1.;return vec4(n,sqrt(max(0.,1.-dot(n,n))),t.b);}
void main(){
  #ifdef REFL
  if(vW.y<.0) discard;
  #endif
  int m=int(vX.x+.5); vec3 N=normalize(vN); 
  #ifdef DOUBLE
  if(!gl_FrontFacing) N=-N;
  #endif
  vec3 Ng=N,alb=vC.rgb,emi=vec3(0.); float rough=.6,metal=0.,ao=1.,trans=0.,so=1.,alpha=1.; vec4 nt=vec4(0.,0.,1.,.6); float nk=1.; vec2 nuv=vUv;
  float wear=vC.a;
  if(m<=1){ // ---- lime plaster over brick, stained by a thousand years of acqua alta
    vec4 n1=texture2D(tNoise,vUv*.043),n2=texture2D(tNoise,vUv*.19+.37),n3=texture2D(tNoise,vUv*vec2(.9,.055)+.11);
    vec2 uv=vUv/(m==0?2.6:2.2); float l=float(m); vec3 det=A(l,uv)*2.;
    float low=smoothstep(7.,.4,vW.y); float thr=mix(.90,.50,sat(wear*(.30+.75*low)));
    float en=n1.r*.62+n2.g*.38+(det.g-1.)*.06; float ex=smoothstep(thr,thr+.02,en),rim=smoothstep(thr-.045,thr,en)*(1.-ex);
    vec3 tint=alb; float lum=dot(tint,vec3(.3,.6,.1));
    tint=mix(tint,mix(vec3(lum),tint,1.35)*.80,smoothstep(.45,.75,n1.g)*.55);          // older coats showing through
    tint=mix(tint,vec3(.62,.57,.49)*(.55+lum),smoothstep(.55,.85,n2.r)*.34*wear);       // bleached lime bloom
    vec3 pl=tint*mix(vec3(1.),det,.85);
    pl*=1.-.30*smoothstep(.52,.90,n3.b)*(.25+.75*wear)*smoothstep(.30,.72,n1.b*.6+n2.r*.4);                                 // rain streaks
    pl*=1.-.22*rim; pl=mix(pl,pl*vec3(.70,.66,.55),smoothstep(2.6,.6,vW.y)*.65*n2.b*1.5);
    vec2 bu=vUv/2.; vec3 br=A(2.,bu)*1.25*mix(vec3(1.),vec3(1.12,.92,.80),n1.b);
    alb=mix(pl,br,ex); vec4 na=NM(l,uv),nb=NM(2.,bu); nt=mix(na,nb,ex); nt.xy+=vec2(dFdx(en),dFdy(en))*-0.*rim; nk=mix(.8,1.25,ex); rough=nt.w; ao=1.-.35*rim;
  } else if(m==2){ vec2 uv=vUv/2.; vec4 n1=texture2D(tNoise,vUv*.05); alb=A(2.,uv)*vC.rgb*1.5*(.72+.56*n1.r); alb=mix(alb,vec3(.55,.5,.44)*.7,smoothstep(.62,.9,n1.g)*.35); nt=NM(2.,uv); rough=nt.w; nk=1.2; }
  else if(m==3){ vec2 uv=vUv/2.5; vec4 n1=texture2D(tNoise,vUv*.035),n2=texture2D(tNoise,vUv*.31); vec3 t=A(3.,uv); float g=dot(t,vec3(.3,.6,.1));
    alb=mix(vec3(g)*vec3(1.5,1.18,.95),t,.60+.25*n1.r)*vC.rgb*1.55*(.72+.55*n1.g); alb=mix(alb,vec3(.20,.18,.11)*(.5+g*3.),smoothstep(.56,.82,n1.b*.7+n2.r*.3)*.55); alb=mix(alb,vec3(.42,.38,.27)*(.4+g*3.),smoothstep(.66,.84,n2.g)*.35);
    nt=NM(3.,uv); rough=.88; nk=1.6; }
  else if(m==4||m==5){ vec2 uv=vUv/(m==4?3.:1.8); vec4 n1=texture2D(tNoise,vUv*.06),n2=texture2D(tNoise,vUv*vec2(.7,.09)); alb*=A(float(m),uv)*2.; alb*=mix(vec3(1.),vec3(.52,.50,.46),smoothstep(.50,.92,n2.g*.5+n1.r*.5)*wear*.72); nt=NM(float(m),uv); rough=nt.w*.9; nk=.7; }
  else if(m==6){ vec2 uv=vUv/3.4; vec4 n1=texture2D(tNoise,vUv*.05); alb*=A(6.,uv)*2.*(.75+.5*n1.r); nt=NM(6.,uv); rough=nt.w*.85; nk=.9; }
  else if(m==7){ vec2 uv=vUv/1.3; vec3 t=A(7.,uv)*2.; alb*=mix(vec3(1.),t,.8); vec4 n1=texture2D(tNoise,vUv*.4+vI.x*7.); alb=mix(alb,vec3(.30,.25,.19),smoothstep(.66,.8,n1.r)*wear*.8); nt=NM(7.,uv); rough=.62; }
  else if(m==8){ vec2 uv=vUv/1.6; alb*=A(8.,uv)*1.7; nt=NM(8.,uv); rough=nt.w; }
  else if(m==9){ alb*=A(9.,vUv/2.4)*1.6; nt=NM(9.,vUv/2.4); nk=.3; rough=mix(.55,.13,wear); }
  else if(m==10){ alb*=A(10.,vUv/2.5)*2.; nt=NM(10.,vUv/2.5); rough=.95; }
  else if(m==11){ vec4 n1=texture2D(tNoise,vUv*.05); alb*=mix(vec3(.55,.95,.35),vec3(1.05,1.1,.45),n1.r)*dot(A(11.,vUv/2.6),vec3(.4,.5,.1))*1.1; nt=NM(11.,vUv/2.6); rough=.95; }
  else if(m==12){ alb*=A(12.,vUv/1.4)*1.8; nt=NM(12.,vUv/1.4); rough=.95; }
  else if(m==21){ metal=1.; rough=mix(.65,.18,wear); }
  else if(m==22){ // ---- old, slightly uneven window glass over a dark interior
    vec2 q=vUv*2.3+vI.x*13.; vec4 n1=texture2D(tNoise,q*.12); N=normalize(N+vec3(n1.r-.5,(n1.g-.5)*.7,n1.b-.5)*.09); rough=.06; so=1.25;
    float r=fract(vI.x*17.31),cur=smoothstep(.55,.62,fract(vI.x*7.7))*smoothstep(.15,.0,abs(abs(vUv.x)-.3)); alb=mix(vec3(.010,.013,.014),vec3(.30,.28,.24),cur*.6);
    float lit=step(r,.10+.42*uNight)*smoothstep(.12,.55,uNight+r*.2); vec3 w=mix(vec3(1.,.50,.18),vec3(1.,.72,.42),fract(r*31.)); emi=w*lit*(.35+.9*fract(r*57.))*(.75+.5*n1.b)*1.35; }
  else if(m==23){ metal=1.; rough=mix(.5,.2,wear); alb*=vec3(1.,.72,.30); }
  else if(m==24){ vec4 t=texture2D(tLeaf,vUv); alpha=t.a;
    #ifdef REFL
    if(alpha<.45) discard;
    #else
    alpha=sat((alpha-.42)/max(fwidth(alpha),1e-3)+.5); if(alpha<.02) discard;
    #endif
    alb*=t.rgb*2.; alb=mix(alb,dot(alb,vec3(.25,.65,.1))*vec3(1.12,1.,.62),.38)*.74; rough=.55; trans=.5; }
  else if(m==25){ vec2 w=vUv*420.; alb*=.90+.10*sin(w.x)*sin(w.y)*smoothstep(12.,2.,distance(cameraPosition,vW)); rough=.9; trans=.12*(1.-wear); }
  else if(m==26){ rough=.5; trans=.18; alb=mix(alb,alb*vec3(1.1,.82,.75),.3); }
  else if(m==27){ // ---- gondola lacquer: seven coats of black
    vec4 n1=texture2D(tNoise,vUv*.8); rough=.10+.10*n1.b*(1.-wear*.5); so=.62; }
  else if(m==28){ emi=vC.rgb*(.12+uNight*9.); alb=vC.rgb*.6; rough=.25; }
  else if(m==29){ vec4 n1=texture2D(tNoise,vUv*.10),n2=texture2D(tNoise,vUv*vec2(.8,.07)); alb=mix(vec3(.17,.33,.27),vec3(.36,.52,.43),n1.r)*vC.rgb*1.3*(1.-.45*smoothstep(.5,.8,n2.g)); rough=.65; metal=.15; }
  else if(m==30){ vec2 c=vUv*28.; float h=hash12(floor(c)); vec3 g=mix(vec3(1.,.70,.24),vec3(.95,.58,.16),h); alb=vC.rgb*g; metal=.85; N=normalize(N+(vec3(h,fract(h*7.1),fract(h*13.7))-.5)*.22); rough=.32; }
  else if(m==31){ vec2 q=vUv/vec2(1.9,1.25); vec2 d=vec2(q.x+q.y,q.x-q.y); vec2 f=fract(d)-.5; float a=step(.36,max(abs(f.x),abs(f.y))); vec2 bl=floor(vUv/vec2(.42,.21)+vec2(.5*mod(floor(vUv.y/.21),2.),0.)); float hv=hash12(bl); float k=step(max(abs(f.x),abs(f.y)),.13);
    alb=mix(vec3(.80,.72,.64),vec3(.72,.42,.34),a)*(.86+.24*hv); alb=mix(alb,vec3(.42,.36,.32),k*.55); alb*=vC.rgb*A(4.,vUv/3.)*2.; rough=.7; }
  if(m>=20){ rough=m==20?mix(.85,.22,wear):rough; }
  #ifndef REFL
  float dist=distance(cameraPosition,vW);
  if(m<20){ nk*=smoothstep(140.,25.,dist)*.85+.15; N=perturb(N,vW,nuv,vec3(nt.xy,nt.z),nk); }
  #endif
  // ---- the tide line: algae, damp and salt on anything masonry that meets the lagoon
  if(m<=6){ float ty=vW.y+(texture2D(tNoise,vW.xz*.13+vW.y*.05).r-.5)*.34; 
    alb=mix(alb,vec3(.44,.42,.36)*(.4+dot(alb,vec3(.6))),smoothstep(1.55,.95,ty)*smoothstep(.35,.75,ty)*.38);
    float al=smoothstep(.62,.36,ty); alb=mix(alb,mix(vec3(.030,.048,.018),vec3(.075,.095,.028),texture2D(tNoise,vUv*.8).g),al*.93); rough=mix(rough,.34,al); alb*=1.-.45*smoothstep(.30,.02,vW.y); }
  // ---- rain
  if(uWet>.01&&m!=22&&m!=24){ float por=metal>.5?0.:sat(rough*1.2-.2); float up=smoothstep(.75,.98,Ng.y); float pud=up*smoothstep(.52,.60,texture2D(tNoise,vW.xz*.045).r)*uWet; alb*=1.-uWet*.42*por; rough=mix(rough,mix(rough*.5,.05,pud),uWet); N=normalize(mix(N,Ng,pud));
    if(pud>.05&&uRain>.05){ vec2 c=vW.xz*2.6; vec2 ic=floor(c),fc=fract(c)-.5; float h=hash12(ic),t=fract(uTime*1.3+h); vec2 o=fc-(vec2(h,fract(h*9.7))-.5)*.5; float r=length(o); float w=sin((r-t*.5)*42.)*smoothstep(.09,.0,abs(r-t*.5))*(1.-t); N=normalize(N+vec3(o.x,0.,o.y)/max(r,.01)*w*.5*uRain*pud); } }
  #ifndef REFL
  { vec3 dn=fwidth(N); rough=sqrt(sat(rough*rough+min(dot(dn,dn)*.35,.18))); }
  #endif
  vec3 col=shade(vW,N,Ng,alb,rough,metal,ao,trans,so)+emi+(vX.y/255.)*vC.rgb*uNight*3.;
  #ifndef REFL
  if(vW.y<13.&&m!=24) col+=alb*(1.-metal)*gibigiana(vW,N);
  #endif
  col=applyFog(col,vW);
  gl_FragColor=vec4(max(col,0.),alpha*uOpacity);
}
#endif`;

const cache = new Map();
/** pass: 'main' | 'refl' | 'depth' */
export function uberMaterial({ inst = false, leaf = false, double = false, pass = 'main' } = {}) {
  const key = [inst, leaf, double, pass].join();
  if (cache.has(key)) return cache.get(key);
  const defines = {};
  if (inst) defines.INST = 1; if (leaf) defines.LEAF = 1; if (double || leaf) defines.DOUBLE = 1;
  if (pass === 'refl') { defines.REFL = 1; defines.CHEAP = 1; } if (pass === 'depth') defines.DEPTH = 1;
  const m = new THREE.ShaderMaterial({
    name: 'uber-' + key, defines, vertexShader: UBER_VERT, fragmentShader: UBER_FRAG,
    uniforms: { ...G, uOpacity: { value: 1 } }, side: double || leaf ? THREE.DoubleSide : THREE.FrontSide,
  });
  if (leaf && pass === 'main') m.alphaToCoverage = true;
  if (pass === 'depth') { m.colorWrite = false; m.side = THREE.DoubleSide; m.polygonOffset = true; m.polygonOffsetFactor = 1.6; m.polygonOffsetUnits = 2; }
  cache.set(key, m); return m;
}
/** Give a mesh its material for each render pass. */
export function dress(mesh, opts = {}) {
  mesh.userData.pass = { main: uberMaterial({ ...opts, pass: 'main' }), refl: opts.noRefl ? null : uberMaterial({ ...opts, pass: 'refl' }), depth: opts.noShadow ? null : uberMaterial({ ...opts, pass: 'depth' }) };
  mesh.material = mesh.userData.pass.main; return mesh;
}
/** typed arrays from Geo.pack() -> BufferGeometry */
export function toGeometry(k) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(k.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(k.normal, 4, true));
  g.setAttribute('uv', new THREE.BufferAttribute(k.uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(k.color, 4, true));
  g.setAttribute('aux', new THREE.BufferAttribute(k.aux, 4, false));
  g.setIndex(new THREE.BufferAttribute(k.index, 1));
  return g;
}
export function meshFrom(geo, opts = {}) { return dress(new THREE.Mesh(toGeometry(geo.pack ? geo.pack() : geo), null), opts); }
