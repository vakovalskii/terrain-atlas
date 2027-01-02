from geom import *
from shapely import STRtree, to_geojson
from shapely.geometry import mapping,shape
from collections import Counter
from html import escape
import re
ext=box(37.34,55.355,37.645,55.527)
frame=transform(xy,ext)
entities={ (i['type'],i['id']):i for f in ['context','detail'] for i in json.loads((base/(f+'.json')).read_text())['elements'] }
def encode(g,**p):
    return {'type':'Feature','properties':p,'geometry':mapping(g)}
def fc(features):
    return {'type':'FeatureCollection','features':features}
def store(path,d):path.write_text(json.dumps(d,separators=(',',':'),ensure_ascii=False))
def rect(g):return g.intersection(frame) if not frame.contains(g) else g
data=[]
features=defaultdict(list)
area_names=[]
linear=defaultdict(list)
def rep(s):
    for u,v in [('улица','ул.'),('проспект','пр.'),('переулок','пер.'),('шоссе','ш.'),('бульвар','бул.'),('проезд','пр-д')]:
        s=re.sub(r'\b'+u+r'\b',v,s)
    return s
def simplify_round(g):
    return transform(lambda a,b:([round(i,6) for i in a],[round(i,6) for i in b]),transform(ll,g))
for (kind,ident),o in entities.items():
    tags=o.get('tags',{})
    land=tags.get('landuse','')
    nat=tags.get('natural','')
    le=tags.get('leisure','')
    name=tags.get('name:ru',tags.get('name',''))
    if kind=='node':
        if not name: continue
        k='station' if tags.get('railway') else tags.get('place','place')
        if name=='Дубровицы': continue
        p=Point(o['lon'],o['lat'])
        data.append(encode(p,k='place',t=k,n=name))
        continue
    if kind=='way' and (tags.get('highway') or tags.get('railway')=='rail' or tags.get('waterway') and nat!='water'):
        hw=tags.get('highway','').replace('_link','')
        if tags.get('railway')=='rail': k='rail';name=''
        elif tags.get('waterway'): k='creek' if tags['waterway']=='stream' else 'river'
        elif hw in ['motorway','trunk','primary','secondary']:k='main'
        elif hw in ['tertiary']:k='road'
        elif hw in ['residential','unclassified','living_street']:k='street'
        elif hw in ['service','track']:k='alley'
        else:k='path'
        for geom in lines(o['geometry']):
            clipped=rect(geom)
            for g in explode(clipped,'LineString'):
                if g.length>1:linear[k,rep(name)].append(g)
        continue
    if nat=='water':k='water'
    elif le in ('park','garden'):k='park'
    elif land=='forest' or nat=='wood':k='forest'
    elif le=='golf_course' or nat in ('scrub','wetland') or land=='orchard':k='shrub'
    elif le=='pitch' or land in ('grass','meadow') or nat=='grassland':k='grass'
    elif land=='residential':k='block'
    elif land=='allotments':k='allotment'
    elif land=='farmland':k='field'
    elif land in ('industrial','commercial'):k='work'
    elif land=='cemetery':k='cemetery'
    elif nat in ('sand','beach'):k='sand'
    else: continue
    g=make_area(o)
    if g is None or g.is_empty:continue
    for v in explode(rect(g),'Polygon'):
        if v.area<(240 if k in ('water','park') else 475):continue
        features[k].append(v)
        if k in ('park','water') and v.area>30000 and name:
            area_names.append(encode(transform(ll,v.representative_point()),k='place',t=k,n=name))
for k in list(features):
    geom=union_all(features[k]).simplify(1.25)
    polys=list(explode(geom,'Polygon'))
    features[k]=polys
    for v in polys:
        data.append(encode(simplify_round(orient(v,1)),k=k))
for (k,name),geoms in linear.items():
    merged=linemerge(geoms).simplify(.55)
    for v in explode(merged,'LineString'):
        features[k].append(v)
        data.append(encode(simplify_round(v),k=k,n=name))
data+=area_names
print(Counter(d['properties']['k'] for d in data),flush=True)
store(base/'context.fc.json',fc(data))
