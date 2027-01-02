'use strict';
// User-picked places are separate from sale offers and carry no ownership status.
window.landPlaces=function({db,load,store,esc,ico,dialog,link,toast,locate}){
 const el=id=>document.getElementById(id),map=el('mapPage'),pins=el('placePins');
 const key='places.v1.'+db.geo.name;
 const [w,s,e,n]=db.geo.bounds;
 const valid=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>=w&&p[0]<=e&&p[1]>=s&&p[1]<=n;
 const reasons={check:'Уточнить статус',empty:'На вид пустует',unused:'Есть признаки запустения'};
 const caption=p=>p.note||reasons[p.reason];
 const coords=p=>[p[1].toFixed(6),p[0].toFixed(6)].join(', ');
 const rows=[],raw=load(key,[]);
 if(Array.isArray(raw))for(const row of raw){
    if(!valid(row?.point)||!Object.hasOwn(reasons,row.reason))continue;
    rows.push({point:row.point,reason:row.reason,note:window.landCheck.clean(row.note,240),cad:window.landCheck.cadOf(row.cad)});
 }
 const start=el('placeAdd'),list=el('placeList'),total=el('placeCount');
 const flag=ico('flag');
 let selecting=false;
 function aim(on){
    selecting=on;
    map.classList.toggle('placing',on);
    start.setAttribute('aria-pressed',String(on));
    start.innerHTML=on?ico('x')+'Отмена':flag+'Отметить место';
    list.hidden=on;
    el('placePrompt').hidden=!on;
    for(const layer of [pins,el('pins')])layer.inert=on;
 }
 start.onclick=()=>aim(!selecting);
 const lookup='https://nspd.gov.ru/map';
 function render(){
    total.textContent=rows.length;
    list.disabled=!rows.length;
    pins.innerHTML=rows.map((r,i)=>`<button class="placePin" data-point="${i}" aria-label="Проверить место · ${esc(caption(r))}" title="${esc(caption(r))}">${flag}</button>`).join('');
 }
 function save(msg){
    const kept=store(key,rows);
    el('modal').close();render();
    toast(kept?msg:'Метки доступны только в этой вкладке. Браузер не сохранил изменения.',3400);
 }
 function edit(row){
    const existing=rows.includes(row),coord=coords(row.point);
    dialog(existing?'Место на проверку':'Отметить место',`<form class="form placeForm" id="placeForm">
       <div class="placeIntro">${flag}<div><b>Личная метка без объявления</b><p>Пустующий вид участка не подтверждает, что земля свободна.</p></div></div>
       <div class="placeCoords"><span>${coord}</span><button type="button" data-copy="${coord}">${ico('copy')}Скопировать</button></div>
       <label class="field">Что проверить<select name="reason">${Object.entries(reasons).map(([k,v])=>`<option value="${k}"${k===row.reason?' selected':''}>${v}</option>`).join('')}</select></label>
       <label class="field">Заметка<textarea name="note" rows="2" maxlength="240" placeholder="Ориентир, подъезд, что уточнить в администрации">${esc(row.note)}</textarea></label>
       <label class="field">Кадастровый номер, если известен<input name="cad" maxlength="30" value="${esc(row.cad)}" placeholder="Необязательно"></label>
       <div class="placeLinks">${link(lookup,'Карта НСПД ↗','sourceGo')}${existing?'<button type="button" id="placeLocate" class="textLink">К месту на карте</button>':''}</div>
       <p class="hint">Метка хранится в этом браузере. Сверьте точку, кадастровый номер и границы самостоятельно.</p>
       <p id="placeError" role="alert" class="warn"></p>
       <div class="spread"><button class="ghost" type="button" id="placeRemove">${existing?'Удалить':'Отмена'}</button><button class="primary" type="submit">Сохранить метку</button></div>
    </form>`,'placeDialog');
    const form=el('placeForm'),remove=el('placeRemove');
    if(existing)el('placeLocate').onclick=()=>{el('modal').close();locate(row.point)};
    let asked=false;
    remove.onclick=()=>{
       if(!existing){el('modal').close();return}
       if(!asked){asked=true;remove.textContent='Точно удалить?';return}
       rows.splice(rows.indexOf(row),1);save('Метка удалена');locate(row.point);
    };
    form.onsubmit=event=>{
       event.preventDefault();
       const f=new FormData(form),num=f.get('cad').trim(),cad=window.landCheck.cadOf(num);
       if(num&&!cad){el('placeError').textContent='Проверьте формат кадастрового номера.';return}
       if(!Object.hasOwn(reasons,f.get('reason')))return;
       Object.assign(row,{reason:f.get('reason'),note:window.landCheck.clean(f.get('note'),240),cad});
       if(!existing)rows.push(row);
       save('Метка сохранена в этом браузере');locate(row.point);
    };
 }
 function openList(){
    dialog('Мои метки',`<div class="placeRows"><p class="hint">Места, которые вы отметили для проверки. В число объявлений не входят.</p>
      ${rows.map((item,i)=>`<button type="button" data-point="${i}">${flag}<span><b>${esc(caption(item))}</b>
       <small>${item.note?reasons[item.reason]+' · ':''}${esc(item.cad||coords(item.point))}</small></span>${ico('chevron-right')}</button>`).reverse().join('')}</div>`);
    el('modalBody').querySelector('.placeRows').onclick=onpoint;
 }
 function onpoint(event){
    const button=event.target.closest('[data-point]');
    if(button&&rows[+button.dataset.point])edit(rows[+button.dataset.point]);
 }
 list.onclick=openList;pins.onclick=onpoint;
 function pick(lng,lat){
    if(!selecting)return false;
    const point=[lng,lat];
    if(!valid(point)){toast('Укажите точку в пределах загруженной карты.');return true}
    aim(false);edit({point,reason:'check',note:'',cad:''});return true;
 }
 function draw(project){
    if(!map.classList.contains('cadMode')||map.classList.contains('detail'))return;
    rows.forEach((r,i)=>{
       const p=project(r.point);
       pins.children[i].style.transform='translate3d('+p.x.toFixed(2)+'px,'+p.y.toFixed(2)+'px,0)';
    });
 }
 render();aim(false);
 return {draw,pick,cancel:()=>{if(!selecting)return false;aim(false);return true}};
};
