import json,math
from PIL import Image,ImageDraw
d=json.load(open('data/raw/osm.json'));E=d['elements']
LAT0,LON0=45.4375,12.3310; KX=111320*math.cos(math.radians(LAT0)); KY=110950
P=lambda g:[((p['lon']-LON0)*KX,-(p['lat']-LAT0)*KY) for p in g]
S=0.8;W=2200;H=2000
im=Image.new('RGB',(W,H),(225,215,190));dr=ImageDraw.Draw(im)
T=lambda pts:[(W/2+x*S,H/2+y*S) for x,y in pts]
def polys(e):
  if e['type']=='way' and 'geometry' in e: return [('outer',P(e['geometry']))]
  if e['type']=='relation': return [(m['role'],P(m['geometry'])) for m in e['members'] if m.get('geometry')]
  return []
for e in E:
  t=e.get('tags',{})
  if t.get('natural')=='water':
    for r,p in polys(e):
      if len(p)>2 and r=='outer': dr.polygon(T(p),fill=(70,160,160))
    if e['type']=='relation' or 'name' in t: print(e['type'],e['id'],t.get('name'),t.get('water'),len(e.get('members',[])),[ (m['role'],len(m.get('geometry',[]))) for m in e.get('members',[])][:12])
for e in E:
  t=e.get('tags',{})
  if 'building' in t:
    for r,p in polys(e):
      if len(p)>2: dr.polygon(T(p),fill=(190,110,80) if r!='inner' else (225,215,190),outline=(110,60,40))
for e in E:
  t=e.get('tags',{})
  if t.get('man_made')=='bridge':
    for r,p in polys(e):
      if len(p)>2: dr.polygon(T(p),fill=(250,240,80))
  if t.get('man_made')=='pier':
    for r,p in polys(e):
      if len(p)>1: dr.line(T(p),fill=(120,60,20),width=2)
  if t.get('waterway') and t['waterway']=='canal':
    for r,p in polys(e): dr.line(T(p),fill=(10,40,220),width=1)
  if t.get('natural')=='coastline':
    for r,p in polys(e): dr.line(T(p),fill=(255,0,0),width=3)
im.save('/tmp/peek.png')
