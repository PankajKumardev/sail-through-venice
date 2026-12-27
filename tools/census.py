import json,collections
d=json.load(open('data/raw/osm.json'));E=d['elements'];print(len(E), d.get('osm3s'))
c=collections.Counter()
for e in E:
  t=e.get('tags',{})
  for k in ('building','building:part','natural','waterway','highway','man_made','leisure','landuse','place','amenity','route'):
    if k in t: c[(e['type'],k,t[k])]+=1
for k,v in c.most_common(90): print(v,k)
b=[e for e in E if 'building' in e.get('tags',{})]
print('bld',len(b),*[ (k,sum(k in e['tags'] for e in b)) for k in ('building:levels','height','roof:shape','building:colour','name')])
