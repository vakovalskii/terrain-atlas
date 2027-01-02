'use strict';
/* Ручная сверка с сохранённой пользователем страницей. Файл читается как текст, код из него не запускается. */
window.landImport=(()=>{
 const validId=n=>Number.isSafeInteger(n)&&n>0&&n<=999999999999;
 const safeImage=u=>typeof u==='string'&&u.length<=350&&/^https:\/\/images\.cdn-cian\.ru\/images\/(?:[0-9]+\/)*[a-z0-9_-]+\.jpg$/i.test(u);
 const statuses={individualHousingConstruction:'ИЖС',suburbanNonProfitPartnership:'ДНП',gardening:'Садоводство'};
 function readPage(input){
    if(typeof input!=='string'||input.length>25000000)throw Error('Файл больше 25 МБ или не содержит текста.');
    const start=/"offers"\s*:\s*(?=\[\s*\{)/g;
    let result;
    while((result=start.exec(input))){
       let depth=0,quote=false;
       for(let k=start.lastIndex;k<input.length;k++){
          const c=input[k];
          if(quote){if(c==='\\')k++;else if(c==='"')quote=false;continue}
          if(c==='"'){quote=true;continue}
          if(c==='[')depth++;
          if(c===']'&&--depth===0){
             let entries;
             try{entries=JSON.parse(input.slice(start.lastIndex,k+1))}catch{}
             if(Array.isArray(entries)&&entries.some(o=>o?.category==='landSale'&&o?.dealType==='sale'))return entries;
             start.lastIndex=k+1;
             break;
          }
       }
    }
    if(/<title>[^<]*(?:captcha|проверка)/i.test(input))throw Error('В сохранённой странице запрос проверки доступа. Объявлений в ней нет.');
    throw Error('Не вижу карточек участков. Нужен исходный HTML выдачи ЦИАН.');
 }
 // Хорда эллипсоида WGS84 с поправкой на длину дуги. Для коротких расстояний внутри карты.
 function distance(pt,origin){
    const e2=6.6943799901413165e-3;
    function position([lat,lon]){
       const a=lat*Math.PI/180,b=lon*Math.PI/180,N=6378137/Math.sqrt(1-e2*Math.sin(a)**2);
       return [N*Math.cos(a)*Math.cos(b),N*Math.cos(a)*Math.sin(b),N*(1-e2)*Math.sin(a)];
    }
    const p=position(pt),q=position([origin[1],origin[0]]);
    const c=Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);
    return c*(1+c*c/(24*6380000*6380000));
 }
 function selection(o,center,radius=window.LAND.radiusM){
    if(!o||o.category!=='landSale'||o.dealType!=='sale'||!validId(o.id))return null;
    const a=+o.land?.area;
    const area=o.land?.areaUnitType==='sotka'?a:o.land?.areaUnitType==='hectare'?a*100:NaN;
    if(!Number.isFinite(area)||area<=0)return null;
    const {lat,lng}=o.geo?.coordinates||{};
    if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)return null;
    const point=[lat,lng],d=distance(point,center);
    if(!Number.isFinite(radius)||radius<=0||d>radius)return null;
    const parts=Array.isArray(o.geo?.address)?o.geo.address.filter(a=>a&&typeof a.fullName==='string'&&a.type!=='metro'):[],
      address=(parts.length>1?parts.slice(1):parts).map(a=>a.fullName).join(', ').trim().slice(0,220)||'Дубровицы',
      accuracy=parts.some(x=>x.type==='house')?'address':address==='Дубровицы'?'city':'area',
      purpose=statuses[o.land?.status]||'',price=Number(o.bargainTerms?.priceRur);
    if(!(price>0&&Number.isSafeInteger(price)))return null;
    const ids=o.identicalOffers?.duplicatesOffersIds;
    const copies=Array.isArray(ids)?[...new Set(ids.filter(i=>i!==o.id&&validId(i)))].slice(0,60):[];
    const photos=Array.isArray(o.photos)?o.photos.map(p=>p?.thumbnail2Url).filter(safeImage).slice(0,110):[];
    const date=String(o.creationDate||'').slice(0,10);
    const text=typeof o.description==='string'?o.description.slice(0,18000):'';
    const checks=window.landCheck;
    const cad=checks?.numberFromAd(o);
    const sellerVri=checks?.clean(o.land?.permittedUse);
    const landCategory=checks?.clean(o.land?.category);
    return {id:o.id,...(cad?{cad}:{}),...(sellerVri?{sellerVri}:{}),...(landCategory?{landCategory}:{}),...(copies.length?{copies}:{}),sourceId:o.id,purpose,area,sourceArea:area,price,unit:Math.round(price/area),address,accuracy,point,
       ...(accuracy==='city'?{}:{dist:Math.round(d*10)/10}),date:/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))?date:null,
       text,photos,offline:[],imported:true,gas:'Уточнить',power:'Уточнить',water:'Уточнить',stage:purpose==='ИЖС'?'ask':'other',gasNear:false,flatDry:false,
       info:'Карточка из файла. Условия участка и фотографии ещё не проверены.',check:'Уточнить вид использования, сухость и перепад высот, расположение газопровода и стоимость подключения.'};
 }
 function compare(pages,base){
    const known=new Map(),seen=new Set(),fresh=[],changes=[],groups=[],unique=new Set();
    for(const r of base.cards)for(const i of [r.id,...r.copies||[]])known.set(i,r);
    let skip=0,existing=0,repeat=0;
    for(const offers of pages){
       for(const o of offers){
         const r=selection(o,base.center,base.radiusM);
         if(!r){skip++;continue}
         const ids=[r.id,...r.copies||[]];
         if(ids.some(i=>seen.has(i))){repeat++;continue}
         for(const i of ids){seen.add(i);unique.add(i)}
         const current=ids.map(id=>known.get(id)).find(Boolean);
         if(!current){fresh.push(r);continue}
         existing++;
         const unseen=ids.filter(id=>!known.has(id));
         if(unseen.length)groups.push({id:current.id,extra:unseen});
         if(current.price!==r.price&&current.sourceId===r.id)changes.push({id:current.id,old:current.price,price:r.price});
       }
    }
    return {fresh,groups,changes,skip,repeat,existing,total:unique.size};
 }
 function restore(items,base){
    const keys=new Set(base.cards.flatMap(r=>[r.id,...r.copies||[]]));
    if(!Array.isArray(items))return [];
    return items.filter(r=>{
       if(!r||!validId(r.id)||r.sourceId!==r.id||!r.imported||keys.has(r.id)||!Array.isArray(r.point)||r.point.length!==2||!r.point.every(Number.isFinite)||distance(r.point,base.center)>base.radiusM)return false;
       if(!(Number.isFinite(r.area)&&r.area>0&&Number.isSafeInteger(r.price)&&r.price>0&&Array.isArray(r.photos)&&r.photos.every(safeImage)))return false;
       if(r.copies&&(!Array.isArray(r.copies)||r.copies.some(n=>keys.has(n)||!validId(n))))return false;
       for(const i of [r.id,...r.copies||[]])keys.add(i);return true;
    });
 }
 return {readPage,distance,selection,compare,restore};
})();
