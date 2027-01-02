from pathlib import Path
import json,math
from collections import defaultdict
from pyproj import Transformer
from shapely import Point,LineString,Polygon,MultiLineString,MultiPolygon,box,make_valid,union_all,simplify,intersection
from shapely.ops import polygonize,linemerge,transform
from shapely.geometry.polygon import orient
base=Path(__file__).resolve().parent
root=base.parent
base=root/'work'
RADIUS_M=4500
lat0,lon0=55.4400186,37.4876297
proj=f'+proj=aeqd +lat_0={lat0} +lon_0={lon0} +ellps=WGS84 +units=m'
xy=Transformer.from_crs('EPSG:4326',proj,always_xy=True).transform
ll=Transformer.from_crs(proj,'EPSG:4326',always_xy=True).transform
W,H=7900,5700
frame=box(-W,-H,W,H)
def projected(geo):
    return [xy(p['lon'],p['lat']) for p in geo if p]
def lines(geo):
    chain=[]
    for p in geo:
        if p:chain.append(xy(p['lon'],p['lat']))
        else:
            if len(chain)>1: yield LineString(chain)
            chain=[]
    if len(chain)>1:yield LineString(chain)
def explode(g,what):
    if g is None or g.is_empty:return
    if g.geom_type==what:yield g
    elif hasattr(g,'geoms'):
        for piece in g.geoms:yield from explode(piece,what)
def make_area(i):
    if i['type']=='way':
        points=projected(i['geometry'])
        if len(points)<4 or points[0]!=points[-1]:return
        return make_valid(Polygon(points))
    parts=defaultdict(list)
    for member in i['members']:
        if member['type']!='way':continue
        parts['in' if member.get('role')=='inner' else 'out'].extend(lines(member.get('geometry',[])))
    def stitch(ls):return union_all(list(polygonize(ls)))
    outer=stitch(parts['out'])
    return outer.difference(stitch(parts['in'])) if parts['in'] else outer
