"""Tileable wind-ripple field synthesised from a directional Phillips-like spectrum. RG = slope, B = height, A = foam cells."""
import numpy as np
from scipy import ndimage as ndi
r=np.random.default_rng(1723);n=512;k=np.fft.fftfreq(n)*n;KX,KY=np.meshgrid(k,k);K=np.hypot(KX,KY)+1e-9
th=np.arctan2(KY,KX);S=np.exp(-(5.0/K)**2)*K**-3.35*(.35+.65*np.cos(th-.5)**2)*np.exp(-(K/150)**2);S[K>200]=0
H=np.fft.ifft2((r.normal(size=(n,n))+1j*r.normal(size=(n,n)))*np.sqrt(S));h=H.real;
Hk=np.fft.fft2(h);gx=np.fft.ifft2(1j*KX*Hk).real;gy=np.fft.ifft2(1j*KY*Hk).real;s=np.std(gx)+np.std(gy);gx/=s*2.6;gy/=s*2.6;h=(h-h.min())/(h.max()-h.min())
P=r.random((90,2))*n;d=np.full((n,n),1e9);d2=d.copy();Y,X=np.mgrid[:n,:n]
for p in P:
    q=np.hypot((X-p[0]+n/2)%n-n/2,(Y-p[1]+n/2)%n-n/2);m=q<d;d2=np.where(m,d,np.minimum(d2,q));d=np.where(m,q,d)
c=np.clip(1-(d2-d)/9.,0,1)**1.5
f=np.stack([gx*127+128,gy*127+128,h*255,c*255],-1);np.clip(f,0,255).astype('uint8').tofile('public/data/water.bin');print(np.std(gx),np.abs(gx).max())
