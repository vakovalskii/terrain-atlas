"""Однократная загрузка открытых данных для сборки. Повторно использует готовые файлы."""
import json
import subprocess
from pathlib import Path

tools=Path(__file__).resolve().parent
work=tools.parent/'work'
work.mkdir(exist_ok=True)
for layer in ('context','buildings','detail','amenities'):
    dst=work/(layer+'.json')
    if dst.exists():
        print('Есть локальная копия',layer)
        continue
    tmp=dst.with_suffix('.tmp')
    subprocess.run(['curl','-fsSL','--max-time','240','--retry','1',
        '-A','TerrainAtlas/1.0 (offline noncommercial map for land comparison)',
        '-H','Accept: application/json','--data-urlencode',f'data@{tools/(layer+".ql")}',
        'https://overpass-api.de/api/interpreter','--output',str(tmp)],check=True)
    data=json.loads(tmp.read_bytes())
    if data.get('remark') or not data.get('elements'):
        raise ValueError(f'Неполный ответ Overpass для {layer}')
    tmp.replace(dst)
    print(layer,len(data['elements']))
