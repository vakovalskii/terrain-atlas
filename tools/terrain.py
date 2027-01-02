"""Сборка тайлов Terrain RGB для демонстрационной карты, из одного GLO-30."""
from pathlib import Path
from math import floor, radians, pi, cos, asinh, tan, sqrt
import subprocess, json
import numpy as np
import rasterio
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

root = Path(__file__).resolve().parents[1]
out = root/'web'/'dem'
source = root/'work'/'dem.tif'
stem = 'Copernicus_DSM_COG_10_N55_00_E037_00_DEM'
url = f'https://copernicus-dem-30m.s3.amazonaws.com/{stem}/{stem}.tif'
if not source.is_file():
    source.parent.mkdir(parents=True, exist_ok=True)
    tmp = source.with_suffix('.part')
    subprocess.run(['curl','-fSL','--retry','2',url,'-o',str(tmp)], check=True)
    tmp.replace(source)
with rasterio.open(source) as ds:
    assert ds.crs.to_epsg() == 4326 and np.allclose(ds.xy(0,0), (37,56))
    grid = ds.read(1)
    assert grid.shape == (3600,2400) and np.isfinite(grid).all()

def pixel(z,lon,lat):
    return floor((lon+180)/360*2**z), floor((1-asinh(tan(radians(lat)))/pi)*2**(z-1))

def encode(h):
    code = np.rint((h.astype('float64')+10000)*10).astype(np.uint32)
    return np.stack([code>>16,(code>>8)&255,code&255],axis=-1).astype('uint8')

bounds = (37.35,55.36,37.63,55.52)
for z in range(9,14):
    x0,y0 = pixel(z,bounds[0],bounds[-1])
    x1,y1 = pixel(z,bounds[2],bounds[1])
    spacing = 2*pi*6378137*cos(radians(55.44))/(256*2**z)
    sigma = sqrt(max(0,spacing**2-30**2)/12)
    values = gaussian_filter(grid,(sigma/30.9,sigma/26.4)) if sigma>0 else grid
    offset = (np.arange(256)+0.5)/256
    for x in range(x0,x1+1):
        folder=out/str(z)/str(x)
        folder.mkdir(parents=True,exist_ok=True)
        for y in range(y0,y1+1):
            lon,lat = np.meshgrid((x+offset)*360/2**z-180, np.degrees(np.arctan(np.sinh(pi*(1-2*(y+offset)/2**z)))))
            h = map_coordinates(values,[(56-lat)*3600,(lon-37)*2400],order=1,mode='nearest')
            rgb = encode(h)
            back = np.dot(rgb.astype('int32'),[65536,256,1])/10.-10000.
            assert np.max(np.abs(h-back))<=.0501
            Image.fromarray(rgb).save(folder/(str(y)+'.png'),compress_level=9)
    print('z',z,(x1-x0+1)*(y1-y0+1),'tiles')
cfg=dict(x0=x0,y0=y0,cols=x1-x0+1,rows=y1-y0+1,z=z,bounds=bounds)
(root/'work'/'grid.json').write_text(json.dumps(cfg))
