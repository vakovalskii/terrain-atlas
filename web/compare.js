'use strict';
// A compact comparison for touch screens. Both views use the same filters and evidence.
window.landCompare=function({sellerQuestions,byId,addr,area,heart,thumb,money,unit,dist,esc,checks,badge,sourceButton,cost,dialog,icon,changeSort,toast,empty}){
 const el=id=>document.getElementById(id);
 const selected=new Set();
 const list=el('phoneCards');
 const fields=[
   ['Цена земли',r=>money(r.price)],['Площадь',r=>area(r.area)],['За сотку',unit],
   ['Назначение',r=>r.purpose||'Не указано'],['Земля и ВРИ',r=>checks.state(r).land.label],
   ['Газ',r=>checks.utilityLabel(r,checks.state(r).gas)],
   ['Вода',r=>checks.utilityLabel(r,checks.state(r).water)],
   ['Электричество',r=>r.power],
   ['Рельеф и грунт',r=>r.flatDry?'Ровный и сухой по описанию':'Нужно проверить'],
   ['Высота у метки',r=>r.alt!=null?'≈ '+r.alt+' м':'Нет данных'],
   ['До центра',r=>dist(r.dist)],
   ['Земля + дом',cost],
   ['Важные детали',r=>r.info],['До осмотра',sellerQuestions],
   ['Станция',r=>r.near?.stationName?dist(r.near.station)+' · '+r.near.stationName:'Уточнить'],
   ['До школы',r=>dist(r.near?.school)],['До магазина',r=>dist(r.near?.shop)],
   ['Кадастровый номер',r=>checks.state(r).cad||'Нужен номер'],
 ];
 const pickText=b=>b?icon('check')+'Выбран':'Сравнить';
 const field=(name,v)=>`<div><dt>${name}</dt><dd>${esc(v||'Нет данных')}</dd></div>`;
 function card(r){
    const status=checks.state(r),picked=selected.has(r.id);
    return `<article class="caseCard" data-case="${r.id}">
       <div class="caseTitle"><button data-open="${r.id}">${thumb(r)}<span><strong>${esc(addr(r))}</strong>
       <small>${area(r.area)} · ${esc(r.purpose||'ВРИ неизвестен')} · ${dist(r.dist)}</small></span></button>${heart(r)}</div>
       <div class="casePrice"><span class="price">${money(r.price)}</span><span>${unit(r)}</span></div>
       <dl>${field('Газ',checks.utilityLabel(r,status.gas))}${field('Вода',checks.utilityLabel(r,status.water))}
       ${field('Земля + дом',cost(r))}</dl>
       <div class="caseTags">${badge(r)}<button data-action="checkLand" data-id="${r.id}">${esc(status.land.label)} ${icon('chevron-right')}</button></div>
       <div class="caseActions"><button class="secondary" data-pair="${r.id}" aria-pressed="${picked}">${pickText(picked)}</button>
       <button data-open="${r.id}" class="textLink">Карточка</button>${sourceButton(r,r.id,'ЦИАН','sourceTextLink')}</div>
    </article>`;
 }
 function sync(){
    el('phonePair').disabled=selected.size!==2;
    el('phonePair').textContent=selected.size===2?'Сравнить два':'Выбрано '+selected.size+' из 2';
    el('clearPair').hidden=!selected.size;
    for(const b of list.querySelectorAll('[data-pair]')){
       const next=selected.has(+b.dataset.pair);
       b.setAttribute('aria-pressed',String(next));
       b.innerHTML=pickText(next);
    }
 }
 function showPair(){
    const rows=[...selected].map(id=>byId.get(id));
    if(rows.length!==2||rows.some(r=>!r))return;
    const two=content=>'<div class="bothCols">'+rows.map(r=>'<div>'+content(r)+'</div>').join('')+'</div>';
    dialog('Два участка',`<div class="pairNames">${two(r=>`<button data-open="${r.id}">${esc(addr(r))}</button>`)}</div>
       ${fields.map(([name,get])=>`<section class="pairField"><h3>${name}</h3>${two(r=>esc(get(r)||'Нет данных'))}</section>`).join('')}
       ${two(r=>sourceButton(r))}
       <p class="hint">${esc(document.querySelector('.tableNote').textContent)}</p>`,'pairCompare');
 }
 const order=el('phoneOrder');
 order.innerHTML=el('sort').innerHTML+'<option value="alt">По высоте</option>';
 order.onchange=()=>changeSort(order.value,order.value==='alt'||order.value==='area'||order.value==='recent');
 el('phonePair').onclick=showPair;
 el('clearPair').onclick=()=>{selected.clear();sync()};
 list.addEventListener('click',e=>{
    const b=e.target.closest('[data-pair]');
    if(!b)return;
    const id=+b.dataset.pair;
    if(selected.has(id))selected.delete(id);
    else if(selected.size===2){toast('Снимите отметку с одного из двух участков.');return}
    else selected.add(id);
    sync();
 });
 return function render(rows,sort){
    const ids=new Set(rows.map(r=>r.id));
    for(const id of selected)if(!ids.has(id))selected.delete(id);
    order.value=sort;
    if(!order.value)order.value='best';
    list.innerHTML=rows.length?rows.map(card).join(''):empty();
    sync();
 };
};
