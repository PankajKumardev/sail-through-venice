"""Compile OpenStreetMap + Copernicus DSM into the runtime world of SAIL THROUGH VENICE."""
import os, json, math, gzip, re, sys, hashlib
import numpy as np, shapely
from shapely.geometry import Polygon, LineString, Point, MultiPolygon, box
from shapely.ops import unary_union, polygonize, linemerge
from shapely.strtree import STRtree
from PIL import Image, ImageDraw
from scipy import ndimage as ndi, sparse
from scipy.sparse.linalg import cg, spsolve
Image.MAX_IMAGE_PIXELS=None
LAT0,LON0,KX,KY,GROUND=45.4365,12.3310,78235.,111140.,1.1
W=2560.; HALF=W/2; OUT='public/data/'
rnd=np.random.default_rng(1591)
def hsh(*a): return int(hashlib.md5('|'.join(map(str,a)).encode()).hexdigest()[:8],16)/0xffffffff
def P(g): return [((p['lon']-LON0)*KX,-(p['lat']-LAT0)*KY) for p in g]
E=json.load(open('data/raw/osm.json'))['elements']
DOM=box(-HALF,-HALF,HALF,HALF)
def polys(geom):
    if geom.is_empty: return []
    if geom.geom_type=='Polygon': return [geom]
    return [g for g in getattr(geom,'geoms',[]) for g in polys(g)]
def shape(e):
    if e['type']=='node': return None
    if e['type']=='way':
        g=e.get('geometry')
        if not g or len(g)<4: return None
        s=Polygon(P(g))
    else:
        o=[LineString(P(m['geometry'])) for m in e['members'] if m.get('geometry') and m['role']!='inner' and len(m['geometry'])>1]
        i=[LineString(P(m['geometry'])) for m in e['members'] if m.get('geometry') and m['role']=='inner' and len(m['geometry'])>1]
        A=unary_union(list(polygonize(unary_union(o)))) if o else Polygon(); B=unary_union(list(polygonize(unary_union(i)))) if i else Polygon(); s=A.difference(B)
    if not s.is_valid: s=s.buffer(0)
    return s if not s.is_empty else None
T=lambda e:e.get('tags',{})
# ------------------------------------------------------------------ water and land
lag=next(e for e in E if e['type']=='relation' and e['id']==3049430)
inner=[LineString(P(m['geometry'])) for m in lag['members'] if m['role']=='inner' and m.get('geometry') and len(m['geometry'])>1]
isl=[p for p in polygonize(unary_union(inner)) if p.area>30 and p.intersects(DOM)]
wat=[];gc=None
for e in E:
    t=T(e)
    if t.get('natural')=='water' and e['id']!=3049430 and t.get('water') not in('pond','basin'):
        s=shape(e)
        if s is None: continue
        wat.append(s)
        if t.get('name')=='Canal Grande': gc=s
water0=unary_union(wat); land=unary_union(isl).difference(water0).intersection(DOM)
print('islands',len(isl),'land area',int(land.area),'gc',gc.area)
# ------------------------------------------------------------------ buildings
SKIP_T={'roof','portal','columbarium','bridge','column'}
LAND_OSM=json.load(open('data/landmark_osm.json')) if __import__('os').path.exists('data/landmark_osm.json') else []
LM=set(LAND_OSM)
B=[];stops=[];tower=[]
for e in E:
    t=T(e)
    if 'building' not in t: continue
    s=shape(e)
    if s is None or not s.intersects(DOM): continue
    if t['building'] in SKIP_T or t.get('man_made')=='pier':
        if 'pier' in (t.get('man_made') or '') or t.get('building')=='roof' and s.distance(water0)<1 and s.area<400:
            r=s.minimum_rotated_rectangle; c=list(r.exterior.coords); a,b=np.array(c[0]),np.array(c[1]);d=np.array(c[2]); L1,L2=np.hypot(*(b-a)),np.hypot(*(d-b)); v=(b-a) if L1>L2 else (d-b)
            stops.append(dict(name=t.get('name',''),x=s.centroid.x,z=s.centroid.y,l=float(max(L1,L2)),w=float(min(L1,L2)),a=float(math.atan2(v[1],v[0]))))
        continue
    if t.get('layer','0').lstrip('-').isdigit() and int(t.get('layer','0'))<0: continue
    for p in polys(s):
        p=p.simplify(.22)
        if p.area<7 or not p.is_valid: continue
        B.append(dict(id=e['id'],t=t,p=shapely.geometry.polygon.orient(p,1.),tw=t.get('man_made')=='tower'))
for e in E: # bell towers mapped only as man_made=tower
    t=T(e)
    if t.get('man_made')=='tower' and 'building' not in t and e['type']=='way':
        s=shape(e)
        if s is not None and s.area>8: B.append(dict(id=e['id'],t=t,p=shapely.geometry.polygon.orient(polys(s)[0],1.),tw=True))
print('buildings',len(B),'stops',len(stops))
# buildings that stand mostly on land claim their slivers of water; footprints hanging over canals do not block them
bw=[]
for b in B:
    ov=b['p'].intersection(water0).area/b['p'].area; b['ov']=ov
    if ov<.35 and b['p'].area>12: bw.append(b['p'].buffer(.02))
canal_lines=[LineString(P(e['geometry'])) for e in E if T(e).get('waterway')=='canal' and e['type']=='way' and T(e).get('tunnel','no')=='no']
canal_lines=[l.intersection(DOM) for l in canal_lines if l.intersects(DOM)]
allc=unary_union(canal_lines); strip=allc.buffer(2.15); under=[]
NB=[]
for b in B:
    if b['p'].intersects(strip) and not b['tw']:
        il=allc.intersection(b['p']).length
        if il>4.5: under.append(b['p'].buffer(.5)); NB.append(b); continue   # genuine sotoportego: canal runs beneath the house
        q=[g for g in polys(b['p'].difference(strip)) if g.area>9]
        if not q: continue
        b['p']=shapely.geometry.polygon.orient(max(q,key=lambda g:g.area).simplify(.15),1.)
    NB.append(b)
B=NB; under=unary_union(under) if under else Polygon(); print('underpasses',len(polys(under)))
keep=strip.difference(under)
bw=[b['p'].buffer(.02) for b in B if b['ov']<.35 and b['p'].area>12]
land=unary_union([land,unary_union(bw)]).difference(keep).buffer(0)
land=unary_union([p for p in polys(land) if p.area>25]).simplify(.12)
land=unary_union([Polygon(p.exterior,[r for r in p.interiors if Polygon(r).area>60]) for p in polys(land)])
print('land',int(land.area),'pieces',len(polys(land)))
# ------------------------------------------------------------------ rasters
N=8192
def ras(gs,n,val=1,mode='1',base=None):
    im=base or Image.new('L',(n,n),0);d=ImageDraw.Draw(im);k=n/W
    for g in gs:
        for p in polys(g):
            d.polygon([((x+HALF)*k-.5,(z+HALF)*k-.5) for x,z in p.exterior.coords],fill=val)
            for r in p.interiors: d.polygon([((x+HALF)*k-.5,(z+HALF)*k-.5) for x,z in r.coords],fill=0)
    return im
landm=np.asarray(ras([land],N))>0
px=W/N
sd=(ndi.distance_transform_edt(~landm)-ndi.distance_transform_edt(landm)).astype('f4')*px
sd4=(sd[0::2,0::2]+sd[1::2,0::2]+sd[0::2,1::2]+sd[1::2,1::2])/4; del sd
def sample(a,x,z):
    n=a.shape[0]; u=np.clip((np.asarray(x)+HALF)/W*n-.5,0,n-1.001);v=np.clip((np.asarray(z)+HALF)/W*n-.5,0,n-1.001);i=u.astype(int);j=v.astype(int);fu=u-i;fv=v-j
    return a[j,i]*(1-fu)*(1-fv)+a[j,i+1]*fu*(1-fv)+a[j+1,i]*(1-fu)*fv+a[j+1,i+1]*fu*fv
# ------------------------------------------------------------------ heights
dsm=np.load('data/raw/dsm.npy').astype(float); dsm=np.clip(dsm,0,26); dmx=ndi.gaussian_filter(ndi.maximum_filter(dsm,3),.7)
def dsmh(x,z):
    lat=LAT0-z/KY; lon=LON0+x/KX; i=(45.4470-lat)*3600-.5; j=(lon-12.3140)*3600-.5
    return float(ndi.map_coordinates(dmx,[[i],[j]],order=1,mode='nearest')[0])
num=lambda s: float(re.findall(r'[\d.]+',s)[0]) if s and re.findall(r'[\d.]+',s) else None
gcb=gc.buffer(3)
for k,b in enumerate(B):
    t=b['t'];c=b['p'].representative_point(); b['c']=(c.x,c.y); a=b['p'].area; h=num(t.get('height')); lv=num(t.get('building:levels')); q=hsh(b['id'],'h')
    ongc=b['p'].distance(gc)<4; b['gc']=ongc
    if h and h>3 and not b['tw']: H=h
    elif lv: H=1.3+lv*3.25+q*.8
    else:
        H=np.clip(dsmh(c.x,c.y)*.86+1.6+(q-.5)*3.4,6.5,19.5)
        if a<45: H=min(H,4.5+q*5)
        if a<20: H=min(H,3.2+q*2)
        if ongc and a>90: H=max(H,12.5+q*4)
    ty=t['building'] if 'building' in t else 'yes'
    if ty in('hut','kiosk','shed','garage'): H=min(H,2.8+q)
    if ty in('church','cathedral','chapel') and not lv: H=max(H*1.05,12+q*5) if a>150 else max(H,8)
    if b['tw']: H=num(t.get('height')) or np.clip(16+math.sqrt(a)*4.2+q*9,20,62)
    if ty in('industrial','warehouse','train_station') and not lv: H=min(H,10)
    b['h']=float(H); b['lv']=int(lv) if lv else max(1,int(round((H-1.0)/3.35))); b['ty']=ty
order=sorted(range(len(B)),key=lambda i:B[i]['h'])
Hm=Image.new('F',(4096,4096),0.);d=ImageDraw.Draw(Hm);k=4096/W
for i in order:
    p=B[i]['p']; d.polygon([((x+HALF)*k-.5,(z+HALF)*k-.5) for x,z in p.exterior.coords],fill=GROUND+B[i]['h'])
    for r in p.interiors: d.polygon([((x+HALF)*k-.5,(z+HALF)*k-.5) for x,z in r.coords],fill=0.)
Hm=np.asarray(Hm).copy(); built=Hm>0
# ------------------------------------------------------------------ facade analysis
tree=STRtree([b['p'] for b in B]); PAL=16
jobs=[]
for bi,b in enumerate(B):
    rings=[b['p'].exterior]+list(b['p'].interiors); b['edges']=[]
    for ri,r in enumerate(rings):
        c=np.array(r.coords)
        for a,q in zip(c[:-1],c[1:]):
            L=np.hypot(*(q-a))
            if L<.12: continue
            jobs.append((bi,ri,a,q,L))
pts=[];own=[]
for j,(bi,ri,a,q,L) in enumerate(jobs):
    n=max(1,int(round(L/.7))); tt=(np.arange(n)+.5)/n; d=(q-a)/L; nr=np.array([d[1],-d[0]]) # exterior CCW in (x,z) -> outward
    for t_ in tt: pts.append(a+(q-a)*t_+nr*.42); own.append(j)
pts=np.array(pts);own=np.array(own); g=shapely.points(pts); qi,ti=tree.query(g,predicate='within')
nh=np.zeros(len(pts)); np.maximum.at(nh,qi,np.array([B[t]['h'] if t!=jobs[own[q]][0] else 0 for q,t in zip(qi,ti)]))
ptr=np.searchsorted(own,np.arange(len(jobs)+1))
gcm=np.asarray(ras([gcb],2048))>0
def ray(px_,pz_,nx,nz,maxd=46.):
    """distance to first water before hitting a building, and distance to first building"""
    dw=99.;db=99.;g_=False
    for s in np.concatenate([np.arange(.5,8,.5),np.arange(8,maxd,1.)]):
        x,z=px_+nx*s,pz_+nz*s
        if abs(x)>HALF-3 or abs(z)>HALF-3: break
        i,j=int((x+HALF)/W*4096),int((z+HALF)/W*4096)
        if built[j,i] and s>.9: db=s;break
        if dw>90 and sd4[j,i]>.15: dw=s; g_=bool(gcm[j//2,i//2])
    return dw,db,g_
for j,(bi,ri,a,q,L) in enumerate(jobs):
    b=B[bi];hh=nh[ptr[j]:ptr[j+1]];n=len(hh);d=(q-a)/L;nr=np.array([d[1],-d[0]]); s=0; runs=[]
    while s<n:
        e=s
        while e<n and abs(hh[e]-hh[s])<.8: e+=1
        runs.append([s/n,e/n,hh[s]]); s=e
    if len(runs)>1: # absorb slivers
        m=[runs[0]]
        for r in runs[1:]:
            if (r[1]-r[0])*L<.8: m[-1][1]=r[1]
            elif (m[-1][1]-m[-1][0])*L<.8: m[-1][1]=r[1];m[-1][2]=r[2]
            else: m.append(r)
        runs=m
    for t0,t1,hn in runs:
        if hn>=b['h']-.25: b['edges'].append([a+(q-a)*t0,a+(q-a)*t1,-1,9,99,99,False,ri]); continue
        mid=a+(q-a)*(t0+t1)/2; dw,db,g_=ray(mid[0],mid[1],nr[0],nr[1])
        cl=0 if dw<1.6 else 1 if dw<16 else 2 if dw<46 else 3
        if db<2.2 and cl>0: cl=4
        b['edges'].append([a+(q-a)*t0,a+(q-a)*t1,float(hn),cl,float(dw),float(db),g_,ri])
print('edges',len(jobs),'canal-facing',sum(e[3]==0 for b in B for e in b['edges']),'fondamenta',sum(e[3]==1 for b in B for e in b['edges']))
# ------------------------------------------------------------------ styles and colours
WARM=16; nb=[set() for _ in B]
for q,t in zip(qi,ti):
    o=jobs[own[q]][0]
    if o!=t: nb[o].add(int(t));nb[t].add(o)
for i,b in enumerate(B):
    n=b['t'].get('name','');q=hsh(b['id'],'s');a=b['p'].area;ty=b['ty']; pal=bool(re.search(r"palazz|\bca'|casa |fontego|hotel|museo|scuola",n,re.I))
    front=max([np.hypot(*(e[1]-e[0])) for e in b['edges'] if e[6] and e[3]<=1] or [0])
    if b['tw']: st='tower'
    elif ty in('church','cathedral','chapel'): st='church'
    elif ty in('industrial','warehouse','train_station','transportation','garage','shed','hut','kiosk'): st='plain'
    elif (pal and a>120) or (front>9 and a>150): st='gothic' if q<.46 else 'renaissance' if q<.80 else 'baroque'
    else: st='simple' if q<.80 else 'brick' if q<.90 else 'gothic_minor'
    b['st']=st
    if re.search('Procurati|Marciana|Libreria Sansov',n): b['st']='procuratie'
    used={B[k].get('col') for k in nb[i] if 'col' in B[k]}; ch=[c for c in range(PAL) if c not in used] or list(range(PAL)); b['col']=ch[int(hsh(b['id'],'c')*len(ch))%len(ch)]
STY=['simple','gothic','renaissance','baroque','brick','gothic_minor','church','tower','plain','procuratie']
# ------------------------------------------------------------------ roofs: iterated inward offsets approximate the straight skeleton
rv=[];ri_=[];nroof=0
def tri(pg):
    out=[]
    for t in shapely.constrained_delaunay_triangles(pg).geoms: out.append(np.array(t.exterior.coords)[:3])
    return out
key=lambda p:(round(p[0],3),round(p[1],3))
for b in B:
    p=b['p'];h=GROUND+b['h'];a=p.area;b['roof']=None;b['ch']=[]
    slope=.30+.10*hsh(b['id'],'r'); 
    if b['st']=='church': slope=.50
    if b['ty'] in('industrial','train_station','warehouse'): slope=.14
    if b['tw']: slope=0
    R=0;lo,hi=0,40
    for _ in range(11):
        m=(lo+hi)/2
        if p.buffer(-m,join_style=2).area>.4: lo=m
        else: hi=m
    R=lo*.96; b['R']=R; rise=min(R*slope,6.5); slope=rise/max(R,.1) if R>0 else 0
    ks=[0,R] if R<1.6 else [0,R*.55,R] if R<4 else [0,R*.35,R*.7,R]
    P0=p.buffer(.38,join_style=2,mitre_limit=2.2) if not b['tw'] else p; vs=[];o0=len(rv)
    prev,ph=P0,h-.10 if not b['tw'] else h
    try:
        for d_ in ks[1:] if R>.3 and slope>0 else []:
            nx=p.buffer(-d_,join_style=2,mitre_limit=8)
            if nx.is_empty: break
            hs={key(c):h+d_*slope for g_ in polys(nx) for r in [g_.exterior,*g_.interiors] for c in r.coords}
            for g_ in polys(prev.difference(nx)):
                for t in tri(g_): rv.extend([(x,hs.get(key((x,z)),ph),z) for x,z in t])
            prev,ph=nx,h+d_*slope
        for g_ in polys(prev):
            for t in tri(g_): rv.extend([(x,ph,z) for x,z in t])
    except Exception as ex: rv[o0:]=[]; [rv.extend([(x,h,z) for x,z in t]) for t in tri(p)]
    b['roof']=(o0,len(rv)-o0); b['slope']=slope
    if R>1.4 and not b['tw'] and b['st'] not in('church','plain'):
        d_=min(1.1+hsh(b['id'],'k')*1.2,R*.7)
        for g_ in polys(p.buffer(-d_,join_style=2))[:1]:
            L=g_.exterior.length; n=int(np.clip(a/75,1,5))
            for k_ in range(n):
                if hsh(b['id'],'kk',k_)<.78: c=g_.exterior.interpolate(((k_+hsh(b['id'],'kp',k_))/n)*L); b['ch'].append((c.x,h+d_*slope,c.y))
rv=np.array(rv,'f4'); print('roof tris',len(rv)//3)
# ------------------------------------------------------------------ bridges
roads=[(LineString(P(e['geometry'])),T(e)) for e in E if e['type']=='way' and 'highway' in T(e) and len(e.get('geometry',[]))>1]
rt=STRtree([r[0] for r in roads]); BR=[];LMB={2289364,556558558,556239027,199257611}; bigb=[]
for e in E:
    t=T(e)
    if t.get('man_made')!='bridge': continue
    s=shape(e)
    if s is None or not s.intersects(DOM): continue
    if e['id'] in LMB: bigb.append(s); continue
    c=s.centroid
    if s.area>1500: bigb.append(s); continue
    dr=None;bl=0
    for i in rt.query(s):
        l=roads[i][0].intersection(s)
        if l.length>bl and (roads[i][1].get('bridge') or roads[i][1]['highway'] in('steps','footway','pedestrian')):
            for q in ([l] if l.geom_type=='LineString' else l.geoms):
                if q.geom_type=='LineString' and q.length>bl: co=np.array(q.coords);v=co[-1]-co[0]; 
                else: continue
                if np.hypot(*v)>.5: dr=v/np.hypot(*v);bl=q.length
    mr=np.array(s.minimum_rotated_rectangle.exterior.coords); e1,e2=mr[1]-mr[0],mr[2]-mr[1]; l1,l2=np.hypot(*e1),np.hypot(*e2); ax=e1/l1 if l1>l2 else e2/l2
    if dr is None or (max(l1,l2)/max(.1,min(l1,l2))>2.2): dr=ax if dr is None or abs(dr@ax)>.6 else dr
    n=np.array([-dr[1],dr[0]]);co=np.array(s.exterior.coords)-[c.x,c.y];wd=np.ptp(co@n)
    # water span along the axis
    ss=np.arange(-30,30.1,.25); w=sample(sd4,c.x+dr[0]*ss,c.y+dr[1]*ss)>0; mid=len(ss)//2
    if not w[mid]:
        near=np.where(w)[0]
        if not len(near) or abs(ss[near[np.argmin(abs(ss[near]))]])>6: continue
        mid=near[np.argmin(abs(ss[near]))]
    i=mid
    while i>0 and w[i-1]: i-=1
    j=mid
    while j<len(ss)-1 and w[j+1]: j+=1
    s0,s1=ss[i],ss[j]; span=s1-s0
    if span>29 or span<1.2: continue
    cc=(s0+s1)/2; wd=float(np.clip(min(wd,s.area/max(span,1)*1.25),1.7,9)); ra=float(np.clip(span*.30+1.6,2.6,4.6))
    # ramps must not bury themselves in houses
    def free(sg):
        r=ra
        while r>1.4:
            x=c.x+dr[0]*(cc+sg*(span/2+r)); z=c.y+dr[1]*(cc+sg*(span/2+r)); ii,jj=int((x+HALF)/W*4096),int((z+HALF)/W*4096)
            if 0<=ii<4096 and 0<=jj<4096 and not built[jj,ii]: return r
            r-=.4
        return 1.4
    r0,r1=free(-1),free(1)
    BR.append(dict(x=c.x+dr[0]*cc,z=c.y+dr[1]*cc,a=float(math.atan2(dr[1],dr[0])),s=float(span),w=wd,r0=r0,r1=r1,n=t.get('name',''),k=float(hsh(e['id'],'b')),c=float(np.clip(2.45+span*.055,2.6,3.6))))
keepb=[]
for b in BR:
    if all(math.hypot(b['x']-o['x'],b['z']-o['z'])>2.5 for o in keepb): keepb.append(b)
BR=keepb; print('bridges',len(BR))
# ------------------------------------------------------------------ street furniture
occ=built.copy(); lamps=[];wl=[];poles=[];moor=[];steps=[];laundry=[]
shore=[]
for p in polys(land):
    for r in [p.exterior,*p.interiors]:
        c=np.array(r.coords); shore.append(c)
def inside(x,z,m=6): return abs(x)<HALF-m and abs(z)<HALF-m
def isb(x,z): return built[min(4095,max(0,int((z+HALF)/W*4096))),min(4095,max(0,int((x+HALF)/W*4096)))]
bs=STRtree([Point(b['x'],b['z']) for b in BR])
def nearbridge(x,z,r): return len(bs.query(Point(x,z).buffer(r)))>0 or any(g.distance(Point(x,z))<r for g in bigb)
mboats=[]
def canal_width(x,z,nx,nz):
    for s in np.arange(.8,46,.4):
        if not inside(x+nx*s,z+nz*s): return 60
        if sample(sd4,x+nx*s,z+nz*s)<0: return s
    return 60.
lamp_t=STRtree([Point(0,1e6)])
lam_pts=[]
def lampfree(x,z,r): return all((x-a)**2+(z-b)**2>r*r for a,b in lam_pts)
for e in E:
    if T(e).get('highway')=='street_lamp' and e['type']=='node':
        x,z=P([e])[0]
        if inside(x,z) and not isb(x,z) and sample(sd4,x,z)<-.3: lamps.append((x,z));lam_pts.append((x,z))
for c in shore:
    acc_l=0;acc_b=0;acc_s=20;acc_p=0
    for a,q in zip(c[:-1],c[1:]):
        L=np.hypot(*(q-a))
        if L<.05: continue
        d=(q-a)/L; 
        n=np.array([d[1],-d[0]]) # test which side is water
        m=(a+q)/2
        if not inside(*m,20): continue
        if sample(sd4,*(m+n*.8))<sample(sd4,*(m-n*.8)): n=-n
        for s in np.arange(.5,L,1.):
            p=a+d*s; x,z=p
            if not inside(x,z,12): continue
            acc_l+=1;acc_b+=1;acc_s+=1
            li=p-n*.9; wallside=isb(*(p-n*.9)) or isb(*(p-n*1.6))
            if acc_l>19 and lampfree(x,z,17) and not nearbridge(x,z,3):
                if not wallside: lamps.append(tuple(li));lam_pts.append((x,z));acc_l=0
                elif hsh(x,z)<.42: wl.append((*(p-n*.02),math.atan2(n[0],n[1])));lam_pts.append((x,z));acc_l=0
            if acc_b<2 : continue
            w=canal_width(x,z,*n); q_=hsh('m',round(x,1),round(z,1))
            if acc_b>=0 and w>6.4 and L>4.5 and s>2.5 and s<L-2.5 and not nearbridge(x,z,6.5) and q_<(.20 if w<14 else .17):
                gond=(q_<.09 if w>14 else q_<.06); ln=10.9 if gond else 6.2; off=.55+(.75 if gond else 1.0); ctr=p+n*off; half=ln/2
                ok=all(sample(sd4,*(ctr+d*k_))>.45 for k_ in(-half,-half/2,0,half/2,half)) and all((ctr[0]-o[0])**2+(ctr[1]-o[1])**2>((ln+o[3])/2+.7)**2 for o in mboats[-60:]) and w-2*off>4.4
                if ok: mboats.append((float(ctr[0]),float(ctr[1]),float(math.atan2(-d[0],-d[1])+(math.pi if hsh(x,'f')<.3 else 0)),ln,0 if gond else 1,hsh(z,'v'))); acc_b=-ln*.55-1
                else: acc_b=0
            if not wallside and acc_s>46 and w>5.5 and not nearbridge(x,z,5) and hsh('st',round(x),round(z))<.12 and s>2 and s<L-2: steps.append((x,z,math.atan2(n[0],n[1])));acc_s=0
print('lamps',len(lamps),'wall lamps',len(wl),'moored',len(mboats),'steps',len(steps))
# palace mooring poles on the Grand Canal
for i,b in enumerate(B):
    for e in b['edges']:
        L=np.hypot(*(e[1]-e[0]))
        if e[3]==0 and e[6] and L>7:
            d=(e[1]-e[0])/L;n=np.array([d[1],-d[0]]); 
            if hsh(b['id'],'pl')<.72:
                k_=int(np.clip(L/2.6,2,7)); o=2.6+hsh(b['id'],'po')*1.3
                for j in range(k_):
                    p=e[0]+d*(L*(j+.5)/k_)+n*(o+.5*(hsh(b['id'],j)-.5))
                    if sample(sd4,*p)>1.2 and not nearbridge(*p,4) and all((p[0]-m[0])**2+(p[1]-m[1])**2>(m[3]/2*.55+.8)**2 for m in mboats): poles.append((float(p[0]),float(p[1]),1+int(hsh(b['id'],'pc')*6),float(2.2+hsh(b['id'],j,'h')*1.1)))
for e in E:
    if T(e).get('man_made')=='dolphin' and e['type']=='node':
        x,z=P([e])[0]
        if inside(x,z) and sample(sd4,x,z)>.6: poles.append((x,z,0,2.6))
for m in mboats: # simple wooden stakes at bow and stern
    d=np.array([-math.sin(m[2]),-math.cos(m[2])])
    for s in(-1,1):
        p=np.array(m[:2])+d*s*(m[3]/2+.35)
        if hsh(p[0],s)<.6 and sample(sd4,*p)>.3 and all((p[0]-q[0])**2+(p[1]-q[1])**2>1.5 for q in poles[-40:]): poles.append((float(p[0]),float(p[1]),7,1.5+hsh(p[1])*.8))
print('poles',len(poles))
# washing lines across the narrow canals
for b in B:
    for e in b['edges']:
        L=np.hypot(*(e[1]-e[0]))
        if e[3]==0 and 3<e[5]<8.5 and L>4 and not e[6] and hsh(b['id'],e[0][0])<.22:
            m=e[0]+(e[1]-e[0])*(.3+.4*hsh(b['id'],'l'));d=(e[1]-e[0])/L;n=np.array([d[1],-d[0]]);z2=m+n*(e[5]+.1); y=5.6+hsh(b['id'],'ly')*4
            if y<b['h']-.5 and Hm[int((z2[1]+HALF)/W*4096),int((z2[0]+HALF)/W*4096)]>y+1.6: laundry.append((*m,*z2,y))
print('laundry',len(laundry))
trees=[]
for e in E:
    if T(e).get('natural')=='tree' and e['type']=='node':
        x,z=P([e])[0]
        if inside(x,z) and not isb(x,z) and sample(sd4,x,z)<-.6: trees.append((x,z,hsh(x,z)))
grass=[]
for e in E:
    t=T(e)
    if t.get('leisure') in('garden','park') or t.get('landuse')=='grass':
        s=shape(e)
        if s is None: continue
        s=s.intersection(land).difference(unary_union([B[i]['p'].buffer(.3) for i in tree.query(s)])).buffer(-.3)
        for p in polys(s):
            if p.area<15: continue
            grass.append(p.simplify(.2)); n=int(min(p.area/70,60)); mn=p.bounds
            for k_ in range(n*2):
                q=Point(rnd.uniform(mn[0],mn[2]),rnd.uniform(mn[1],mn[3]))
                if p.buffer(-1).contains(q) and all((q.x-t_[0])**2+(q.y-t_[1])**2>14 for t_ in trees[-80:]): trees.append((q.x,q.y,hsh(q.x,q.y)))
wells=[P([e])[0] if e['type']=='node' else (shape(e).centroid.x,shape(e).centroid.y) for e in E if T(e).get('man_made')=='water_well' and (e['type']=='node' or shape(e))]
wells=[w for w in wells if inside(*w) and not isb(*w)]
print('trees',len(trees),'grass',len(grass),'wells',len(wells))
# cafes: tables outside, facing water or square
cafes=[];db=ndi.distance_transform_edt(~built)*(W/4096)
for e in E:
    t=T(e)
    if t.get('amenity') in('cafe','restaurant','bar') and e['type']=='node':
        x,z=P([e])[0]
        if not inside(x,z,30): continue
        best=None
        for k_ in range(70):
            r=2+k_*.18;a=k_*2.4;q=(x+math.cos(a)*r,z+math.sin(a)*r);i,j=int((q[0]+HALF)/W*4096),int((q[1]+HALF)/W*4096)
            if built[j,i] or sd4[j,i]>-1.6: continue
            sc=min(db[j,i],3.5)+(2.5 if sd4[j,i]>-7 else 0)-r*.12
            if db[j,i]>1.5 and (best is None or sc>best[0]): best=(sc,*q)
        if best and all((best[1]-c[0])**2+(best[2]-c[1])**2>64 for c in cafes):
            i,j=int((best[1]+HALF)/W*4096),int((best[2]+HALF)/W*4096);gx=db[j,min(4095,i+3)]-db[j,i-3];gz=db[min(4095,j+3),i]-db[j-3,i]; ang=math.atan2(gx,gz) if abs(gx)+abs(gz)>.01 else 0
            room=float(min(db[j,i],-sd4[j,i])); cafes.append((best[1],best[2],ang,room,hsh(x,z)))
print('cafes',len(cafes))
walks=[]
for l,t in roads:
    if t['highway'] in('footway','pedestrian','steps') and l.length>7:
        q=l.interpolate(.5,normalized=True)
        if inside(q.x,q.y,20) and float(sample(sd4,q.x,q.y))>-42: walks.append([(round(x,1),round(z,1)) for x,z in l.simplify(.4).coords])
# ------------------------------------------------------------------ navigation: moored craft and poles are obstacles
_bf=os.path.join(os.path.dirname(os.path.abspath(__file__)),'blockers.json') # written by tools/unblock.mjs: craft and poles that would close a canal
if os.path.exists(_bf):
    _B=json.load(open(_bf)); _near=lambda x,z:any((x-b[0])**2+(z-b[1])**2<.04 for b in _B); n0=len(mboats),len(poles); mboats=[m for m in mboats if not _near(m[0],m[1])]; poles=[q for q in poles if not _near(q[0],q[1])]; print('unblocked',n0[0]-len(mboats),'craft',n0[1]-len(poles),'poles')
nav=Image.fromarray((sd4<0).astype('uint8'));d=ImageDraw.Draw(nav);k=4096/W
for m in mboats:
    dx,dz=-math.sin(m[2]),-math.cos(m[2]);hw=.72 if m[4]==0 else .95;hl=m[3]/2-(1.0 if m[4]==0 else .2);c=[(m[0]+dx*s*hl-dz*o*hw,m[1]+dz*s*hl+dx*o*hw) for s,o in((1,1),(1,-1),(-1,-1),(-1,1))]; d.polygon([((x+HALF)*k-.5,(z+HALF)*k-.5) for x,z in c],fill=1)
for p in poles: u,v=(p[0]+HALF)*k-.5,(p[1]+HALF)*k-.5; d.ellipse((u-.4,v-.4,u+.4,v+.4),fill=1)
for s in stops:
    hl,hw=s['l']/2,s['w']/2;dx,dz=math.cos(s['a']),math.sin(s['a']); d.polygon([((s['x']+dx*a*hl-dz*o*hw+HALF)*k-.5,(s['z']+dz*a*hl+dx*o*hw+HALF)*k-.5) for a,o in((1,1),(1,-1),(-1,-1),(-1,1))],fill=1)
nv=np.asarray(nav)>0; nsd=((ndi.distance_transform_edt(~nv)-ndi.distance_transform_edt(nv))*(W/4096)).astype('f4'); nsd=ndi.gaussian_filter(nsd,.6)
gy,gx=np.gradient(ndi.gaussian_filter(nsd,1.5))
nodes={};edges=[]
def nid(p):
    k_=(round(p[0]*2)/2,round(p[1]*2)/2)
    return nodes.setdefault(k_,len(nodes))
WL=[];
for e in E:
    t=T(e)
    if t.get('waterway')=='canal' and t.get('tunnel','no')=='no': WL.append((LineString(P(e['geometry'])),t.get('name','')))
noded=unary_union([w[0] for w in WL]); wt=STRtree([w[0] for w in WL])
for l in (noded.geoms if hasattr(noded,'geoms') else [noded]):
    l=l.intersection(DOM.buffer(-25))
    for l in ([l] if l.geom_type=='LineString' else getattr(l,'geoms',[])):
        if l.length<2: continue
        m=l.interpolate(.5,normalized=True); i=min(wt.query(m.buffer(1)),key=lambda i:WL[i][0].distance(m),default=None); nm=WL[i][1] if i is not None else ''
        n=max(2,int(l.length/3)+1); q=np.array([l.interpolate(s,normalized=True).coords[0] for s in np.linspace(0,1,n)]); a0,a1=q[0].copy(),q[-1].copy()
        for it in range(60): # relax to the middle of the free channel
            cl=sample(nsd,q[:,0],q[:,1]); g=np.stack([sample(gx,q[:,0],q[:,1]),sample(gy,q[:,0],q[:,1])],1); g/=np.maximum(np.hypot(g[:,0],g[:,1])[:,None],1e-4); st=np.where(cl<3.2,.18,.0)[:,None]*g
            q[1:-1]+=st[1:-1]; q[1:-1]+=.25*(q[:-2]+q[2:]-2*q[1:-1])
        cl=sample(nsd,q[:,0],q[:,1]); edges.append(dict(a=nid(a0),b=nid(a1),n=nm,p=q,cl=float(cl[1:-1].min() if n>2 else cl.min()),L=float(np.hypot(*np.diff(q,axis=0).T).sum())))
edges=[e for e in edges if not(e['cl']<.8 and (abs(e['p'][:,0]).max()>1150 or e['p'][:,1].max()>1050))]
print('nav nodes',len(nodes),'edges',len(edges),'tight(<0.85m)',sum(e['cl']<.85 for e in edges))
# ------------------------------------------------------------------ currents: potential flow through the whole network
n=1024; wm=(sd4[1::4,1::4]>0.); wm=ndi.binary_dilation(wm&(ndi.maximum_filter(sd4,4)[1::4,1::4]>.3)); lab,_=ndi.label(wm); big=np.argmax(np.bincount(lab.ravel())[1:])+1; wm=lab==big
idx=-np.ones((n,n),int); idx[wm]=np.arange(wm.sum()); Y,X=np.nonzero(wm); M=len(Y); r=[];c_=[];v=[];rhs=np.zeros(M);dg=np.zeros(M)
for dy,dx in((0,1),(0,-1),(1,0),(-1,0)):
    yy,xx=Y+dy,X+dx;ok=(yy>=0)&(yy<n)&(xx>=0)&(xx<n);j=np.full(M,-1);j[ok]=idx[yy[ok],xx[ok]];w_=j>=0; r.append(np.arange(M)[w_]);c_.append(j[w_]);v.append(-np.ones(w_.sum()));dg+=w_
fix=(X<4)|(X>n-5)|(Y<3); val=np.where(X<4,1.,np.where(X>n-5,0.,.72)); pen=50.*fix; dg+=pen; rhs+=pen*val
A=sparse.csr_matrix((np.concatenate(v+[dg]),(np.concatenate(r+[np.arange(M)]),np.concatenate(c_+[np.arange(M)]))),(M,M))
phi=spsolve(A.tocsc(),rhs); F=np.zeros((n,n));F[wm]=phi; ex=ndi.distance_transform_edt(~wm,return_distances=False,return_indices=True);F=F[tuple(ex)]
fy,fx=np.gradient(ndi.gaussian_filter(F,.8)); sp=np.hypot(fx,fy)+1e-12; s_=sp/(sp+np.percentile(sp[wm],55)); fx,fy=-fx/sp*s_,-fy/sp*s_; fx[~wm]*=.3;fy[~wm]*=.3
fl=np.stack([np.clip(fx*127+128,0,255),np.clip(fy*127+128,0,255)],-1).astype('uint8'); print('flow solved over',M,'cells')
# ------------------------------------------------------------------ irradiance volume
H2=Hm.reshape(1024,4,1024,4).max((1,3)).astype('f4'); H2[H2<GROUND]=np.where(sd4.reshape(1024,4,1024,4).mean((1,3))[H2<GROUND]>0,0,GROUND)
lv_=[.5,6.,12.,18.]; vis=np.zeros((4,1024,1024),'f4'); cs=2.5; ND=20
for k_ in range(ND):
    a=2*math.pi*(k_+.5)/ND; t=[np.full((1024,1024),0.,'f4') for _ in lv_]
    for r_ in(2.5,4.5,7,10,14,19,26,36,50,72,105):
        ox,oz=int(round(math.cos(a)*r_/cs)),int(round(math.sin(a)*r_/cs)); S=np.roll(H2,(-oz,-ox),(0,1))
        for i,y in enumerate(lv_): np.maximum(t[i],(S-y)/r_,out=t[i])
    for i in range(4): vis[i]+=1/(1+np.maximum(t[i],0)**2)
vis/=ND
for i,y in enumerate(lv_):
    bad=H2>y+.6; ii=ndi.distance_transform_edt(bad,return_distances=False,return_indices=True); vis[i]=vis[i][tuple(ii)]; vis[i]=ndi.gaussian_filter(vis[i],.7)
sv=np.clip(vis.transpose(1,2,0)*255,0,255).astype('uint8'); print('sky vis mean',sv.reshape(-1,4).mean(0))
# lamp light
L_=np.zeros((2048,2048,4),'f4'); 
for x,z in [(l[0],l[1]) for l in lamps]+[(w[0]+math.sin(w[2])*.7,w[1]+math.cos(w[2])*.7) for w in wl]:
    u,v_=(x+HALF)/W*2048,(z+HALF)/W*2048;R=18;i0,j0=int(u),int(v_)
    if not(R<i0<2047-R and R<j0<2047-R): continue
    yy,xx=np.mgrid[j0-R:j0+R+1,i0-R:i0+R+1];dx,dz=(u-xx-.5)*1.25,(v_-yy-.5)*1.25;r2=dx*dx+dz*dz;I=1/(1+r2/9.)*np.clip(1-r2/(21.**2),0,1)**2;s=L_[j0-R:j0+R+1,i0-R:i0+R+1]; rr=np.sqrt(r2)+1.2; s[...,0]+=I;s[...,1]+=I*dx/rr;s[...,2]+=I*dz/rr
I=L_[...,0]+1e-6; lm=np.stack([np.clip(np.sqrt(np.clip(L_[...,0],0,1.6)/1.6),0,1)*255,(L_[...,1]/I*.5+.5)*255,(L_[...,2]/I*.5+.5)*255,np.full_like(I,255)],-1).astype('uint8')
# ------------------------------------------------------------------ ground, lawns and quays per 128 m chunk
CH=128.; NC=int(W/CH); chunks={}; prep=[shapely.geometry.polygon.orient(p,1.) for p in polys(land)]; lt=STRtree(prep); gt=STRtree(grass); rl=[LineString(r.coords) for p in prep for r in [p.exterior,*p.interiors]]; st_=STRtree(rl); wall0=unary_union([LineString([tuple(e[0]),tuple(e[1])]) for b in B for e in b['edges'] if e[3]==0]).buffer(.45)
from shapely.prepared import prep as PP
for cz in range(NC):
    for cx in range(NC):
        bx=box(-HALF+cx*CH,-HALF+cz*CH,-HALF+(cx+1)*CH,-HALF+(cz+1)*CH); g=[];gr=[];sh=[]
        for i in lt.query(bx):
            for q in polys(prep[i].intersection(bx)): 
                for t in tri(q): g+= [round(float(v),2) for p_ in t for v in p_]
        if not g: continue
        for i in gt.query(bx):
            for q in polys(grass[i].intersection(bx)):
                for t in tri(q): gr+=[round(float(v),2) for p_ in t for v in p_]
        for i in st_.query(bx):
            q=rl[i].intersection(bx)
            if q.geom_type=='GeometryCollection' or q.geom_type=='MultiLineString': q=linemerge([l for l in q.geoms if l.geom_type=='LineString']) if len([l for l in q.geoms if l.geom_type=='LineString'])>1 else q
            for l in ([q] if q.geom_type=='LineString' else [l for l in q.geoms if l.geom_type=='LineString']):
                if l.length>.3: sh.append([round(float(v),2) for p_ in list(l.coords)[::-1] for v in p_])
        chunks[f'{cx},{cz}']=[g,gr,sh]
print('chunks',len(chunks))
# ------------------------------------------------------------------ write
def gz(name,a): 
    with gzip.open(OUT+name,'wb',6) as f: f.write(np.ascontiguousarray(a).tobytes())
gz('shore.bin.gz',np.clip(128+sd4*10,0,255).astype('uint8')); gz('nav.bin.gz',np.clip(128+nsd*10,0,255).astype('uint8')); gz('flow.bin.gz',fl); gz('skyvis.bin.gz',sv); gz('lamps.bin.gz',lm)
gz('height.bin.gz',np.clip(Hm[1::2,1::2]*2,0,255).astype('uint8')); rv[:,[0,2]]=np.clip(rv[:,[0,2]],-1309,1309) # int16 at 25/m wraps past 1310 m
gz('roofs.bin.gz',np.round(rv*np.array([25,50,25])).astype('<i2'))
c2=lambda v:round(float(v),2)
def ringc(r): return [c2(x) for p in list(r.coords)[:-1] for x in p]
names=sorted({b['t'].get('name','') for b in B});ni={n:i for i,n in enumerate(names)}
W_={'ground':GROUND,'size':W,'styles':STY,'names':names,
 'buildings':[[b['id'],c2(b['c'][0]),c2(b['c'][1]),c2(b['h']),b['lv'],STY.index(b['st']),b['col'],ni[b['t'].get('name','')],int(b['gc']),b['roof'][0],b['roof'][1],c2(b['R']),c2(b['slope']),
    [[c2(e[0][0]),c2(e[0][1]),c2(e[1][0]),c2(e[1][1]),c2(e[2]),e[3],c2(e[4]),c2(e[5]),int(e[6]),e[7]] for e in b['edges']],[c2(v) for c in b['ch'] for v in c]] for b in B if b['id'] not in LM],
 'chunks':chunks,'land':[[ringc(p.exterior),*[ringc(r) for r in p.interiors]] for p in polys(land)],'grass':[[ringc(p.exterior),*[ringc(r) for r in p.interiors]] for p in grass],
 'bridges':[[c2(b['x']),c2(b['z']),round(b['a'],4),c2(b['s']),c2(b['w']),c2(b['r0']),c2(b['r1']),c2(b['c']),round(b['k'],3),b['n']] for b in BR],
 'lamps':[[c2(a),c2(b)] for a,b in lamps],'wallLamps':[[c2(a),c2(b),round(c,3)] for a,b,c in wl],'poles':[[c2(a),c2(b),c,c2(h)] for a,b,c,h in poles],'moored':[[c2(m[0]),c2(m[1]),round(m[2],3),m[4],round(m[5],3)] for m in mboats],
 'steps':[[c2(a),c2(b),round(c,3)] for a,b,c in steps],'laundry':[[c2(v) for v in l] for l in laundry],'trees':[[c2(a),c2(b),round(c,3)] for a,b,c in trees],'wells':[[c2(a),c2(b)] for a,b in wells],'cafes':[[c2(a),c2(b),round(c,3),c2(r),round(h,3)] for a,b,c,r,h in cafes],
 'walks':[[v for p in w for v in p] for w in walks],'stops':[[s['name'],c2(s['x']),c2(s['z']),c2(s['l']),c2(s['w']),round(s['a'],3)] for s in stops if inside(s['x'],s['z'])],
 'towers':[[c2(b['c'][0]),c2(b['c'][1]),c2(b['h']),b['t'].get('name','')] for b in B if b['tw']]}
nl=[None]*len(nodes)
for k_,i in nodes.items(): nl[i]=[c2(k_[0]),c2(k_[1])]
enames=sorted({e['n'] for e in edges}); W_['nav']={'nodes':nl,'names':enames,'edges':[[e['a'],e['b'],enames.index(e['n']),c2(e['cl']),c2(e['L']),[c2(v) for p in e['p'] for v in p]] for e in edges]}
s=json.dumps(W_,ensure_ascii=False,separators=(',',':')); open('data/world_debug.json','w').write(s)
with gzip.open(OUT+'world.json.gz','wb',7) as f: f.write(s.encode())
import os; print({f:os.path.getsize(OUT+f)//1024 for f in os.listdir(OUT)})
# debug picture
im=np.zeros((2048,2048,3),'uint8');q=sd4[::2,::2];im[...]=(222,212,190);im[q>0]=(74,160,160);im[built[::2,::2]]=(196,120,88);I=Image.fromarray(im);d=ImageDraw.Draw(I);k=2048/W;m_=lambda x,z:((x+HALF)*k,(z+HALF)*k)
for e in edges: d.line([m_(*p) for p in e['p']],fill=(255,0,0) if e['cl']<.85 else (20,40,200),width=2)
for b in BR:
    dx,dz=math.cos(b['a']),math.sin(b['a']);d.line([m_(b['x']-dx*b['s']/2,b['z']-dz*b['s']/2),m_(b['x']+dx*b['s']/2,b['z']+dz*b['s']/2)],fill=(255,240,60),width=3)
for m in mboats: d.point(m_(m[0],m[1]),fill=(0,0,0))
for x,z,_ in trees: x_,y_=m_(x,z);d.ellipse((x_-2,y_-2,x_+2,y_+2),fill=(60,130,50))
for c in cafes: x_,y_=m_(c[0],c[1]);d.ellipse((x_-3,y_-3,x_+3,y_+3),fill=(240,60,200))
I.save('/tmp/world.png'); I.crop((900,650,1500,1250)).resize((1200,1200)).save('/tmp/world_c.png')
Image.fromarray(np.concatenate([sv[...,:3],np.dstack([fl,np.zeros((1024,1024,1),'uint8')])],1)).resize((1600,800)).save('/tmp/fields.png')
