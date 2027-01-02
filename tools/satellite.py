"""Один обзорный снимок карты посёлка из опубликованного WMS EOX, без преобразования пикселей."""
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen
import math,json
home=Path(__file__).resolve().parent
root=home.parent
(root/'work').mkdir(exist_ok=True)
west,south,east,north=(37.340,55.355,37.645,55.527)
def xy(x,y):
 return (6378137*math.radians(x),6378137*math.asinh(math.tan(math.radians(y))))
bounds=(*xy(west,south),*xy(east,north))
w=1940
h=round((bounds[3]-bounds[1])/(bounds[2]-bounds[0])*w)
url='https://tiles.maps.eox.at/map?'+urlencode(dict(SERVICE='WMS',VERSION='1.1.1',REQUEST='GetMap',LAYERS='s2cloudless-2025_3857',STYLES='',FORMAT='image/jpeg',WIDTH=w,HEIGHT=h,SRS='EPSG:3857',BBOX=','.join('%.2f'%n for n in bounds)))
with urlopen(url,timeout=45) as p:
 data=p.read()
 print(p.status,p.headers.get('Content-Type'),len(data),w,h)
 if not data.startswith(bytes([255,216,255])):print(data[:420]);raise SystemExit(1)
 (root/'web'/'sentinel-2025.jpg').write_bytes(data)
(root/'work'/'satellite-url.txt').write_text(url+'\n')
