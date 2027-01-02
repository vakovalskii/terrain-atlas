"""Иллюстративные карточки. Все цены и условия придуманы. Координаты служат для демонстрации карты."""
from geom import RADIUS_M,xy,ll,lat0,lon0,base,root,transform,Point,box,explode
from shapely import STRtree,make_valid
from shapely.geometry import shape
from shapely.ops import nearest_points
from collections import defaultdict
from datetime import date,timedelta
import numpy as np
import json,math,random
from html import escape

web=root/'web'
previews=web/'previews'
previews.mkdir(exist_ok=True)
def read(key):
    return json.loads((base/key).read_text())
def compact(x):
    return json.dumps(x,separators=(',',':'),ensure_ascii=False).replace('<','\\u003c')

names=defaultdict(list)
regions=defaultdict(list)
for row in read('context.fc.json')['features']:
    pr=row['properties']
    kind=pr['k']
    if kind=='place':continue
    regions[kind].append(make_valid(transform(xy,shape(row['geometry']))))
    names[kind].append(pr.get('n',''))
for row in read('amenities.json')['elements']:
    t=row['tags']
    p=row.get('center',row)
    if t.get('railway') in ('station','halt') and t.get('name'):kind='station'
    elif t.get('highway')=='bus_stop':kind='bus'
    elif t.get('shop'):kind='shop'
    elif t.get('amenity') in ('school','kindergarten'):kind=t['amenity']
    else:continue
    regions[kind].append(Point(xy(p['lon'],p['lat'])))
    names[kind].append(t.get('name',''))
for row in read('output/buildings.geojson')['features']:
    regions['building'].append(make_valid(transform(xy,shape(row['geometry']))))
trees={k:STRtree(v) for k,v in regions.items()}
grid=read('grid-complete.json')
values=np.fromfile(web/'dem/heights.bin','<i2').reshape((grid['height'],grid['width']))
def height(x,y):
    lon,lat=ll(x,y)
    i=math.floor(((lon+180)/360*8192-grid['x0'])*256/grid['step'])
    j=math.floor(((1-math.asinh(math.tan(math.radians(lat)))/math.pi)*4096-grid['y0'])*256/grid['step'])
    return int(values[j,i])
def distance(p,kind):
    idx=trees[kind].nearest(p)
    return p.distance(regions[kind][idx])
def area_at(x,y):
    p=Point(x,y)
    d={}
    for k in ['bus','station','shop','school','kindergarten','rail','water','river','creek','main']:
        if k in trees:
            d[k]=max(10,round(distance(p,k)/10)*10)
            if k=='station':
                d['stationName']=names[k][trees[k].nearest(p)]
    d['water']=min(d['water'],d.pop('river'))
    k=min(['street','road','alley'],key=lambda k:distance(p,k))
    idx=trees[k].nearest(p)
    q=nearest_points(p,regions[k][idx])[1]
    pano=dict(pt=[round(v,6) for v in ll(q.x,q.y)],distance=round(p.distance(q)),angle=round(math.degrees(math.atan2(x-q.x,y-q.y)))%360,name=names[k][idx] or 'Ближайший проезд')
    return d,pano
def pick(x,y):
    # Демонстрационная метка вне контуров строений и открытой воды.
    rng=random.Random(round(x*7000+y))
    possible=[]
    for k in range(65):
        a,b=x+rng.randint(-210,210),y+rng.randint(-210,210)
        p=Point(a,b)
        if math.hypot(a,b)>4850:continue
        road=min(distance(p,k) for k in ('street','alley','road'))
        if min(distance(p,k) for k in ('water','river','rail','main'))<30:continue
        if distance(p,'building')<8 or road<8:continue
        possible.append((.27*math.hypot(a-x,b-y)+abs(road-35),a,b))
    _,x,y=min(possible)
    return x,y

def svg_start():
    return '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="550" viewBox="0 0 900 550" font-family="Arial, sans-serif">'
def path(points):
    return 'M'+' '.join(f'{x:.1f},{y:.1f}' for x,y in points)
def overview(name,x,y,s,filename,tag,markers=True):
    out=[svg_start(),'<rect width="900" height="550" fill="#f2f2e8"/>']
    bounds=box(x-450/s,y-275/s,x+450/s,y+275/s)
    def local(g):
        return path([(450+(a-x)*s,275-(b-y)*s) for a,b in g.coords])
    fills=dict(block='#e5e3d9',work='#e8e7ea',field='#f1eccd',allotment='#d1e8cb',grass='#d0e6bc',forest='#91c9a2',shrub='#b8dcb0',park='#acd59d',water='#7fc6e2',building='#c2b9a7')
    for k,c in fills.items():
        if k not in trees or (k=='building' and s<.1):continue
        for i in sorted(trees[k].query(bounds)):
            clipped=regions[k][i].intersection(bounds).simplify(.5/s)
            for geom in explode(clipped,'Polygon'):
                if geom.is_empty:continue
                d=local(geom.exterior)+'Z'+''.join(local(l)+'Z' for l in geom.interiors)
                out.append(f'<path d="{d}" fill="{c}" fill-rule="evenodd"/>')
    for k,c,w in [('river','#73bde2',8),('creek','#73bde2',2),('alley','#fff',2.6),('street','#fff',5),('road','#fff',7),('main','#ffce78',7),('rail','#8c9991',2.5)]:
        if k not in trees or (k=='alley' and s<.1):continue
        for i in sorted(trees[k].query(bounds)):
            cut=regions[k][i].intersection(bounds).simplify(.6/s)
            for g in explode(cut,'LineString'):
                if g.is_empty:continue
                out.append(f'<path d="{local(g)}" stroke="{c}" stroke-width="{w if s>.1 else w*.36}" stroke-linecap="round" fill="none"/>')
    if markers:
        out.append('<circle cx="450" cy="275" r="36" fill="#e55832" opacity=".22"/><circle cx="450" cy="275" r="17" fill="#d84b25" stroke="#fff" stroke-width="6"/>')
        out.append(f'<rect x="22" y="19" width="350" height="52" rx="15" fill="#fff"/><text x="43" y="54" font-size="26" font-weight="bold" fill="#164739">{escape(name)} · {tag} м</text>')
    else:
        out.append(f'<circle cx="450" cy="275" r="{RADIUS_M*s}" fill="none" stroke="#0e755a" stroke-width="1.8" stroke-dasharray="6 4"/><text x="450" y="277" font-weight="bold" text-anchor="middle" font-size="17" fill="#173b32">Дубровицы</text>')
    out.append('<text x="880" y="530" font-size="16" text-anchor="end" fill="#284332" stroke="white" stroke-width="3" paint-order="stroke">© OpenStreetMap contributors</text></svg>')
    filename.write_text(''.join(out))

def profile(x,y,filename):
    steps=list(range(-500,501,25))
    a=[height(x+i,y) for i in steps]
    low=math.floor((min(a)-3)/5)*5
    high=math.ceil((max(a)+3)/5)*5
    coord=lambda v:435-(v-low)*294/(high-low)
    points=[(103+720*i/40,coord(v)) for i,v in enumerate(a)]
    s=[svg_start(),'<rect width="900" height="550" fill="#f5f8f5"/>','<text x="45" y="62" font-size="36" fill="#122d27" font-weight="bold">Профиль поверхности</text><text x="46" y="99" font-size="24" fill="#486460">1 км с запада на восток через метку</text>']
    for h in [low,(high+low)//2,high]:
        sy=coord(h)
        s.append(f'<path d="M103 {sy}h720" stroke="#c3d5ce" stroke-width="2"/><text fill="#647d73" x="22" y="{sy+8}" font-size="23">{h} м</text>')
    d=path(points)
    s.append(f'<path d="{d}L823 435H103Z" fill="#9bd1bc" opacity=".6"/><path d="{d}" fill="none" stroke="#007458" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>')
    sy=points[20][1]
    s.append(f'<path d="M463 130V435" stroke="#184837" stroke-width="2.5" stroke-dasharray="9 8"/><circle cx="463" cy="{sy}" r="11" stroke="white" stroke-width="4" fill="#e66036"/>')
    s.append(f'<rect x="401" y="{sy-63}" rx="12" width="124" height="44" fill="#073f33"/><text x="463" y="{sy-32}" text-anchor="middle" font-size="26" font-weight="bold" fill="#fff">≈ {a[20]} м</text>')
    s.append('<g font-size="24" fill="#214d42"><text x="103" y="477">−500 м</text><text x="463" y="477" text-anchor="middle">Метка</text><text x="823" y="477" text-anchor="end">+500 м</text></g><text x="47" y="528" font-size="19" fill="#486460">Copernicus GLO-30 · шаг исходной модели ≈ 30 м · включая деревья и здания</text></svg>')
    filename.write_text(''.join(s))

# Имя, смещение в метрах, площадь, цена в млн, использование, проверка, сухой и ровный, газ, предмет уточнения
items=[
 ('Тихая поляна',-530,-350,12.5,7.8,'ИЖС','visit',True,'На границе','Запросить схему газопровода, мощность и стоимость работ до дома.'),
 ('Лесная терраса',-1400,980,15,9.2,'ИЖС','visit',True,'Подведён','Сверить акт подключения и место въезда. Уточнить дренаж весной.'),
 ('Луговой',1480,-1080,10,6.2,'ИЖС','visit',True,'Рядом','Проверить трассу сети, возможность врезки, подъезд для техники.'),
 ('Южный сад',-1170,-2540,18,10.4,'ИЖС','ask',True,'По границе','Выяснить, есть ли ограничения на строительство возле трубы.'),
 ('Сосновая гряда',-2740,1550,9,4.8,'ИЖС','ask',False,'Подведён','Оценить перепад перед выбором фундамента.'),
 ('За рекой',620,1020,14,8.6,'ИЖС','ask',False,'Уточнить','Уточнить весеннее подтопление и отметку дороги.'),
 ('Северный склон',-820,2780,11,5.6,'ИЖС','ask',False,'Рядом','Запросить топографическую съёмку и расчёт земляных работ.'),
 ('Роща',2370,2060,6,4.25,'Садоводство','other',True,'Уточнить','Сверить назначение земли и доступ к дороге.'),
 ('Над прудом',-3040,-740,13.5,8.4,'ИЖС','ask',False,'По границе','Выяснить уровень грунтовых вод и направление стока.'),
 ('Дальний луг',-3620,-2180,24,12.5,'ИЖС','special',True,'Уточнить','Проверить условия подряда и плату за содержание дорог.'),
 ('Малая долина',2220,-2700,16,8.9,'ИЖС','ask',False,'Уточнить','Запросить весенние фотографии, проверить ширину подъезда.'),
 ('Восточный',3560,890,8.6,5.25,'ДНП','other',True,'Рядом','Сопоставить назначение участка с планами на строительство.'),
 ('Берёзовый мыс',540,-3260,14.2,8.15,'ИЖС','special',False,'Подведён','Сверить документы на старое строение. Оценить демонтаж.'),
 ('Зелёный бор',1150,3780,11.5,7.35,'ИЖС','ask',True,'Уточнить','Узнать про газ, электричество и отвод дождевой воды.'),
]
geo=dict(name='Дубровицы',regionCode='50',bounds=[37.34,55.355,37.645,55.527],image=[37.34,55.355,37.645,55.527],buildings=read('output/summary.json')['bounds'],grid=grid)
circle=[list(map(lambda v:round(v,7),ll(RADIUS_M*math.cos(math.radians(i)),RADIUS_M*math.sin(math.radians(i))))) for i in range(360)]
ring=dict(type='Feature',properties={},geometry=dict(type='Polygon',coordinates=[circle+[circle[0]]]))
at='2026-09-15T12:00:00+03:00'
cards=[]
for i,(name,x,y,area,price,purpose,stage,dry,gas,todo) in enumerate(items,1):
    x,y=pick(x,y)
    n=100+i
    d=round(math.hypot(x,y))
    near,pano=area_at(x,y)
    point=[round(v,7) for v in ll(x,y)][::-1]
    alt=height(x,y)
    overview(name,x,y,.72,previews/f'{n}.svg',alt)
    profile(x,y,previews/f'{n}-profile.svg')
    price=round(price*1e6)
    power='15 кВт' if i%3 else 'Уточнить мощность'
    water='Центральная' if i%2 else 'Скважина'
    desc='Ровный и сухой по условию примера.' if dry else 'Влажность грунта и уклон требуют проверки.'
    text=f'Учебная карточка «{name}». Условный участок {area} соток. {desc} Электричество — {power.lower()}. Вода — {water.lower()}. Газ — {gas.lower()}. Все условия и цены вымышлены. Место выбрано для демонстрации, участок не продаётся.'
    row=dict(id=n,sourceId=n,order=i,sourceArea=area,area=area,price=price,unit=round(price/area),purpose=purpose,address=name,point=point,accuracy='demo',dist=d,alt=alt,pano=pano,near=near,stage=stage,flatDry=dry,gasNear=gas!='Уточнить',gas=gas,water=water,power=power,info=desc,check=todo,text=text,date=str(date(2026,9,15)-timedelta(i)),photos=[f'previews/{n}.svg',f'previews/{n}-profile.svg'],offline=[1,2],demo=True)
    # Deliberately fictional records to demonstrate ambiguous uses and conflicts.
    if n not in (109,111):
        use={
          106:('Земли сельскохозяйственного назначения','1.16 · ЛПХ на полевом участке'),
          108:('Земли сельскохозяйственного назначения','13.2 · Ведение садоводства'),
          112:('Земли населённых пунктов','13.1 · Ведение огородничества'),
          114:('Земли населённых пунктов','2.2 · ЛПХ на приусадебном участке')
        }.get(n,('Земли населённых пунктов','2.1 · Для индивидуального жилищного строительства'))
        row['exampleLand']=dict(category=use[0],vri=use[1])
    cards.append(row)
    print(n,name,alt,'м')
overview('Дубровицы',0,0,900/15800,web/'fallback.svg',None,False)
state=dict(demo=True,radiusM=RADIUS_M,center=[lon0,lat0],geo=geo,circle=ring,history=[],first=at,asof=at,cards=cards,total=len(cards))
(web/'listings.js').write_text("'use strict';\nwindow.LAND="+compact(state)+";\n")
