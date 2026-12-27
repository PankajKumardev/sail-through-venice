"""Tileable noise fields: 2D RGBA (weathering, water) and a 3D Perlin-Worley volume (clouds)."""
import numpy as np
from scipy.ndimage import zoom
r=np.random.default_rng(1797)
def vnoise2(n,f):
    g=r.random((f,f)); x=np.arange(n)*f/n; i=x.astype(int); t=x-i; t=t*t*t*(t*(t*6-15)+10)
    a=g[np.ix_(i%f,i%f)];b=g[np.ix_(i%f,(i+1)%f)];c=g[np.ix_((i+1)%f,i%f)];d=g[np.ix_((i+1)%f,(i+1)%f)]
    ty=t[:,None];tx=t[None,:]; return (a*(1-tx)+b*tx)*(1-ty)+(c*(1-tx)+d*tx)*ty
def fbm2(n,f,o,g=.52):
    s=0;a=1;w=0
    for k in range(o): s=s+a*vnoise2(n,f*2**k); w+=a; a*=g
    s/=w; lo,hi=np.percentile(s,[.5,99.5]); return np.clip((s-lo)/(hi-lo),0,1)
n=512
R=fbm2(n,5,7);Gc=fbm2(n,7,7);B=fbm2(n,11,6,.6);A=fbm2(n,32,4,.65)
np.stack([R,Gc,B,A],-1).__mul__(255).astype('uint8').tofile('public/data/noise2d.bin')
m=64
def vnoise3(f):
    g=r.random((f,)*3); x=np.arange(m)*f/m;i=x.astype(int);t=x-i;t=t*t*(3-2*t);out=0
    for dz in (0,1):
      for dy in (0,1):
        for dx in (0,1):
          w=(t if dz else 1-t)[:,None,None]*(t if dy else 1-t)[None,:,None]*(t if dx else 1-t)[None,None,:]
          out=out+w*g[np.ix_((i+dz)%f,(i+dy)%f,(i+dx)%f)]
    return out
def worley3(f):
    P=r.random((f,f,f,3)); c=np.arange(m)*f/m; Z,Y,X=np.meshgrid(c,c,c,indexing='ij'); best=np.full((m,)*3,9.)
    iz,iy,ix=Z.astype(int),Y.astype(int),X.astype(int)
    for a in(-1,0,1):
      for b in(-1,0,1):
        for d in(-1,0,1):
          p=P[(iz+a)%f,(iy+b)%f,(ix+d)%f]; q=(iz+a+p[...,0]-Z)**2+(iy+b+p[...,1]-Y)**2+(ix+d+p[...,2]-X)**2; best=np.minimum(best,q)
    return 1-np.clip(np.sqrt(best),0,1)
per=sum(vnoise3(4*2**k)*.5**k for k in range(4))/1.875
per=(per-per.min())/(per.max()-per.min())
w1=worley3(4)*.625+worley3(8)*.25+worley3(16)*.125
pw=np.clip((per-(1-w1)*.75)/(1-(1-w1)*.75+1e-3),0,1); pw=.45*per+.55*pw*1.5
det=worley3(6)*.6+worley3(12)*.28+worley3(24)*.12
v=np.stack([np.clip(pw,0,1),np.clip(det,0,1)],-1); print(v.reshape(-1,2).mean(0),v.reshape(-1,2).max(0))
(v*255).astype('uint8').tofile('public/data/noise3d.bin')
