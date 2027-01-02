'use strict';
// Map files stay in this tab. Keep only the polygon and fields used in the inspector.
window.parcelGeometry=(()=>{
 const {cadOf,clean}=window.landCheck;
 const fail=message=>{throw new Error(message)};
 const same=(p,q)=>p[0]===q[0]&&p[1]===q[1];
 const touches=(a,b)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1];
 const empty=()=>[Infinity,Infinity,-Infinity,-Infinity];
 function extend(b,[x,y]){
    b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],y);
    b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],y);
 }
 function extent(features){
    const b=empty();
    for(const {bbox} of features){extend(b,bbox);extend(b,bbox.slice(2))}
    return b;
 }
 function crs(doc){
    if(doc.crs==null)return '';
    const name=String(doc.crs.properties?.name||'').toUpperCase();
    if(/(?:^|[:/])CRS84$/.test(name))return '4326';
    const code=name.match(/(?:^|[:/])EPSG(?::[^:]*:|:|\/\d*\/)(4326|3857)$/);
    return code?.[1]||fail('Неизвестная система координат. Экспортируйте слой в WGS 84 (EPSG:4326).');
 }
 // Read XML as data. Ignore styles, descriptions, network links and other resources.
 function kml(text){
    if(/<!DOCTYPE|<!ENTITY/i.test(text))fail('Нужен KML без внешних описаний.');
    const xml=new DOMParser().parseFromString(text,'application/xml');
    const all=(node,name)=>Array.from(node.getElementsByTagNameNS('*',name));
    const value=(node,name)=>all(node,name)[0]?.textContent?.trim()||'';
    if(all(xml,'parsererror').length||xml.documentElement.localName!=='kml')fail('Нужен KML с контурами или GeoJSON. Координаты местной системы сначала переведите в WGS 84.');
    const ring=node=>value(node,'coordinates').split(/\s+/).map(pair=>{
       const xy=pair.split(',');
       if(!xy[0]||!xy[1])fail('В KML не хватает координат.');
       return [Number(xy[0]),Number(xy[1])];
    });
    const features=all(xml,'Placemark').map(node=>{
       const properties=Object.create(null);
       properties.name=value(node,'name');
       for(const field of [...all(node,'Data'),...all(node,'SimpleData')]){
          properties[field.getAttribute('name')]=field.localName==='Data'?value(field,'value'):field.textContent;
       }
       const coordinates=all(node,'Polygon').map(p=>{
          const outer=all(p,'outerBoundaryIs');
          if(outer.length!==1)fail('У полигона KML нужен один внешний контур.');
          return [ring(outer[0]),...all(p,'innerBoundaryIs').map(ring)];
       });
       return {type:'Feature',properties,geometry:{type:'MultiPolygon',coordinates}};
    });
    return {type:'FeatureCollection',features};
 }
 function fields(props,kind){
    const p=props?.options||{};
    const get=(...names)=>names.flatMap(k=>[p[k],props?.[k]]).map(s=>clean(s,300)).find(Boolean)||'';
    const name=get('name','label','Наименование');
    if(kind==='zones')return {name:get('zone_name','name_by_doc','type_zone','zone_type','ЗОУИТ')||name||'Зона без названия',reg:get('reg_numb_border','registry_number','Реестровый номер')};
    const number=get('cad','cad_num','cad_number','cadastral_number','cadNumber','Кадастровый номер');
    if(number&&!cadOf(number))fail('Проверьте кадастровый номер в файле участков.');
    return {
       cad:cadOf(number||name),
       category:get('category','category_type','land_category','Категория земель'),
       vri:get('vri','permitted_use_established_by_document','permitted_use','land_use','ВРИ','Вид разрешенного использования')
    };
 }
 function signedArea(ring){
    const [x,y]=ring[0];
    let sum=0;
    for(let i=1;i<ring.length;i++){
       const a=ring[i-1],b=ring[i];
       sum+=(a[0]-x)*(b[1]-y)-(a[1]-y)*(b[0]-x);
    }
    return sum/2;
 }
 const area=polys=>polys.reduce((total,poly)=>total+poly.reduce((sum,r,i)=>sum+(i?-1:1)*Math.abs(signedArea(r)),0),0);
 function parse(text,kind,bounds){
    text=text.trim();
    if(!text||text.length>8000000)fail('Выберите непустой файл до 8 МБ.');
    let doc;
    if(text.startsWith('<'))doc=kml(text);
    else try{doc=JSON.parse(text)}catch{fail('Не удалось прочитать GeoJSON. Нужен текстовый файл с контурами.')}
    const projection=crs(doc||{})||'4326';
    const rows=doc?.type==='FeatureCollection'?doc.features:[doc];
    if(!Array.isArray(rows)||!rows.length||rows.length>5000)fail('Нужен слой от 1 до 5 000 объектов.');
    let count=0;
    const features=[];
    for(const row of rows){
       const g=row?.type==='Feature'?row.geometry:row;
       if(!['Polygon','MultiPolygon'].includes(g?.type))fail('Слой должен содержать только полигоны. Точка объявления и ось трубы не задают границу.');
       for(const part of [row,g])if(part.crs&&crs(part)!==projection)fail('Для файла нужна единая система координат.');
       const polys=g.type==='Polygon'?[g.coordinates]:g.coordinates;
       const bbox=empty();
       const requireList=x=>Array.isArray(x)&&x.length?x:fail('Пустой или повреждённый контур.');
       const coordinates=requireList(polys).map(poly=>requireList(poly).map((ring,hole)=>{
          const line=requireList(ring).map(point=>{
             if(++count>150000)fail('Слишком много точек. Обрежьте слой до территории карты.');
             if(!Array.isArray(point)||!Number.isFinite(point[0])||!Number.isFinite(point[1]))fail('Проверьте пары координат границы.');
             let [x,y]=point;
             if(projection==='3857'){
                x=x/6378137*180/Math.PI;
                y=Math.atan(Math.sinh(y/6378137))*180/Math.PI;
             }
             if(Math.abs(x)>180||Math.abs(y)>85.051129)fail('Проверьте координаты. Нужны долгота и широта WGS 84 либо явно указанный EPSG:3857.');
             extend(bbox,[x,y]);return [x,y];
          });
          if(line.length<4||!same(line[0],line.at(-1)))fail('Кольцо должно быть замкнуто и содержать минимум три вершины.');
          const size=signedArea(line);
          if(!size)fail('В файле есть контур нулевой площади.');
          if((size>0)===!!hole)line.reverse();
          return line;
       }));
       if(!touches(bbox,bounds))continue;
       const properties=fields(row.properties,kind);
       features.push({type:'Feature',bbox,properties,geometry:{type:'MultiPolygon',coordinates}});
    }
    if(!features.length)fail('Все контуры вне загруженной карты. Проверьте регион и порядок координат.');
    return {features,skipped:rows.length-features.length};
 }
 // Include the edge of the polygon. Adjacent lots can both be returned at a shared edge.
 function side([x,y],ring){
    let inside=false;
    for(let i=1;i<ring.length;i++){
       const [a,b]=ring[i-1],[c,d]=ring[i];
       if(x>=Math.min(a,c)&&x<=Math.max(a,c)&&y>=Math.min(b,d)&&y<=Math.max(b,d)
          &&Math.abs((x-a)*(d-b)-(y-b)*(c-a))<1e-17)return 0;
       if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)inside=!inside;
    }
    return inside?1:-1;
 }
 function at(features,p){
    return features.filter(f=>touches(f.bbox,[...p,...p])&&f.geometry.coordinates.some(([outer,...holes])=>
       side(p,outer)>=0&&!holes.some(h=>side(p,h)>0)));
 }
 // Estimate square metres in a local tangent plane. Union first so overlapping zones count once.
 function overlap(parcel,zones){
    const lat=(parcel.bbox[1]+parcel.bbox[3])*Math.PI/360;
    const k=1-0.00669437999014*Math.sin(lat)**2;
    const scale=(6378137*Math.PI/180)**2*Math.cos(lat)*(1-0.00669437999014)/k**2;
    const polygon=parcel.geometry.coordinates;
    const total=area(polygon)*scale;
    if(!(total>0))fail('Не удалось оценить площадь участка.');
    const hits=[],pieces=[];
    const candidates=zones.filter(z=>touches(z.bbox,parcel.bbox));
    if(candidates.length>250)fail('Слишком много зон. Сократите область анализа.');
    for(const z of candidates){
       const cut=window.polygonClipping.intersection(polygon,z.geometry.coordinates);
       const square=area(cut)*scale;
       if(square>0){hits.push({zone:z,square});pieces.push(cut)}
    }
    const intersection=pieces.length>1?window.polygonClipping.union(...pieces):pieces[0]||[];
    const covered=area(intersection)*scale;
    if(!Number.isFinite(covered)||covered>total+0.01)fail('Проверьте топологию контуров.');
    return {total,covered,hits,intersection};
 }
 return {parse,at,overlap,extent};
})();
