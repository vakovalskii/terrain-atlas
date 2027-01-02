'use strict';
/* Карта строится из локальных векторных слоёв OSM. Поверхность подключается только в объёмном режиме. */
window.makeAtlas = function makeAtlas(client){
 const el=id=>document.getElementById(id), land=window.LAND, center=land.center;
 const mapEl=el('map'),wrap=el('mapArea'), pins=el('pins');
 const local=p=>new URL('./'+p+'/',document.baseURI).href+'{z}/{x}/{y}.';
 const {bounds:baseBounds,buildings:houseBounds,image:photoBounds,grid,name:placeName}=land.geo;
 const corners=([w,s,e,n])=>[[w,n],[e,n],[e,s],[w,s]];
 const [west,south,east,north]=photoBounds;
 const lonScale=111320*Math.cos(center[1]*Math.PI/180);
 const westOuter=west-1,eastOuter=east+1,southOuter=south-1,northOuter=north+1;
 const xy=r=>[r.point[1],r.point[0]], motion=ms=>matchMedia('(prefers-reduced-motion:reduce)').matches?0:ms;
 const label='Inter', street='street', satellite='sat', model='3d';
 const point=(coordinates,properties={})=>({type:'Feature',properties,geometry:{type:'Point',coordinates}});
 const zoom=(...stops)=>['interpolate',['linear'],['zoom'],...stops];
 const eq=(k,v)=>['==',['get',k],v];
 const localLayer=(id,type,kind,paint,layout={},minzoom=0)=>({id,type,source:'base','source-layer':'local',minzoom,filter:eq('k',kind),layout,paint});
 const sources={
   base:{type:'vector',tiles:[local('base')+'pbf'],minzoom:9,maxzoom:13,bounds:baseBounds},
   houses:{type:'vector',tiles:[local('buildings')+'pbf'],minzoom:14,maxzoom:14,bounds:houseBounds},
   view:{type:'image',url:new URL('./sentinel-2025.jpg',document.baseURI).href,coordinates:corners(photoBounds)},
   ring:{type:'geojson',data:land.circle,tolerance:0},
   mask:{type:'geojson',data:{type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[[[westOuter,southOuter],[eastOuter,southOuter],[eastOuter,northOuter],[westOuter,northOuter],[westOuter,southOuter]],land.circle.geometry.coordinates[0]]}}},
   terrainColor:{type:'image',url:new URL('./dem/elevation.png',document.baseURI).href,coordinates:corners(grid.extent)},
   contours:{type:'geojson',data:new URL('./dem/contours.json',document.baseURI).href,tolerance:.6},
   origin:{type:'geojson',data:point(center)}
 };
 const layers=[{id:'paper',type:'background',paint:{'background-color':'#ecf1e5'}}];
 const fills={block:'#f2eee9',work:'#e8e8e4',allotment:'#e9efdf',field:'#edf1da',grass:'#dbeed2',shrub:'#cce7c5',cemetery:'#d5e6dc',forest:'#b9dfba',park:'#c1e7b9',sand:'#f2e9c7',water:'#9aceeb'};
 for(const [k,c] of Object.entries(fills))layers.push(localLayer(k,'fill',k,{'fill-color':c}));
 layers.splice(layers.findIndex(l=>l.id==='water'),0,
  {id:'heights',source:'terrainColor',type:'raster',layout:{visibility:'none'},paint:{'raster-opacity':.84,'raster-fade-duration':0}},
  {id:'isolines',source:'contours',type:'line',layout:{visibility:'none','line-join':'round'},paint:{'line-color':'#563d2e','line-opacity':zoom(10,.14,13,.35,16,.57),'line-width':zoom(9,.5,12,.72,17,1.4)}}
 );
 const line=(id,k,color,width,min=0,extra={})=>layers.push(localLayer(id,'line',k,{'line-color':color,'line-width':width,...extra},{'line-join':'round','line-cap':'round'},min));
 line('creek','creek','#98cbed',zoom(11,.5,16,2.5),11);
 line('river','river','#88c2e8',zoom(9,1,12,2,16,9));
 line('path','path','#c3bcac',zoom(13,.65,16,1.5,19,4),13.1,{'line-dasharray':[2,2]});
 line('alley','alley','#fefdfb',zoom(13,1,16,4,19,15),13.1);
 const paintRoads=[
   ['street','#dcded6','#ffffff',[10,.6,11,1,12,1.55,14,3.6,16,9,19,40]],
   ['road','#d5d8ce','#fffefb',[10,.9,11,1.7,12,2.4,14,5.5,16,12,19,47]],
   ['main','#e8bc7d','#ffdf9c',[10,1.5,11,2.5,12,3.3,14,7,16,16,19,65]]
 ];
 for(const [k,c,fill,stops] of paintRoads){
    const casing=stops.map((n,i)=>i%2?n+(k==='street'?.45:1.2):n);
    line(k+'-edge',k,c,zoom(...casing),k==='street'?11:0);
    line(k,k,fill,zoom(...stops),k==='street'?10.25:0);
 }
 line('rail','rail','#9b9fa4',zoom(10,1.4,12,2,16,3.8,19,11));
 line('sleepers','rail','#fbf9f6',zoom(10,.55,12,1,16,2.1,19,6),0,{'line-dasharray':[3.3,4]});
 layers.push({id:'buildings',source:'houses','source-layer':'buildings',type:'fill',minzoom:14,paint:{'fill-opacity':zoom(14,.56,15,.97),'fill-color':'#d6d4cc','fill-outline-color':'#bfbdb6'}});
 layers.push({id:'photo',source:'view',type:'raster',layout:{visibility:'none'},paint:{'raster-fade-duration':180}});
 layers.push({id:'solid',source:'houses','source-layer':'buildings',type:'fill-extrusion',minzoom:14,layout:{visibility:'none'},paint:{'fill-extrusion-height':['get','h'],'fill-extrusion-base':0,'fill-extrusion-vertical-gradient':true,'fill-extrusion-color':zoom(14,'#e4dfd0',17,'#f9f2e2'),'fill-extrusion-opacity':.97}});
 layers.push({id:'outside',type:'fill',source:'mask',paint:{'fill-color':'#fcffff','fill-opacity':zoom(10,.43,12,.32,14,.16,16,.04)}});
 layers.push({id:'boundary-halo',type:'line',source:'ring',paint:{'line-color':'white','line-opacity':.8,'line-width':4}});
 layers.push({id:'boundary',type:'line',source:'ring',paint:{'line-color':'#138261','line-width':2.4,'line-dasharray':[4,2]}});
 const textBase={'text-font':[label,'Arial'],'text-field':['get','n'],'text-max-width':11};
 const styleText=(color,halo=1.6)=>({'text-color':color,'text-halo-color':'#ffffff','text-halo-width':halo});
 for(const [kind,min,size] of [['main',11.2,12],['road',12.7,12],['street',13.65,12]]){
   const l=localLayer(kind+'-name','symbol',kind,styleText('#605f58'),{...textBase,'symbol-placement':'line','symbol-spacing':340,'text-size':zoom(11,size,15,13,18,17),'text-pitch-alignment':'viewport','text-max-angle':28},min);
   l.filter=['all',eq('k',kind),['!=',['get','n'],'']];layers.push(l);
 }
 for(const [kind,min,max,size,color] of [['park',12,19,13,'#467858'],['water',12,20,13,'#316d89'],['neighbourhood',11.1,15,13,'#51665d'],['suburb',10,15,14,'#3c5e53'],['station',12.8,19,13,'#616986'],['hamlet',10.8,16,13,'#496258'],['village',10,17,15,'#334c43'],['town',9,15,17,'#2a493e']]){
   const l=localLayer('place-'+kind,'symbol','place',styleText(color,1.9),{...textBase,'text-size':size,'text-padding':9,'text-font':['Inter Medium','Inter','Arial'],'text-field':kind==='station'?['concat','ст. ',['get','n']]:['get','n']},min);
   l.filter=['all',eq('k','place'),eq('t',kind)];l.maxzoom=max;layers.push(l);
 }
 layers.push({id:'lineLabels',source:'contours',type:'symbol',minzoom:12.15,layout:{visibility:'none',...textBase,'symbol-placement':'line','symbol-spacing':285,'text-size':12,'text-padding':8},paint:styleText('#66482b',1.6)});
 layers.push({id:'core',source:'origin',type:'circle',paint:{'circle-radius':6,'circle-color':'#0d5946','circle-stroke-width':2.5,'circle-stroke-color':'#fff'}});
 layers.push({id:'city',source:'origin',type:'symbol',maxzoom:14.3,layout:{'text-field':placeName,'text-font':['Inter Bold','Inter','Arial'],'text-size':zoom(9,15,12,20,14,23),'text-offset':[0,1.1],'text-allow-overlap':true},paint:styleText('#1a4e40',2.8)});
 const dem={type:'raster-dem',tiles:[local('dem')+'png'],tileSize:256,encoding:'mapbox',minzoom:9,maxzoom:13,bounds:grid.bounds};
 let map,ready=false,mode=street,items=[],selected,hot,mine,flat=false,initial=true,whenReady,frame=0;
 let lastMode='street',fitShown=true, statusTimer, photoError=false;
 let flatZoom=1,flatPan=[0,0],flatScale=1;
 let elevationData, sample=null, hidePins=false, parcelMap;
 function mountParcels(){
    parcelMap=window.parcelMap({map,flat:flat?el('flat'):null,project,bounds:photoBounds});
    client.outlines.bind(parcelMap.draw,fitParcels);
 }
 function fitParcels([w,s,e,n]){
    if(!ready){whenReady=()=>fitParcels([w,s,e,n]);return}
    const c=[Math.max(west,Math.min(east,(w+e)/2)),Math.max(south,Math.min(north,(s+n)/2))];
    const dx=Math.max(12,(e-w)*lonScale),dy=Math.max(12,(n-s)*111413);
    const width=wrap.clientWidth,height=wrap.clientHeight;
    const short=height<440,top=el('cadPanel').offsetHeight?el('cadPanel').offsetTop+el('cadPanel').offsetHeight:65;
    const pad=short?60:Math.min(top+12,height*.39);
    const bottom=short?75:levels()?133:mode===satellite?125:94;
    const offset=[short&&width>475?50:-10,Math.round((pad-bottom)/2)];
    const scale=Math.min(Math.max(90,width-(short?235:94))/dx,Math.max(88,height-pad-bottom-18)/dy);
    fitShown=false;
    if(flat){
       flatZoom=Math.max(.7,Math.min(180,scale/rootScale()));flatPan=[0,0];drawFlat();
       const q=flatPoint(c);flatPan=[width/2-q.x+offset[0],height/2-q.y+offset[1]];drawFlat();return;
    }
    const zoom=Math.min(19.25,Math.max(9,Math.log2(scale*40075016.7*Math.cos(c[1]*Math.PI/180)/512)));
    map.stop().easeTo({center:c,zoom:mode===model?zoom-.2:zoom,offset,duration:motion(490)});
 }
 let heat3d=true, opacity=.84;
 function levels(){return mode==='height'||(mode===model&&heat3d)}
 function syncLayerButtons(){
    wrap.dataset.mode=mode;
    wrap.dataset.levels=String(levels());
    document.querySelectorAll('button[data-mode]').forEach(b=>{
       const isHeight=b.dataset.mode==='height';
       b.setAttribute('aria-pressed',String(isHeight?levels():b.dataset.mode===mode));
       if(isHeight)b.title=mode===model?(heat3d?'Скрыть цвет и горизонтали':'Наложить карту высот на 3D'):'Карта высот и горизонтали';
    });
 }
 syncLayerButtons();
 const slider=el('heatOpacity');
 slider.oninput=()=>{
    opacity=Number(slider.value)/100;
    el('heatPct').textContent=slider.value+'%';
    if(flat||!ready)return;
    map.setPaintProperty('heights','raster-opacity',opacity);
    map.setPaintProperty('isolines','line-opacity',['interpolate',['linear'],['zoom'],10,.16*opacity,13,.39*opacity,16,.58*opacity]);
    map.setPaintProperty('lineLabels','text-opacity',Math.min(1,opacity*3));
 };
 function loadGrid(){
    if(!elevationData)elevationData=fetch('dem/heights.bin').then(r=>{if(!r.ok)throw Error();return r.arrayBuffer()}).then(data=>{if(data.byteLength!==2*grid.width*grid.height)throw Error();return new Int16Array(data)}).catch(e=>{elevationData=null;throw e});
    return elevationData;
 }
 function gridIndex(lng,lat){
    const col=Math.floor(((lng+180)/360*8192-grid.x0)*256/grid.step);
    const row=Math.floor(((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*4096-grid.y0)*256/grid.step);
    if(col<0||col>=grid.width||row<0||row>=grid.height)return -1;
    return row*grid.width+col;
 }
 async function profileAt(point,axis){
    const [lat,lon]=point, angle=lat*Math.PI/180, e2=.00669437999014;
    const k=1-e2*Math.sin(angle)**2, n=6378137/Math.sqrt(k), m=n*(1-e2)/k;
    const EW=n*Math.cos(angle)*Math.PI/180, NS=m*Math.PI/180;
    const data=await loadGrid(), values=[];
    for(let position=-500;position<=500;position+=25){
       const i=gridIndex(lon+(axis==='ew'?position/EW:0),lat+(axis==='ns'?-position/NS:0));
       if(i<0)throw new Error('За пределами модели');
       values.push(data[i]);
    }
    return values;
 }
 function shiftDot(){
    const dot=el('levelDot');
    dot.hidden=!levels()||!sample;
    if(dot.hidden)return;
    const q=project(sample);
    dot.style.left=q.x+'px';dot.style.top=q.y+'px';
 }
 function defaultHeight(){
    el('heightRead').textContent=selected?.alt!=null?'У метки ≈ '+selected.alt+' м':'Высота над уровнем моря';
    el('hintRead').textContent='Нажмите на карту · шаг модели около 30 м';
 }
 async function inspectElevation(lng,lat){
    const index=gridIndex(lng,lat);
    const point=[lng,lat];
    sample=point;shiftDot();
    if(index<0){el('heightRead').textContent='За пределами модели';return}
    try{
      const data=await loadGrid();
      if(sample!==point)return;
      el('heightRead').textContent='Высота поверхности ≈ '+data[index]+' м';
      el('hintRead').textContent=lat.toFixed(5)+', '+lng.toFixed(5)+' · шаг ≈ 30 м';
    } catch{status('Нет данных в этой точке')}
 }
 function renderPins(){
    const hidden=levels()&&hidePins;
    pins.hidden=hidden;if(hidden)el('altMark').hidden=true;queue();el('pinSwitch').setAttribute('aria-pressed',String(hidden));
    el('pinSwitch').title=hidden?'Показать метки':'Скрыть метки';el('pinSwitch').setAttribute('aria-label',el('pinSwitch').title);
 }
 el('pinSwitch').onclick=()=>{hidePins=!hidePins;renderPins()};
 const rootScale=()=>Math.max(.01,Math.min((wrap.clientWidth-92)/(2*land.radiusM),(wrap.clientHeight-162)/(2*land.radiusM)));
 function status(msg,ms=4000){
   const s=el('mapStatus'); clearTimeout(statusTimer);s.textContent=msg;s.hidden=!msg;
   if(ms)statusTimer=setTimeout(()=>s.hidden=true,ms);
 }
 function flatPoint(p){return {x:wrap.clientWidth/2+flatPan[0]+(p[0]-center[0])*lonScale*flatScale,y:wrap.clientHeight/2+flatPan[1]-(p[1]-center[1])*111413*flatScale}}
 function drawFlat(){
    flatScale=rootScale()*flatZoom;
    const w=15800*flatScale,h=11400*flatScale;
    Object.assign(el('sheet').style,{backgroundImage:'url(fallback.svg)',width:w+'px',height:h+'px',left:((wrap.clientWidth-w)/2+flatPan[0])+'px',top:((wrap.clientHeight-h)/2+flatPan[1])+'px'});
    if(mode===satellite){
       const tl=flatPoint([photoBounds[0],photoBounds[3]]),br=flatPoint([photoBounds[2],photoBounds[1]]);
       Object.assign(el('sheet').style,{backgroundImage:'url(sentinel-2025.jpg)',width:(br.x-tl.x)+'px',height:(br.y-tl.y)+'px',left:tl.x+'px',top:tl.y+'px'});
    }
    const hmap=mode==='height';
    const [west,south,east,north]=grid.extent;
    const nw=flatPoint([west,north]),se=flatPoint([east,south]);
    if(hmap)Object.assign(el('sheet').style,{backgroundImage:'url(dem/elevation.png)',width:(se.x-nw.x)+'px',height:(se.y-nw.y)+'px',left:nw.x+'px',top:nw.y+'px'});
    parcelMap?.position();queue();
 }
 function fallback(){
    if(flat)return;flat=true;ready=true;mapEl.hidden=true;el('flat').hidden=false;drawFlat();
    status('Доступна облегчённая карта. Для 3D нужен браузер с WebGL 2.',6000);
    let start=null,press=null;
    el('flat').onpointerdown=e=>{el('flat').setPointerCapture(e.pointerId);press=[e.clientX,e.clientY];start=[e.clientX-flatPan[0],e.clientY-flatPan[1]]};
    el('flat').onpointermove=e=>{if(start){fitShown=false;flatPan=[e.clientX-start[0],e.clientY-start[1]];drawFlat()}};
    el('flat').onpointerup=el('flat').onpointercancel=()=>{start=null};
    el('flat').onclick=e=>{
      if(press&&Math.hypot(e.clientX-press[0],e.clientY-press[1])>6)return;
      const rect=el('flat').getBoundingClientRect(),c=flatPoint(center);
      const lng=center[0]+(e.clientX-rect.left-c.x)/lonScale/flatScale,lat=center[1]-(e.clientY-rect.top-c.y)/111413/flatScale;
      if(client.places.pick(lng,lat))return;
      if(mode==='height')inspectElevation(lng,lat);
      client.outlines.pick([lng,lat]);
    };
    whenReady?.();whenReady=null;mountParcels();
 }
 // Keep the fitted circle below the parcel toolbar on compact maps.
 function parcelOffset(){
    const panel=el('cadPanel'),w=wrap.clientWidth,h=wrap.clientHeight;
    if(!panel.offsetHeight||!w||!h||mode===model)return [0,0];
    if(h<455)return [0,5];
    const radius=Math.min(w-(w<590?86:124),h-(h<580?138:185))/2;
    const gap=panel.offsetTop+panel.offsetHeight-h/2+radius;
    return [w<540?-24:0,Math.min(Math.max(0,gap*.55),w<540?35:18)];
 }
 function extent(){
    const w=wrap.clientWidth,h=wrap.clientHeight;
    if(el('cadPanel').offsetHeight&&mode!==model){
       const diameter=Math.min(w-(w<560?102:120),h-(h<455?165:234));
       return Math.max(9.2,Math.min(12.7,Math.log2(Math.max(130,diameter)*40075016.7*Math.cos(center[1]*Math.PI/180)/512/(2*land.radiusM+30))));
    }
    return Math.max(9.2,Math.min(12.7,Math.log2(Math.max(120,Math.min(w-(w<590?86:124),h-(h<580?138:185)))*40075016.7*Math.cos(center[1]*Math.PI/180)/512/(2*land.radiusM+30))));
 }
 function display(){
    if(flat||!ready)return;
    const sat=mode===satellite, three=mode===model;
    const show=(id,flag)=>map.setLayoutProperty(id,'visibility',flag?'visible':'none');
    const height=levels();
    show('photo',sat);show('buildings',!sat&&!three&&!height);show('solid',three);
    show('heights',height);show('isolines',height);show('lineLabels',height);
    el('heightKey').hidden=!height;el('buildNote').hidden=!three;
    sample=null;shiftDot();renderPins();defaultHeight();
    if(height)loadGrid().catch(()=>status('Не удалось загрузить сетку высот'));
    if(three && !map.getTerrain()){
       if(!map.getSource('relief'))map.addSource('relief',dem);
       map.setTerrain({source:'relief',exaggeration:1});
       // At parcel scale the initial tilt may finish before the first DEM tile.
       // Re-anchor the camera once the surface under the centre has loaded.
       map.once('idle',()=>{
          if(flat||mode!==model||!map.getTerrain())return;
          const elevation=map.queryTerrainElevation(map.getCenter());
          if(Number.isFinite(elevation)&&Math.abs(elevation-map.getCenterElevation())>.1)map.setCenterElevation(elevation);
       });
    } else if(!three&&map.getTerrain())map.setTerrain(null);
    map.setPaintProperty('boundary','line-color',sat?'#c5f6ac':'#138261');
    map.setPaintProperty('boundary-halo','line-color',sat?'#1a423c':'white');
    for(const l of layers.filter(l=>l.type==='symbol')){
       const c=l.paint['text-color'];map.setPaintProperty(l.id,'text-color',sat?'#fff':c);
       map.setPaintProperty(l.id,'text-halo-color',sat?'#243e32':'#fff');
    }
    el('credSat').hidden=!sat;el('cred3d').hidden=!three&&!height;
    el('orbit').hidden=!three;el('fineSat').hidden=!sat;
    el('legendText').textContent=sat?'Sentinel-2 · 10 м/пикс.':three?'Рельеф · 3D':'Радиус '+(land.radiusM/1000).toLocaleString('ru-RU')+' км';
    el('legend').classList.toggle('lift',sat||three);
    syncLayerButtons();
 }
 function setMode(v){
    if(flat){
      if(v===model)client.external3D();
      else {
        mode=v;el('credSat').hidden=mode!==satellite;el('fineSat').hidden=mode!==satellite;el('heightKey').hidden=mode!=='height';el('cred3d').hidden=mode!=='height';el('buildNote').hidden=true;
        sample=null;shiftDot();renderPins();defaultHeight();drawFlat();syncLayerButtons();el('heatControls').hidden=true;
      }
      return
    }
    if(!ready){whenReady=()=>setMode(v);return}
    if(v===mode){if(selected)focus(selected);return}
    if(v===model)heat3d=true;
    if(v===satellite&&photoError){client.zoomPhoto();return}
    lastMode=mode;mode=v;display();status('');
    if(client.outlines.visible()){
       fitShown=false;
       map.easeTo({pitch:v===model?54:0,bearing:v===model?-22:0,duration:motion(530)});return;
    }
    if(selected){focus(selected);return}
    if(v===model){
       fitShown=false;
       map.easeTo({center:map.getCenter(),zoom:Math.max(map.getZoom(),14.6),bearing:-24,pitch:56,duration:motion(780)});
    }else if(lastMode===model){
       fit();
    }else{map.easeTo({pitch:0,bearing:0,zoom:Math.min(map.getZoom(),13.65),duration:motion(420)})}
 }
 function fit(animate=true){
    fitShown=true;
    if(flat){flatPan=parcelOffset();flatZoom=1;drawFlat();return}
    if(!ready){whenReady=()=>fit(false);return}
    if(mode===model){mode='street';display()}
    map.stop().easeTo({center,offset:parcelOffset(),zoom:extent(),pitch:0,bearing:0,duration:animate?motion(540):0});
    queue();
 }
 function focus(r,animate=true){
    if(!r)return;fitShown=false;
    if(!ready){whenReady=()=>focus(r,false);return}
    const p=xy(r);
    if(flat){flatPan=[0,0];flatZoom=4;drawFlat();const u=flatPoint(p);flatPan=[wrap.clientWidth/2-u.x,wrap.clientHeight/2-u.y];drawFlat();return}
    const three=mode===model;
    const z=r.accuracy==='city'?12.95:r.accuracy==='mismatch'?14:r.accuracy==='area'?15.15:16.35;
    const mid=r.places&&mode===street?r.places[0].point.map((c,i)=>(c+r.places[1].point[i])/2).reverse():p;
    map.stop().easeTo({center:mid,zoom:three?15.35:mode===satellite?13.65:mode==='height'?14.05:r.places?(wrap.clientWidth<480||wrap.clientHeight<490?14.05:14.95):z,bearing:three?(map.getPitch()>15?map.getBearing():-23):0,pitch:three?56:0,duration:animate?motion(660):0});
    queue();
 }
 function zoomStep(dir){
    fitShown=false;
    if(flat){const prev=flatZoom;flatZoom=Math.max(.7,Math.min(client.outlines.visible()?180:20,flatZoom*(dir>0?1.5:2/3)));flatPan=flatPan.map(x=>x*flatZoom/prev);drawFlat();return}
    if(!ready)return;
    if(dir>0&&mode===satellite&&!client.outlines.visible()&&map.getZoom()>=13.6){client.zoomPhoto();return}
    map.zoomTo(map.getZoom()+dir,{duration:motion(290)});
 }
 function project(p){return flat?flatPoint(p):map.project(p)}
 function queue(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw()})}
 // Mixed number badges are wider than ordinary clusters. Merge intersecting
 // labels at their weighted centroid, never by shifting a single listing.
 function packParcels(groups){
    function width(g){
       const known=g.r.filter(client.hasNumber).length;
       const span=n=>n?22+String(n).length*10+(g.n===1?0:11):0;
       return span(known)+span(g.n-known)+10;
    }
    const widths=groups.map(width);
    for(let i=0;i<groups.length;i++){
       const a=groups[i];if(a.solo)continue;
       for(let j=i+1;j<groups.length;j++){
          const b=groups[j];
          if(b.solo||Math.abs(a.y-b.y)>42||Math.abs(a.x-b.x)>(widths[i]+widths[j])/2)continue;
          a.x+=(b.x-a.x)*b.n/(a.n+b.n);a.y+=(b.y-a.y)*b.n/(a.n+b.n);
          a.n+=b.n;a.r.push(...b.r);
          groups.splice(j,1);widths.splice(j,1);widths[i]=width(a);
          // Moving the centre may have introduced a new intersection.
          i=-1;break;
       }
    }
 }
 const cache=new Map();
 function draw(){
    if(!ready||!wrap.clientWidth)return;
    const w=wrap.clientWidth,h=wrap.clientHeight;let bins=[],used=new Set();
    const group=(r,pos,solo=false)=>({r:[r],pin:pos,x:pos.x,y:pos.y,n:1,solo});
    const parcelMode=client.cadActive();
    const compact=w<530, zoom=flat?Math.log2(flatZoom)+11:map.getZoom();
    const cand=items.map(r=>({r,pos:project(xy(r))})).filter(p=>p.pos.x>-80&&p.pos.y>-40&&p.pos.x<w+80&&p.pos.y<h+70&&Number.isFinite(p.pos.y));
    const chosen=cand.find(c=>c.r.id===selected?.id);
    if(chosen)bins.push(group(chosen.r,chosen.pos,true));
    for(const {r,pos} of cand){
      if(r.id===selected?.id)continue;
      if(chosen&&Math.abs(pos.x-chosen.pos.x)<85&&Math.abs(pos.y-chosen.pos.y)<53)continue;
      let hit=bins.find(g=>!g.solo&&Math.abs(g.x-pos.x)<(parcelMode?44:compact?76:88)&&Math.abs(g.y-pos.y)<(parcelMode?40:compact?47:46));
      if(hit){
         hit.r.push(r);hit.n++;
         hit.x+=(pos.x-hit.x)/hit.n;hit.y+=(pos.y-hit.y)/hit.n;
      }else bins.push(group(r,pos));
    }
    if(parcelMode)packParcels(bins);
    shiftDot();
    const altMark=el('altMark');
    altMark.hidden=!selected?.places||pins.hidden;
    if(!altMark.hidden){
      const idx=1-selected.placeChoice,other=selected.places[idx],pos=project(xy(other));
      altMark.hidden=pos.x<25||pos.x>w-25||pos.y<48||pos.y>h-30;
      altMark.style.left=pos.x+'px';altMark.style.top=pos.y+'px';
      altMark.textContent=idx===0?'ЦИАН':selected.planBased?'Схема':'Описание';
      altMark.title='Переключить место';
      altMark.onclick=()=>document.querySelector('#details [data-place="'+idx+'"]')?.click();
    }
    const cx=project(center);
    for(const g of bins){
      const rs=g.r,many=rs.length>1,r=rs[0];
      const parcel=parcelMode?client.parcel(rs,g.solo):null;
      const key=rs.map(x=>x.id).join('-')+(g.solo?'s':'')+(parcel?'c':'');
      used.add(key);
      let slot=cache.get(key);
      if(!slot){
         const box=document.createElement('div'),btn=document.createElement('button');
         box.className='pinGroup';btn.type='button';box.append(btn);pins.append(box);
         const title=many?rs.length+' карточек поблизости':client.title(r)+' · '+client.money(r.price)+' · '+client.area(r.area);
         btn.setAttribute('aria-label',title);btn.title=title;
         btn.onclick=e=>{
            e.stopPropagation();
            if(!many)client.open(r);
            else {
              const same=rs.every(a=>a.point.join()===r.point.join());
              if(parcel||same||flat||map.getZoom()>16.5)client.group(rs);
              else {
                 const bounds=rs.reduce((bb,a)=>bb.extend(xy(a)),new maplibregl.LngLatBounds());
                 fitShown=false;map.fitBounds(bounds,{duration:motion(600),padding:Math.min(115,w*.22,h*.23),maxZoom:mode===satellite?14.3:17.4});
                 if(mode===satellite && zoom>=14)client.group(rs);
              }
            }
         };
         btn.onmouseenter=()=>client.highlight(rs.map(x=>x.id));btn.onmouseleave=()=>client.highlight([]);
         slot={box,btn,title};cache.set(key,slot);
      }
      const {box,btn}=slot;
      const lit=rs.some(x=>x.id===hot),liked=rs.some(x=>client.favorite(x.id));
      const cls='pin'+(parcel?.style||'')+(many?' bubble':'')+(g.solo?' active':'')+(liked?' favorite':'')+(rs.some(r=>r.found)?' isNew':'');
      if(btn.className!==cls||slot.parcel!==parcel?.label){
         btn.className=cls;
         btn.innerHTML=parcel?parcel.html:many?String(rs.length):(liked?client.icon('heart'):'')+client.pricePin(r.price);
         if(parcel){
            slot.parcel=parcel.label;
            btn.title=slot.title+' · '+parcel.label;
            btn.setAttribute('aria-label',btn.title);
         }
      }
      box.classList.toggle('over',lit);box.classList.toggle('chosen',g.solo);
      const useDot=!parcel&&zoom<13.4&&!many&&!g.solo&&Math.abs(g.x-cx.x)<85&&g.y>cx.y-12&&g.y<cx.y+65;
      box.classList.toggle('tiny',useDot&&!lit);
      box.style.transform='translate3d('+g.x.toFixed(2)+'px,'+g.y.toFixed(2)+'px,0)';
    }
    for(const [k,o] of cache)if(!used.has(k)){o.box.remove();cache.delete(k)}
    client.places.draw(project);
    if(mine){
       const p=project(mine);let mark=el('myDot');
       if(!mark){mark=document.createElement('div');mark.className='userPosition pinGroup';mark.id='myDot';pins.append(mark)}
       mark.style.transform='translate('+p.x+'px,'+p.y+'px)';
    }
    if(!flat){
       el('north').hidden=mode!==model&&Math.abs(map.getBearing())<.2;
       el('north').firstElementChild.style.transform='rotate('+(-map.getBearing())+'deg)';
       if(mode===model){
          const angle=Math.round(map.getPitch())+'°', label=el('tilt');
          if(label.textContent!==angle)label.innerHTML=client.icon('mountain')+angle;
       }
    }
 }
 let wasParcel=false;
 function choose(rows,r,go=false){
    if(selected!==r||go){sample=null;hidePins=false}
    items=rows;selected=r;hot=null;renderPins();if(!sample)defaultHeight();queue();
    const parcel=client.cadActive();
    if(go&&r)focus(r);
    else if(parcel!==wasParcel&&fitShown&&!r&&mode!==model)fit(false);
    wasParcel=parcel;
 }
 function resize(){
    if(!wrap.clientWidth)return;
    if(flat){if(fitShown&&!selected)flatPan=parcelOffset();drawFlat()}
    else if(map){map.resize();if(ready&&fitShown&&!selected)fit(false);else queue()}
 }
 function locate(){
    if(window.isSecureContext===false){client.toast('В режиме Wi-Fi браузер может ограничивать геопозицию. Остальные слои карты доступны.',4700);return}
    if(!navigator.geolocation){client.toast('Браузер не поддерживает геолокацию');return}
    if(mine){mine=null;el('myDot')?.remove();el('locate').removeAttribute('aria-pressed');return}
    navigator.geolocation.getCurrentPosition(p=>{
       const {latitude:y,longitude:x}=p.coords;
       if(Math.abs(x-center[0])>.135||Math.abs(y-center[1])>.07){client.toast('Вы за пределами загруженной карты');return}
       mine=[x,y];queue();fitShown=false;el('locate').setAttribute('aria-pressed','true');
       if(flat)fit();else map.easeTo({center:mine,zoom:14,duration:motion(400)});
    },()=>client.toast('Нет доступа к геопозиции. Карта остаётся на месте.'),{timeout:10000,maximumAge:120000});
 }
 el('locate').onclick=locate;
 el('plus').onclick=()=>zoomStep(1);el('minus').onclick=()=>zoomStep(-1);
 el('fit').onclick=()=>client.back();
 el('north').onclick=()=>map.easeTo({bearing:0,duration:motion(280)});
 el('tilt').onclick=()=>map.easeTo({pitch:map.getPitch()>60?35:map.getPitch()<45?55:68,duration:motion(420)});
 for(const sign of [-1,1])el(sign>0?'cw':'ccw').onclick=()=>map.easeTo({bearing:map.getBearing()+sign*40,duration:motion(380)});
 document.querySelectorAll('button[data-mode]').forEach(b=>b.onclick=()=>{
    client.places.cancel();
    const v=b.dataset.mode;
    if(mode===model&&v==='height'){
       heat3d=!heat3d;
       display();
    }else if(mode===model&&v===model){
       const next=heat3d?'height':street;
       mode=next;display();
       map.easeTo({pitch:0,bearing:0,duration:motion(460)});
    }else setMode(v);
 });
 try{
   maplibregl.setWorkerUrl(new URL('vendor/maplibre-gl-csp-worker.js',document.baseURI).href);
   map=new maplibregl.Map({container:mapEl,style:{version:8,sources,layers,light:{anchor:'viewport',position:[1.5,212,38],intensity:.44}},center,zoom:extent(),minZoom:9,maxZoom:20,maxPitch:70,pitchWithRotate:true,dragRotate:true,attributionControl:false,maxBounds:[[west,south],[east,north]],renderWorldCopies:false,fadeDuration:160,locale:{'Map.Title':'Карта участков','ScaleControl.Meters':'м','ScaleControl.Kilometers':'км'}});
   map.addControl(new maplibregl.ScaleControl({unit:'metric',maxWidth:88}),'bottom-left');
   map.on('load',()=>{if(flat)return;ready=true;initial=false;queue();whenReady?.();whenReady=null;mountParcels()});
   map.on('move',queue);map.on('terrain',queue);map.on('idle',queue);map.on('sourcedata',queue);
   for(const ev of ['dragstart','zoomstart','pitchstart','rotatestart'])map.on(ev,e=>{if(e.originalEvent)fitShown=false});
   map.on('click',ev=>{if(client.places.pick(ev.lngLat.lng,ev.lngLat.lat))return;if(levels())inspectElevation(ev.lngLat.lng,ev.lngLat.lat);
      if(!client.outlines.pick(ev.lngLat.toArray())&&!levels()&&selected)client.back(false)});
   map.on('error',e=>{
     if(e.sourceId==='view'&&mode===satellite&&!photoError){
       photoError=true;setMode(street);client.toast('Обзорный снимок недоступен. Открываю детальный вид.');client.zoomPhoto();
     }else if(e.sourceId==='relief'&&mode===model){status('Модель высот недоступна. Показаны здания.',5000)}
     else if(e.sourceId==='terrainColor'||e.sourceId==='contours')status('Проверьте файлы местной карты высот.',4500);
     else if(e.sourceId==='base'&&!flat)fallback();
   });
   setTimeout(()=>{if(initial&&!ready)fallback()},13000);
 }catch(err){fallback()}
 new ResizeObserver(resize).observe(wrap);
 return {choose,fit,focus,setMode,profileAt,resize,hover:id=>{hot=id;queue()},mode:()=>mode,position:()=>flat?[center[0]-flatPan[0]/lonScale/flatScale,center[1]+flatPan[1]/111413/flatScale]:!map?center:map.getCenter().toArray()};
};
