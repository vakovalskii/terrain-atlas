'use strict';
// Numbers come from the selected card or a saved record. No parcel geometry is inferred.
window.cadastreView=function({db,checks,esc,ico,link,dialog}){
 const el=id=>document.getElementById(id);
 const map=el('mapPage'),control=el('cadToggle'),panel=el('cadPanel');
 const glyph=`<svg class="parcelGlyph" viewBox="0 0 32 32" aria-hidden="true">
   <path d="M4 7.5 22 3l6 20-18 6Z" fill="currentColor" fill-opacity=".12"/>
   <path d="m6.8 17 18-5.2M15 5l3 9M4 7.5 22 3l6 20-18 6Z" stroke="currentColor" fill="none" stroke-width="2.2" stroke-linejoin="round"/>
   <path d="M4 7.5h.01M22 3h.01M28 23h.01M10 29h.01" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>
 </svg>`;
 const nspd='https://nspd.gov.ru/';
 const number=r=>checks.state(r).cad;
 const numbers=new Map();
 const hasNumber=r=>numbers.has(r);
 const accepts=(r,mode)=>mode==='yes'?!!number(r):mode==='no'?!number(r):true;
 const hash=(mode,r)=>mode?'#cadastre'+(mode==='all'?'':'/'+mode)+(r?'/'+r.id:''):r?'#'+r.id:'';
 control.innerHTML=glyph+'<span class="cadLong">Кадастр</span><span class="cadWord">НСПД</span>';
 panel.innerHTML=`<div class="cadCaption"><strong>Кадастровый номер</strong>
   <button type="button" data-action="findLand">Где искать землю ${ico('chevron-right')}</button></div>
   <div class="cadKeys" role="group" aria-label="Наличие кадастрового номера">
    <button data-cad-pick="all">Все <b></b></button>
    <button data-cad-pick="yes"><i aria-hidden="true">№</i> С номером <b></b></button>
    <button data-cad-pick="no"><i aria-hidden="true">?</i> Без номера <b></b></button>
   </div>
   <button type="button" data-action="layers" id="openParcelLayers">Границы и ЗОУИТ</button>`;
 function update(mode,rows){
    const on=!!mode;
    map.classList.toggle('cadMode',on);
    panel.hidden=!on;
    control.setAttribute('aria-pressed',String(on));
    numbers.clear();
    if(!on)return;
    for(const r of rows){const value=number(r);if(value)numbers.set(r,value)}
    const n=numbers.size;
    const counts={all:rows.length,yes:n,no:rows.length-n};
    for(const b of panel.querySelectorAll('[data-cad-pick]')){
       const key=b.dataset.cadPick;
       b.querySelector('b').textContent=counts[key];
       b.setAttribute('aria-pressed',String(mode===key));
    }
 }
 function row(r){
    const n=number(r);
    return `<span class="cadLine ${n?'known':'missing'}"><i aria-hidden="true">${n?'№':'?'}</i>${n?esc(n):'Номер не указан'}</span>`;
 }
 function spot(r){
    const s=checks.state(r),n=s.cad;
    const sub=!n?'Кадастровый номер':r.demo?'Учебная карточка':window.landCheck.numberFromAd(r)?'Номер из объявления':'Внесено в Atlas';
    return `<button type="button" data-action="checkLand" data-id="${r.id}" class="cadSpot ${n?'known':'missing'}">
       ${glyph}<span><small>${sub}</small><b>${n?esc(n):'Не указан'}</b></span>
       <strong>НСПД ${ico('chevron-right')}</strong>
    </button>`;
 }
 function pin(rs,selected){
    const total=rs.length,yes=rs.filter(hasNumber).length,no=total-yes;
    const kind=yes?(no?'split':'known'):'missing';
    const mark=(v,symbol,name)=>v?`<span class="${name}"><i>${symbol}</i>${total>1?v:''}</span>`:'';
    const label=total===1?(yes?'Кадастровый номер '+numbers.get(rs[0]):'Кадастровый номер не указан'):
      'С номером '+yes+', без номера '+no;
    if(selected&&yes)return {style:' parcelPin known numbered',label,html:'<span class="known">№ '+esc(numbers.get(rs[0]))+'</span>'};
    return {style:' parcelPin '+kind,html:mark(yes,'№','known')+mark(no,'?','missing'),label};
 }
 function findLand(){
    const go=(route,title,text,icon)=>link(nspd+route,
       `${ico(icon)}<span><b>${title}</b><small>${text}</small></span><strong aria-hidden="true">↗</strong>`,'cadResource');
    dialog('Где искать землю',`<div class="landSearch">
      <div class="cadBanner"><span>${glyph}</span><div><b>Сервисы НСПД</b><p>В разделе «Все слои» проверьте ЗОУИТ. Для наложения в Atlas загрузите отдельные файлы границ и зон.</p></div></div>
      ${go('construction-nspd','Земля для стройки','Посмотреть территории, подобранные для жилищного строительства.','house')}
      ${go('land-nspd','Земля просто','Искать государственные и муниципальные участки.','land-plot')}
      ${go('map','Публичная кадастровая карта','Сверить номер, границы, ВРИ и зоны с особыми условиями использования территории.','map')}
      <aside>${ico('info')}<div><b>Если участок пустует</b><p>Заросли, отсутствие дома или контура на карте не подтверждают, что земля свободна. Уточните права и ограничения в ЕГРН и возможность предоставления в местной администрации.</p></div></aside>
      <button data-action="checkFilter" class="secondary">Сверить документы в Atlas ${ico('chevron-right')}</button>
    </div>`,'cadDialog');
 }
 return {accepts,hash,number,hasNumber,update,row,spot,pin,findLand};
};
