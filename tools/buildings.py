"""Build a local, narrow MapLibre building overlay from a single Overpass JSON extract."""
from collections import Counter
from geom import RADIUS_M
import json, gzip, math
from pathlib import Path
from pyproj import Transformer
from shapely import Polygon, MultiPolygon, transform, make_valid, union_all, box
from shapely.ops import polygonize
from shapely.geometry import LineString, mapping, Point, shape
from shapely.geometry.polygon import orient
from shapely.strtree import STRtree
import mercantile
import mapbox_vector_tile as mvt
from mapbox_vector_tile.encoder import on_invalid_geometry_make_valid

BASE=Path(__file__).resolve().parent.parent/'work'
OUT=BASE/'output'
OUT.mkdir(exist_ok=True)
CENTER=(37.4876297,55.4400186)
Z=14
EXTENT=8192
SCALE=10**6
MERC=Transformer.from_crs('EPSG:4326','EPSG:3857',always_xy=True)
FLAT=Transformer.from_crs('EPSG:4326',f'+proj=aeqd +lon_0={CENTER[0]} +lat_0={CENTER[1]} +ellps=WGS84 +units=m',always_xy=True)
OMIT={'construction','ruins','collapsed','no','roof','carport','shelter','parking_entrance'}
def xy(arr):
    return [(p['lon'],p['lat']) for p in arr if p]
def polygons(g):
    if g is None or g.is_empty: return
    if g.geom_type=='Polygon':
        if g.area>0:yield g
    elif hasattr(g,'geoms'):
        for part in g.geoms: yield from polygons(part)
def feature_geom(o):
    if o['type']=='way':
        shell=xy(o['geometry'])
        if len(shell)<4 or shell[0]!=shell[-1]:return None
        result=Polygon(shell)
    else:
        outer=[];inner=[]
        for m in o['members']:
            if m['type']!='way' or not m.get('geometry'):continue
            pts=xy(m['geometry'])
            if len(pts)>=2:(inner if m.get('role')=='inner' else outer).append(LineString(pts))
        result=union_all(list(polygonize(outer)))
        if inner:result=result.difference(union_all(list(polygonize(inner))))
    return result if result.is_valid else make_valid(result)
def rounded_coords(obj):
    if isinstance(obj,(list,tuple)):return [rounded_coords(item) for item in obj]
    return round(obj,6)
def metadict(tags,area):
    explicit=tags.get('height')
    if explicit:
        try:
            measured=float(explicit.replace(',','.').rstrip(' m'))
            if 0<measured<300:return {'h':measured,'estimated':False,'source':'height'}
        except ValueError:pass
    lev=tags.get('building:levels')
    if lev:
        try:
            n=float(lev)
            roof=float(tags.get('roof:height',float(tags.get('roof:levels',0))*2.5))
            if 0<n<100:return {'h':round(3*n+roof,2),'estimated':True,'source':'levels'}
        except ValueError:pass
    k=tags['building']
    if k in ('service','garage','garages','shed','kiosk','pavilion','greenhouse','toilets') or (k=='yes' and area<45):h=3
    elif k in ('apartments','dormitory'):h=15
    elif k in ('office','school','hospital'):h=9
    elif k in ('church','chapel'):h=10
    elif k in ('industrial','warehouse','hangar','sports_hall'):h=7
    elif k=='yes' and area<92:h=4.5
    else:h=6
    return {'h':h,'estimated':True,'source':'type'}
def run():
    src=json.loads((BASE/'buildings.json').read_text())
    assert 'remark' not in src
    known=set(); counts=Counter(); radius=Counter()
    objs=[]; mgs=[]; features=[]; missing=[]
    for o in src['elements']:
        tags=o['tags']
        if tags['building'] in OMIT or tags.get('ruins')=='yes' or tags.get('demolished')=='yes':
            counts['omitted']+=1;continue
        gg=feature_geom(o)
        parts=[orient(part,1) for part in polygons(gg)]
        if not parts:
            missing.append(o['id']);continue
        geom=parts[0] if len(parts)==1 else MultiPolygon(parts)
        geom_flat=transform(geom,FLAT.transform,interleaved=False)
        if geom_flat.area<1:
            counts['tiny']+=1;continue
        if geom_flat.distance(Point(0,0))>5251:
            counts['outside']+=1;continue
        key=geom.normalize().wkb
        if key in known:
            counts['duplicate']+=1; continue
        known.add(key)
        h=metadict(tags,geom_flat.area)
        counts[h['source']]+=1
        if geom_flat.distance(Point(0,0))<=RADIUS_M:
            radius[h['source']]+=1
        if o['type']=='relation':counts['relations']+=1
        coords=mapping(geom)
        ident=len(features)+1
        obj={'type':'Feature','id':ident,'geometry':{'type':coords['type'],'coordinates':rounded_coords(coords['coordinates'])},'properties':h}
        if not shape(obj['geometry']).is_valid:
            obj['geometry']=mapping(geom)
        if not shape(obj['geometry']).is_valid:
            obj['geometry']=mapping(union_all(parts))
        assert shape(obj['geometry']).is_valid
        features.append(obj)
        mgs.append(transform(shape(obj['geometry']),MERC.transform,interleaved=False))
        objs.append((ident,h))
    fc={'type':'FeatureCollection','features':features}
    raw=json.dumps(fc,ensure_ascii=False,separators=(',',':')).encode()
    (OUT/'buildings.geojson').write_bytes(raw)
    (OUT/'buildings.geojson.gz').write_bytes(gzip.compress(raw,compresslevel=9,mtime=0))
    print('GeoJSON',len(features),'bytes',len(raw),'gzip',(OUT/'buildings.geojson.gz').stat().st_size,'counts',counts,'inside demo circle',radius,'missing',len(missing),flush=True)
    rtree=STRtree(mgs)
    bounds=[g.bounds for g in mgs]
    minlon,minlat=mercantile.lnglat(min(a[0] for a in bounds),min(a[1] for a in bounds))
    maxlon,maxlat=mercantile.lnglat(max(a[2] for a in bounds),max(a[3] for a in bounds))
    rb=[math.floor(minlon*SCALE)/SCALE,math.floor(minlat*SCALE)/SCALE,math.ceil(maxlon*SCALE)/SCALE,math.ceil(maxlat*SCALE)/SCALE]
    tile_n=0; tile_bytes=[]; decoded=set(); tiles_seen=0; gzip_bytes=0
    expected=dict(objs)
    for t in mercantile.tiles(*rb,zooms=Z):
        bb=mercantile.xy_bounds(t)
        ext=(bb.right-bb.left)*16/EXTENT
        clip=box(bb.left-ext, bb.bottom-ext, bb.right+ext, bb.top+ext)
        rows=[]
        for i in rtree.query(clip):
            geometry=mgs[i]
            if not clip.covers(geometry):
                pieces=list(polygons(geometry.intersection(clip)))
                if not pieces:continue
                geometry=pieces[0] if len(pieces)==1 else MultiPolygon(pieces)
            ident,attrs=objs[i]
            rows.append(dict(id=ident,geometry=geometry,properties=attrs))
        rawtile=mvt.encode({'name':'buildings','features':rows},default_options={'quantize_bounds':tuple(bb),'extents':EXTENT,'on_invalid_geometry':on_invalid_geometry_make_valid})
        pbf=BASE.parent/'web'/'buildings'/str(Z)/str(t.x)/(str(t.y)+'.pbf')
        pbf.parent.mkdir(exist_ok=True,parents=True);pbf.write_bytes(rawtile)
        compact=BASE/'tiles-gzip'/pbf.relative_to(BASE.parent/'web'/'buildings')
        compact.parent.mkdir(exist_ok=True,parents=True)
        compressed=gzip.compress(rawtile,compresslevel=9,mtime=0)
        compact.write_bytes(compressed)
        gzip_bytes+=len(compressed)
        tile_bytes.append(len(rawtile));tile_n+=1
        data=mvt.decode(rawtile)['buildings']['features']
        for feature in data:
            decoded.add(feature['id']);tiles_seen+=1
            p=feature['properties']
            assert shape(feature['geometry']).is_valid and p==expected[feature['id']]
            assert p['h']>0 and ((p['source']=='height')==(not p['estimated']))
    lost={e[0] for e in objs}-decoded
    summary={'center_lng_lat':CENTER,'radius_m':RADIUS_M,'context_m':5250-RADIUS_M,'bounds':rb,'osm_asof':src['osm3s']['timestamp_osm_base'],'features':len(features),'distribution':dict(counts),'in_radius':dict(radius),'unusable_geometry_ids':missing,'minzoom':Z,'maxzoom':Z,'tile_extent':EXTENT,'tiles':tile_n,'bytes_tiles':sum(tile_bytes),'max_tile':max(tile_bytes),'geojson_bytes':len(raw),'geojson_gz_bytes':(OUT/'buildings.geojson.gz').stat().st_size,'decoded_unique':len(decoded),'geometry_drops':sorted(lost)}
    summary.update(bytes_tiles_gzip=gzip_bytes,decoded_fragments=tiles_seen)
    (OUT/'summary.json').write_text(json.dumps(summary,indent=2)+'\n')
    print(summary["tiles"],"tiles,",len(features),"buildings,",len(lost),"dropped")
    assert not lost
if __name__=='__main__':run()
