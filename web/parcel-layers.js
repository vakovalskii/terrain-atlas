'use strict';
window.parcelLayers=function({db,checks,dialog,esc,link,toast,enable,position}){
 const el=id=>document.getElementById(id),logic=window.landCheck,geo=window.parcelGeometry;
 const modal=el('modal');
 const keys=['parcels','zones'],titles={parcels:'Участки',zones:'ЗОУИТ'};
 const data={parcels:[],zones:[]},shown={parcels:true,zones:true};
 const seller='Участок попадает в охранные зоны ЛЭП или газопровода? Пришлите, пожалуйста, актуальную выписку ЕГРН и ГПЗУ без личных данных. Где с учётом ограничений и отступов можно поставить дом?';
 let enabled=false,example=false,selection=null,draw,fit,pending;
 const loaded=()=>keys.some(k=>data[k].length);
 const visible=()=>enabled&&keys.some(k=>shown[k]&&data[k].length);
 const showNumber=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:1});
 const square=n=>n<.1?'менее 0,1 м²':showNumber(n)+' м²';
 function bind(render,focus){
    draw=render;fit=focus;refresh();
    if(pending){focus(pending);pending=null}
 }
 function zoom(rows){
    if(!rows.length)return;
    const b=geo.extent(rows);
    if(fit)fit(b);else pending=b;
 }
 function refresh(){
    const rows=[];
    const add=(geometry,kind)=>rows.push({type:'Feature',geometry,properties:{kind}});
    if(visible()){
       if(shown.parcels)for(const lot of data.parcels)add(lot.geometry,'lot');
       if(shown.zones)for(const zone of data.zones)add(zone.geometry,'zone');
       if(selection&&shown.parcels){
          add(selection.lot.geometry,'selected');
          if(shown.zones&&selection.cut?.intersection.length)add({type:'MultiPolygon',coordinates:selection.cut.intersection},'overlap');
       }
    }
    draw?.(rows);
    const button=el('openParcelLayers');
    if(button){
       button.setAttribute('aria-label','Границы и ЗОУИТ. Участки · '+data.parcels.length+'. Зоны · '+data.zones.length);
       button.innerHTML=`<span class="layerMark" aria-hidden="true"></span>${example?'Учебные контуры':'Границы и ЗОУИТ'}<strong>${loaded()?keys.map(k=>`<span class="dot-${k}${shown[k]?'':' isOff'}" title="${titles[k]}">${data[k].length}</span>`).join(''):'Загрузить'} ›</strong>`;
    }
    el('mapArea').classList.toggle('hasContours',visible());
    el('mapArea').classList.toggle('sampleContours',enabled&&example);
 }
 function toggle(on){
    if(!on)pending=null;
    if(on===enabled)return;
    enabled=on;refresh();
 }
 function nspd(p){
    const [x,y]=p,rad=Math.PI/180;
    const url=new URL('https://nspd.gov.ru/map');
    url.search=new URLSearchParams({zoom:'18',coordinate_x:(x*rad*6378137).toFixed(2),
       coordinate_y:(Math.asinh(Math.tan(y*rad))*6378137).toFixed(2),theme_id:'1',is_copy_url:'true',baseLayerId:'235',active_layers:'36048,37578,37579,37581'});
    return link(url.href,'Открыть это место в НСПД ↗','portalPoint');
 }
 function pointLink(p){
    return `<div class="portalRow">${nspd(p)}<small>При переходе НСПД получит координаты точки. Проверьте слои «Земельные участки» и «Зоны с особыми условиями» на портале.</small></div>`;
 }
 function showMap(rows){
    modal.close();enable();refresh();zoom(rows);
 }
 function demo(){
    if(!db.demo)return;
    if(loaded()&&!example){manage();return}
    // Fixed, fictional teaching site in the public demo. Never generate polygons from a listing.
    const xy=([x,y])=>[37.4812+(x+.19*y)/63265,55.43846+(y-.19*x)/111330];
    const shape=(props,points)=>({type:'Feature',properties:props,geometry:{type:'Polygon',coordinates:[[...points,points[0]].map(xy)]}});
    const lots=[];
    for(let i=0;i<8;i++){
       const x=(i%4-2)*32,y=i<4?-42:4;
       lots.push(shape({cad:'00:00:0000000:'+(i+1),category:i===1?'Земли сельскохозяйственного назначения':'Земли населённых пунктов',vri:['2.1','1.16','2.1','13.2','2.2','2.1','2.1','13.2'][i]},
          [[x,y],[x+32,y],[x+32,y+38],[x,y+38]]));
    }
    const zones=[
       shape({name:'Охранная зона ЛЭП'},[[-79,-42],[79,14],[79,28],[-79,-28]]),
       shape({name:'Охранная зона газопровода'},[[-18,-55],[-8,-55],[13,55],[3,55]])
    ];
    for(const [k,features] of [['parcels',lots],['zones',zones]]){
       data[k]=geo.parse(JSON.stringify({type:'FeatureCollection',features}),k,db.geo.bounds).features;
       shown[k]=true;
    }
    selection=null;example=true;
    showMap(data.parcels);
    toast('Учебный пример. Нажмите на синий контур, чтобы увидеть пересечения.',4100);
 }
 function manage(r){
    const point=r?[r.point[1],r.point[0]]:position();
    const cad=r&&checks.state(r).cad;
    const matched=cad?data.parcels.filter(p=>p.properties.cad===cad):[];
    const rows=keys.map(key=>{
       const size=data[key].length;
       return `<section class="fileLayer">
        <div><span class="layerMark ${key}"></span><b>${titles[key]}</b>
         <small>${size?'Объектов · '+size:key==='zones'?'Охранные и другие зоны':'Границы, номер и ВРИ'}</small></div>
        ${size?`<button data-eye="${key}" aria-label="${titles[key]} на карте" aria-pressed="${shown[key]}">${shown[key]?'Видно':'Скрыто'}</button>
         ${!example?`<button data-remove="${key}" aria-label="Убрать слой ${titles[key]}">Убрать</button>`:''}`:''}
        ${!example?`<button data-load="${key}">${size?'Заменить':'Выбрать файл'}</button>
         <input type="file" hidden data-layer="${key}" accept=".geojson,.json,.kml">`:''}
       </section>`;
    }).join('');
    dialog('Границы и ЗОУИТ',`<div class="layerBody">
      ${example?'<p class="exampleWarning">Учебные границы и зоны вымышлены. Уберите пример, чтобы загрузить свои файлы.</p>':
       '<p>Выберите отдельный файл для каждого слоя. Подойдут полигоны GeoJSON или KML в WGS 84. Для GeoJSON также поддерживается явный EPSG:3857.</p>'}
      ${rows}<p id="layerError" role="alert"></p>
      ${r&&cad&&data.parcels.length?`<div class="lotMatch">${matched.length===1?'Совпал номер '+esc(cad)+'. <button id="inspectNumber">Проверить пересечения →</button>':matched.length?'Номер встречается несколько раз. Выберите контур на карте.':'Точного совпадения номера в слое нет.'}</div>`:''}
      ${loaded()?'<button class="primary" id="frameLayers">Показать на карте</button>':''}
      ${example?'<button class="secondary" id="clearExample">Убрать пример</button>':db.demo&&!loaded()?'<button class="secondary" id="tryExample">Посмотреть учебный пример →</button>':''}
      <small>Файлы до 8 МБ, максимум 5 000 объектов. Контуры остаются в этой вкладке до перезагрузки. Сверка с объявлениями идёт только по полному номеру.</small>
      ${pointLink(point)}
    </div>`,'cadDialog parcelDialog');
    const body=modal.querySelector('.layerBody');
    const frame=el('frameLayers');
    if(frame)frame.disabled=!keys.some(k=>shown[k]&&data[k].length);
    el('tryExample')?.addEventListener('click',demo);
    el('clearExample')?.addEventListener('click',()=>{
       data.parcels=[];data.zones=[];selection=null;example=false;refresh();
       if(location.hash==='#cadastre/example')history.replaceState({},'',location.pathname+location.search+'#cadastre');
       manage(r);
    });
    el('inspectNumber')?.addEventListener('click',()=>{
       shown.parcels=true;enable();zoom(matched);inspect(matched[0]);
    });
    frame?.addEventListener('click',()=>showMap(keys.flatMap(k=>shown[k]?data[k]:[])));
    for(const b of body.querySelectorAll('[data-eye]'))b.onclick=()=>{
       const k=b.dataset.eye;shown[k]=!shown[k];refresh();manage(r);
    };
    for(const b of body.querySelectorAll('[data-remove]'))b.onclick=()=>{
       data[b.dataset.remove]=[];
       selection=null;refresh();manage(r);
    };
    for(const b of body.querySelectorAll('[data-load]'))b.onclick=()=>body.querySelector('[data-layer="'+b.dataset.load+'"]').click();
    for(const input of body.querySelectorAll('[data-layer]'))input.onchange=async()=>{
       const file=input.files?.[0],key=input.dataset.layer;
       if(!file)return;
       const error=body.querySelector('#layerError');
       try{
          if(file.size>8000000)throw Error('Выберите файл до 8 МБ.');
          const text=await file.text();
          if(!body.isConnected||!modal.open)return;
          const parsed=geo.parse(text,key,db.geo.bounds);
          data[key]=parsed.features;shown[key]=true;selection=null;
          refresh();manage(r);
          if(parsed.skipped)el('layerError').textContent='За пределами карты пропущено объектов · '+parsed.skipped;
       }catch(e){
          input.value='';
          error.textContent=e instanceof TypeError?'Проверьте структуру файла и координаты.':e.message;
       }
    };
 }
 const zoneLabel=z=>[z.properties.name,z.properties.reg].filter(Boolean).map(esc).join(' · ');
 function inspect(lot){
    const {cad,vri,category}=lot.properties;
    let cut;
    try{cut=geo.overlap(lot,data.zones)}catch{}
    selection={lot,cut};refresh();
    const use=logic.useKind(vri);
    const vriText=logic.useLabels[vri]?vri+' · '+logic.useLabels[vri]:vri;
    const ads=cad?db.cards.filter(r=>checks.state(r).cad===cad):[];
    const comparison=ads.map(r=>{
       const mismatch=r.purpose==='ИЖС'&&vri&&use!=='2.1';
       return `<button class="lotMatch" data-open="${r.id}">${esc(r.address)} · ${esc(r.purpose||'ВРИ не указан')} →
          ${mismatch?'<b>В объявлении ИЖС. Сверьте расхождение с ВРИ из файла.</b>':''}</button>`;
    }).join('');
    let detail='<p>Не удалось рассчитать пересечение. Проверьте геометрию слоёв.</p>';
    if(cut&&!data.zones.length)detail='<p>Слой ЗОУИТ не загружен. Пересечения неизвестны.</p>';
    else if(cut&&!cut.hits.length)detail='<p>В загруженном файле пересечений по площади нет. В нём могут быть не все зоны.</p>';
    else if(cut){
       const percent=100*cut.covered/cut.total;
       detail=`<div class="coverage"><span>Пересечение с ЗОУИТ</span><b>≈ ${square(cut.covered)} · ${percent<.1?'менее 0,1':showNumber(percent)}%</b>
         <meter min="0" max="100" value="${percent}"></meter>
         ${cut.hits.map(({zone,square:a})=>`<div><span>${zoneLabel(zone)}</span><strong>${square(a)}</strong></div>`).join('')}
         ${cut.hits.length>1?'<small>В итоге общие части зон учтены один раз.</small>':''}</div>`;
    }
    dialog('Контур участка',`<div class="layerBody">
       <small>${example?'Учебный пример · вымышленные данные':'По загруженным файлам'}${!shown.zones&&data.zones.length?' · ЗОУИТ скрыты на карте, учтены в расчёте':''}</small>
       <div class="lotTitle"><b>${esc(cad||'Номер не указан')}</b>${cut?'≈ '+square(cut.total):''}</div>
       <p>${esc(category||'Категория не указана')}<br><b>ВРИ</b> · ${esc(vriText||'Нет сведений')}</p>
       ${comparison}${detail}
       <small>Пересечение по контурам не определяет пятно застройки. Сверьте режим каждой зоны, выписку ЕГРН и ГПЗУ.</small>
       <button class="primary" data-action="close">Вернуться на карту</button>
       <button class="secondary" data-action="layers">Управление слоями</button>
    </div>`,'cadDialog parcelDialog');
 }
 function pick(p){
    if(!visible())return false;
    const lots=shown.parcels?geo.at(data.parcels,p):[];
    const zones=shown.zones?geo.at(data.zones,p):[];
    if(lots.length===1){inspect(lots[0]);return true}
    if(selection){selection=null;refresh()}
    if(!lots.length&&!zones.length)return false;
    dialog(lots.length?'Несколько контуров':'Зоны в этой точке',`<div class="layerBody">
      <small>${example?'Вымышленные данные':'По файлу'} · ${lots.length?'Выберите нужную границу':'Сверьте режим каждой зоны по документам'}</small>
      ${lots.map((lot,i)=>`<button class="secondary" data-lot="${i}">${esc(lot.properties.cad||'Контур '+(i+1))}</button>`).join('')}
      ${zones.map(z=>`<p>${zoneLabel(z)}</p>`).join('')}
    </div>`,'cadDialog parcelDialog');
    for(const b of modal.querySelectorAll('[data-lot]'))b.onclick=()=>inspect(lots[Number(b.dataset.lot)]);
    return true;
 }
 return {bind,visible,toggle,demo,manage,pick,seller};
};
