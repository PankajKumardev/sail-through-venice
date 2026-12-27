"""Fetch CC0 Poly Haven surfaces and bake them into engine layers.
 alb_NN.webp : RGB albedo. Tintable layers are normalised so their mean is mid-grey and colour comes from the building.
 nrm_NN.webp : RG = tangent normal (GL), B = roughness."""
import requests, io, os, json, numpy as np
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
H={'User-Agent':'SailThroughVenice/1.0'}
# name, asset, tintable, residual chroma, contrast, size in metres
LAYERS=[
 ('plaster','blue_plaster_weathered',True,0.0,1.0,2.6),
 ('plasterPeel','white_rough_plaster',True,0.25,0.85,2.2),
 ('brick','medieval_red_brick',False,1.0,1.0,2.0),
 ('roof','clay_roof_tiles_02',False,1.0,1.0,2.5),
 ('stone','concrete_wall_003',True,0.35,0.6,3.0),
 ('ashlar','marble_01',True,0.25,1.1,1.8),
 ('paving','cobblestone_pavement',True,0.35,1.0,3.4),
 ('paintedWood','distressed_painted_planks',True,0.35,1.0,2.1),
 ('oldWood','weathered_planks',False,1.0,1.1,2.0),
 ('mahogany','rosewood_veneer1',False,1.0,1.0,2.4),
 ('moss','concrete_moss',False,1.0,1.0,2.5),
 ('grass','leafy_grass',False,1.0,1.0,2.6),
 ('bark','bark_willow',False,1.0,1.0,1.4),
]
os.makedirs('public/tex',exist_ok=True); os.makedirs('data/raw/tex',exist_ok=True)
def get(a,m):
    p=f'data/raw/tex/{a}_{m}.jpg'
    if not os.path.exists(p):
        r=requests.get(f'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{a}/{a}_{m}_1k.jpg',headers=H,timeout=90)
        if r.status_code!=200: return None
        open(p,'wb').write(r.content)
    return Image.open(p).convert('RGB').resize((1024,1024),Image.LANCZOS)
def bake(i):
    n,a,tint,chroma,con,size=LAYERS[i]
    d=get(a,'diff'); nr=get(a,'nor_gl'); ro=get(a,'rough') or get(a,'arm')
    assert d and nr and ro,(a,bool(d),bool(nr),bool(ro))
    x=np.asarray(d,float)/255; lin=np.where(x<=.04045,x/12.92,((x+.055)/1.055)**2.4)
    if tint:
        m=lin.reshape(-1,3).mean(0); q=lin/m
        g=(q@[.2126,.7152,.0722])[...,None]; q=g+(q-g)*chroma
        lin=.5*np.clip(1+(q-1)*con,0.02,2.0)
    out=np.where(lin<=.0031308,lin*12.92,1.055*np.clip(lin,0,None)**(1/2.4)-.055)
    Image.fromarray((np.clip(out,0,1)*255+.5).astype('uint8')).save(f'public/tex/alb_{i:02d}.webp',quality=90,method=5)
    N=np.asarray(nr).copy(); R=np.asarray(ro)
    N[...,2]=R[...,1]
    Image.fromarray(N).save(f'public/tex/nrm_{i:02d}.webp',quality=92,method=5)
    return n,tuple(np.round(lin.reshape(-1,3).mean(0),3)),R[...,1].mean()/255
with ThreadPoolExecutor(6) as ex:
    for r in ex.map(bake,range(len(LAYERS))): print(r)
json.dump([{'name':l[0],'asset':l[1],'tint':l[2],'size':l[5]} for l in LAYERS],open('public/tex/layers.json','w'),indent=1)
