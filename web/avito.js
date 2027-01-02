'use strict';
// Accept shared offers without contacting Avito. A URL alone cannot establish the area or price.
window.avitoReader=(()=>{
 const number=v=>Number(String(v??'').trim().replace(/[ \u00a0\u202f]/g,'').replace(',','.'));
 function source(value){
   try{
     const url=new URL(value);
     const hit=url.pathname.match(/^\/[^/]+\/(zemelnye_uchastki|doma_dachi_kottedzhi)\/[^/]*_(\d{6,13})\/?$/i);
     if(!hit||url.protocol!=='https:'||url.username||url.password||url.port||
        !['www.avito.ru','avito.ru','m.avito.ru'].includes(url.hostname))return null;
     return {url:'https://www.avito.ru'+url.pathname,id:hit[2],home:hit[1]==='doma_dachi_kottedzhi'};
   }catch{return null}
 }
 function read(text){
    const value=String(text).slice(0,40000).replace(/[\u00a0\u202f]/g,' ');
    const urls=value.match(/https:\/\/[^\s<>"'«»]+/ig)||[];
    const links=urls.map(x=>source(x.replace(/[),;.!]+$/,''))).filter(Boolean);
    const item=links[0];
    if(!item||links.some(x=>x.id!==item.id))return null;
    const rest=value.replace(/https:\/\/\S+/ig,' ');
    const land=rest.match(/(\d{1,4}(?:[,.]\d+)?)\s*сот(?:\.|ок|ки|ка|\s|$)/iu);
    const home=rest.match(/(?:дом|дача|коттедж|таунхаус|дуплекс)\s+(\d{1,4}(?:[,.]\d+)?)\s*м(?:²|2)/iu);
    const matches=[...rest.matchAll(/(?:^|\n)\s*(?:цена\s*[:—-]?\s*)?(\d{1,3}(?: \d{3}){1,3}|\d{5,12}|\d{1,5}(?:[.,]\d+)?)\s*(млн)?\s*(?:₽|руб\.?)\s*(?=$|\n)/giu)];
    const price=matches.length===1?number(matches[0][1])*(matches[0][2]?1e6:1):0;
    return {...item,area:number(land?.[1]),house:item.home?number(home?.[1]):0,purpose:/ИЖС/iu.test(rest)?'ИЖС':'',price};
 }
 // Read only published metadata or text supplied by the user. Never mount a saved page.
 const entities=s=>String(s||'').replace(/&(?:amp|lt|gt|quot|apos|nbsp|#\d{1,7}|#x[0-9a-f]{1,6});/gi,t=>{
    const val=t.slice(1,-1).toLowerCase();
    if(val[0]!=='#')return {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '}[val];
    const n=val[1]==='x'?parseInt(val.slice(2),16):Number(val.slice(1));
    return n>0&&n<=0x10ffff?String.fromCodePoint(n):'';
 });
 function details(value,expected){
    if(typeof value!=='string'||value.length>20000000)throw Error('Выберите файл до 20 МБ.');
    const isPage=/<(?:!doctype|html\b|meta\b|head\b|body\b)/i.test(value);
    const meta=Object.create(null),links=new Set();
    const consider=s=>{const url=source(s);if(url)links.add(url.id)};
    let title='',desc='',addr='',price=0;
    if(isPage){
       const head=value.split(/<\/head\s*>/i,1)[0].slice(0,1600000);
       for(const found of head.matchAll(/<(?:meta|link)\s+[^>]{1,16000}>/ig)){
          const attr=Object.create(null);
          for(const a of found[0].matchAll(/\b([a-z-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/ig)){
             attr[a[1].toLowerCase()]=entities(a[2]??a[3]);
          }
          const prop=(attr.property||attr.itemprop||attr.name||'').toLowerCase();
          if(prop&&attr.content)meta[prop]=attr.content;
          if(attr.rel==='canonical')consider(attr.href);
          if(prop==='og:url')consider(attr.content);
       }
       if(!links.size)throw Error('В файле нет ссылки на исходное объявление. Вставьте текст вручную.');
       title=meta['og:title']||entities(head.match(/<title[^>]*>([^<]*)/i)?.[1]);
       desc=meta['og:description']||meta.description||'';
       const currency=meta['product:price:currency']||meta.pricecurrency||'RUB';
       if(/^rub$/i.test(currency))price=number(meta['product:price:amount']||meta.price);
    }else{
       const urls=value.match(/https:\/\/[^\s<>"'«»]+/ig)||[];
       for(const u of urls)consider(u.replace(/[),;.!]+$/,''));
       desc=value.replace(/https?:\/\/\S+/g,'').trim();
       title=desc.split('\n')[0];
    }
    if(links.size>1||links.size===1&&!links.has(expected.id))throw Error('В файле другой номер объявления. Сведения не перенесены.');
    const text=[isPage?title:'',desc].join('\n').replace(/[\u00a0\u202f]/g,' ');
    const share=read(text+'\n'+expected.url);
    if(!isPage&&share&&(share.area&&Math.abs(expected.area-share.area)>.051||share.house&&Math.abs(expected.house-share.house)>.051)){
       throw Error('Площадь расходится с заголовком. Проверьте исходный текст.');
    }
    if(!price)price=share?.price;
    if(!Number.isSafeInteger(price)||price<1)price=0;
    const address=text.match(/(?:^|\n)\s*(?:адрес|расположение)\s*[:—-]?\s*([^\n]{3,180})(?=\n|$)/iu);
    if(address)addr=address[1].trim();
    const ids=window.landCheck.idsIn(text);
    const cad=ids.length===1&&/(?:кадастровый номер (?:земельного )?участка|к[./ ]?н участка)/iu.test(text)?ids[0]:'';
    if(!desc&&!price&&!addr&&!cad)throw Error('В документе нет сведений. Вставьте текст в поле заметок.');
    return {price,addr,cad,desc:desc.slice(0,2800)};
 }

 return {source,read,number,details};
})();
window.landInbox=function({db,checks,esc,addr,money,area,fmt,unit,cost,toast,dialog,modal,link,icon,byId,load,store,sourceButton,fitsArea,areaRange}){
 const key='shared.v1',reader=window.avitoReader,el=id=>document.getElementById(id);
 const root=el('inbox');
 const initial=Array.isArray(db.received)?db.received:[];
 const stored=load(key,[]);
 const entries=new Map(),notes=new Map();
 const options={unknown:'Нет данных',near:'По границе',inside:'На участке',possible:'Возможно',no:'Нет',well:'Скважина / колодец'};
 const clean=(value,limit=180)=>typeof value==='string'?value.trim().slice(0,limit):'';
 const isValid=x=>Number.isFinite(x)&&x>0&&x<=10000;
 function add(row,local=false){
    const base=reader.source(row?.url);
    if(!base||!isValid(row.area)||base.home&&!isValid(row.house))return;
    const id=base.id;
    if(!entries.has(id)){
      entries.set(id,{...base,area:row.area,house:base.home?row.house:0,purpose:clean(row.purpose,48),
        refs:local?[]:row.refs||[],bench:local?'':row.bench,check:local?'':row.check,other:local?[]:row.other||[],local});
    }
    if(local){
       const price=Number.isSafeInteger(row.price)&&row.price>0?row.price:0;
       const cc=window.landCheck.cadOf(row.cad||'');
       notes.set(id,{price,address:clean(row.address),cad:cc,note:clean(row.note,2800),
        gas:Object.hasOwn(options,row.gas)?row.gas:'unknown',water:Object.hasOwn(options,row.water)?row.water:'unknown'});
    }
 }
 initial.forEach(row=>add(row));
 if(Array.isArray(stored))stored.slice(0,300).forEach(row=>add(row,true));
 const accept=r=>fitsArea(r.area);
 const kind=r=>r.home?'Дом '+fmt(r.house)+' м²':'Участок';
 const full=r=>r.home?kind(r)+' · '+area(r.area):area(r.area)+(r.purpose?' · '+r.purpose:'');
 const avLink=r=>link(r.url,'На Авито<span aria-hidden="true"> ↗</span>','sourceButton avMain');
 const access=()=>{el('inboxCount').hidden=entries.size===0;el('inboxCount').textContent=entries.size};
 const exact=r=>db.cards.filter(x=>!x.demo&&x.purpose==='ИЖС'&&Math.abs(x.area-r.area)<0.00001);
 function support(r){
    const refs=r.refs.map(i=>byId.get(i)).filter(Boolean);
    const similar=db.cards.filter(x=>!x.demo&&x.purpose==='ИЖС'&&Math.abs(x.area-r.area)<=2)
       .sort((a,b)=>Math.abs(a.area-r.area)-Math.abs(b.area-r.area)||a.price-b.price);
    return Array.from(new Set([...refs,...exact(r),...(refs.length?[]:similar.slice(0,3))]));
 }
 function compareRow(x,r,price){
    const msg=x.review?.title||x.info||'Проверить описание';
    const gross=r.home?cost(x):money(x.price);
    const info='Земля + дом';
    const gas=checks.state(x).gas,water=checks.state(x).water;
    const delta=price&&!r.home?Math.round(price/r.area)-x.unit:null;
    return `<article class="refCard"><div class="refHead">
      <button data-open="${x.id}">${esc(addr(x))}</button>${sourceButton(x,x.id,'ЦИАН','sourceTextLink')}</div>
      <div class="refPrice">${area(x.area)} · ${money(x.price)} · ${unit(x)}</div>
      ${r.home?`<b>${info} · ${gross}</b>`:''}
      ${delta!=null?`<b>${delta?'На Авито '+(delta>0?'дороже':'дешевле')+' на '+money(Math.abs(delta))+'/сот.':'Цена за сотку совпадает'}</b>`:''}
      <p>Газ · ${esc(gas.document?checks.utilityLabel(x,gas):x.gas)}<br>Вода · ${esc(water.document?checks.utilityLabel(x,water):x.water)}</p>
      <small>${esc(msg)}</small></article>`;
 }
 function references(r,ns){
    const refs=support(r),same=exact(r);
    const hit=ns.cad?db.cards.filter(x=>!x.demo&&checks.state(x).cad===ns.cad):[];
    let hint=r.home?'Сравниваем с покупкой земли и строительством. В подборке ЦИАН только участки.':same.length?'ИЖС такой площади в подборке · '+same.length+'. Совпадение площади не доказывает, что это один объект.':'В подборке нет ИЖС точно такой площади.';
    if(db.demo&&!db.cards.some(x=>!x.demo))hint='Импортируйте реальные предложения из ЦИАН для сравнения. Учебные карточки исключены.';
    const backed=hit.length?`<p class="hitCad">Совпадает кадастровый номер</p>${hit.map(x=>compareRow(x,r,ns.price)).join('')}`:'';
    return `${backed}<p class="hint">${esc(hint)}</p>
        ${refs.filter(x=>!hit.includes(x)).map(x=>compareRow(x,r,ns.price)).join('')}
        ${refs.length&&r.home?`<p class="hint">${esc(el('comparePage').querySelector('.tableNote').textContent)}</p>`:''}`;
 }
 let pick='all';
 function offer(r){
    const ns=notes.get(r.id)||{};
    const match=accept(r);
    const areaStatus=match?'В диапазоне':'Вне диапазона';
    const price=ns.price?money(ns.price):'Цена Авито неизвестна';
    const priceInfo=ns.price?(r.home?'Дом с землёй · '+money(Math.round(ns.price/r.house))+'/м²':money(Math.round(ns.price/r.area))+'/сот. · С домом '+cost({price:ns.price})):'';
    const tags=[ns.address,ns.cad,ns.gas&&ns.gas!=='unknown'?'Газ · '+options[ns.gas]:'',ns.water&&ns.water!=='unknown'?'Вода · '+options[ns.water]:''].filter(Boolean);
    return `<article class="sharedCard" data-offer="${r.id}">
     <div class="avLine"><div><small>${r.home?'Дом':'Земля'} · № ${r.id}</small><h2>${esc(full(r))}</h2></div>${avLink(r)}</div>
     <div class="avLabels">${areaRange()?`<span class="tag ${match?'visit':'other'}">${areaStatus}</span>`:''}${r.home&&r.purpose?'<span class="tag">'+esc(r.purpose)+'</span>':''}
       <span>${ns.price?'Внесено вручную':'По заголовку'}</span></div>
     <div class="avPrice">${price}${priceInfo?'<small>'+esc(priceInfo)+'</small>':''}</div>
     ${tags.length?'<p class="avAdded">'+tags.map(esc).join('<br>')+'</p>':''}
     ${r.bench?'<p class="avBench"><b>Ориентир по ЦИАН</b>'+esc(r.bench)+'</p>':''}
     ${r.check?'<p class="avComment">'+esc(r.check)+'</p>':''}
     ${ns.note?'<p class="avMemo">'+esc(ns.note)+'</p>':''}
     <button data-edit-offer="${r.id}" class="textLink">${icon('file-text')}${notes.has(r.id)?'Изменить сведения':'Добавить цену и сведения'}</button>
     <details class="avRef"><summary>Сравнить с нашими ${icon('chevron-down')}</summary><div class="avRefList">${references(r,ns)}</div></details>
     ${r.other.length?`<details class="avAlternatives"><summary>Похожие в других базах ${icon('chevron-down')}</summary>
       <p class="hint">Совпадение с Авито не установлено. Адреса и цены ниже относятся к другим публикациям.</p>
       ${r.other.map(([name,url,info])=>`<div>${link(url,esc(name)+' ↗','textLink')}<p>${esc(info)}</p></div>`).join('')}</details>`:''}
     </article>`;
 }

 function save(){
    const list=[...entries.values()].filter(r=>r.local||notes.has(r.id)).map(r=>({
       url:r.url,area:r.area,house:r.house,purpose:r.purpose,...notes.get(r.id)
    }));
    if(!store(key,list))toast('Изменения доступны только в этой вкладке.');
 }
 function render(){
    access();
    const expanded=new Set([...root.querySelectorAll('details[open]')].map(e=>e.closest('[data-offer]').dataset.offer+':'+e.className));
    const page=el('avitoPage'),prev=page.scrollTop;
    const all=[...entries.values()],accepted=all.filter(accept);
    const range=areaRange();
    if(!range&&pick==='match')pick='all';
    const filter={all:()=>true,match:accept,land:r=>!r.home,home:r=>r.home};
    const rows=all.filter(filter[pick]).sort((a,b)=>Number(accept(b))-Number(accept(a))||Number(a.home)-Number(b.home));
    const labels={all:'Все',...(range?{match:'Подходят'}:{}),land:'Земля',home:'Дома'};
    root.innerHTML=`<header class="avIntro"><div><h1>Ссылки Авито</h1>
       <p>${all.length?(range?'Площадь '+range+' сот. · '+accepted.length+' из '+all.length:'Диапазон площади можно задать в фильтрах карты'):'Можно добавить участки и дома'}</p></div>
       <button class="primary" data-av-add>${icon('plus')}Добавить</button></header>
       ${all.length?`<p class="avNotice">Ссылки хранятся отдельно от карты. Радиус, ВРИ, состояние земли и подключение сетей требуют проверки. Цены Авито вводятся вручную.</p>
       <div class="avTabs">${Object.entries(labels).map(([k,l])=>`<button data-av-filter="${k}" aria-pressed="${pick===k}">${l} <small>${all.filter(filter[k]).length}</small></button>`).join('')}</div>
       <div class="avCards">${rows.map(offer).join('')||'<div class="empty">Нет предложений для этого фильтра</div>'}</div>`:
       `<div class="avEmpty"><div>${icon('bookmark')}</div><h2>Сравните объявление с участками</h2>
       <p>В Авито выберите «Поделиться» и скопируйте ссылку с заголовком. Нажмите «Добавить» и проверьте площадь. Можно внести цену, адрес и номер участка.</p>
       <button class="secondary" data-av-add>Вставить объявление</button></div>`}
       <p class="inboxFoot">Данные, которые вы вводите, остаются в этом браузере. Переход к источнику открывает внешний сайт.</p>`;
    root.querySelectorAll('details').forEach(e=>{e.open=expanded.has(e.closest('[data-offer]').dataset.offer+':'+e.className)});
    page.scrollTop=prev;
 }
 function edit(id){
    const offer=entries.get(id),n=notes.get(id)||{},net=(k,title)=>`<label class="field">${title}<select name="${k}">${Object.entries(options).filter(([v])=>k!=='gas'||v!=='well').map(([v,l])=>`<option value="${v}" ${n[k]===v?'selected':''}>${l}</option>`).join('')}</select></label>`;
    dialog(offer?full(offer):'Добавить с Авито',`<form id="avForm" class="form">
      ${offer?`<p class="hint">№ ${id} · Внесите данные из карточки продавца.</p>
      <details class="avImport"><summary>Из файла или текста ${icon('chevron-down')}</summary>
       <p class="hint">Откройте сохранённый HTML или TXT либо вставьте скопированный текст. Сверьте заполненные поля перед сохранением.</p>
       <input type="file" id="avFile" accept=".html,.htm,text/html,.txt,text/plain" aria-label="Сохранённое объявление">
       <textarea id="avCopy" maxlength="40000" rows="3" placeholder="Текст объявления" aria-label="Вставьте объявление"></textarea>
       <button id="avFill" type="button" class="secondary">Заполнить пустые поля</button>
       <p class="hint" id="avPreview" role="status"></p>
      </details>`:`<label class="field">Ссылка или текст из «Поделиться»<textarea name="share" rows="3" maxlength="40000" required placeholder="Одно объявление Авито"></textarea></label>
      <div class="netCols"><label class="field">Земля, сотки<input name="land" inputmode="decimal" required></label>
      <label class="field">Дом, м²<input name="house" inputmode="decimal" placeholder="Если есть"></label></div>
      <label class="field">Назначение<input name="purpose" maxlength="48" placeholder="Если указано"></label>`}
      <label class="field">Цена, ₽<input name="price" inputmode="numeric" value="${n.price||''}" placeholder="Стоимость целиком"></label>
      <label class="field">Адрес<input name="address" maxlength="180" value="${esc(n.address)}" autocomplete="off" placeholder="Улица и номер"></label>
      <label class="field">Кадастровый номер участка<input name="cad" maxlength="45" value="${esc(n.cad)}" placeholder="Если известен"></label>
      <div class="netCols">${net('gas','Газ')}${net('water','Вода')}</div>
      <label class="field">Описание и заметки<textarea name="note" rows="4" maxlength="2800" placeholder="Рельеф, грунт, коммуникации и другие детали">${esc(n.note)}</textarea></label>
      <p class="hint">Сведения продавца требуют проверки. Введённое сохраняется только в текущем браузере.</p>
      <p id="avWarn" role="alert" class="warn"></p>
      <button class="primary" type="submit">Сохранить</button>
      ${offer?.local||notes.has(id)?`<button type="button" id="avRemove" class="ghost">${offer.local?'Удалить эту ссылку':'Очистить мои дополнения'}</button>`:''}
      </form>`,'avDialog');
    const form=el('avForm'),f=form.elements,warn=el('avWarn');
    const bad=msg=>{warn.textContent=msg;warn.scrollIntoView({block:'nearest'})};
    if(offer){
       const preview=el('avPreview');
       const apply=text=>{
           if(!form.isConnected)return;
           try{
              const result=reader.details(text,offer);
              let count=0;
              for(const [name,value] of [['price',result.price],['address',result.addr],['cad',result.cad],['note',result.desc]]){
                  if(value&&!f[name].value){f[name].value=value;count++}
              }
              preview.textContent=count?'Заполнено полей · '+count+'. Проверьте их и нажмите «Сохранить».':'Пустых полей с подходящими данными нет.';
           }catch(error){preview.textContent=error.message}
       };
       el('avFill').onclick=()=>apply(el('avCopy').value);
       el('avFile').onchange=async e=>{
          const file=e.target.files?.[0];
          if(!file)return;
          if(file.size>20000000){preview.textContent='Файл больше 20 МБ.';return}
          try{apply(await file.text())}catch{preview.textContent='Этот файл не удалось прочитать.'}
       };
    }
    if(!offer)f.share.oninput=()=>{
       const found=reader.read(f.share.value);
       warn.textContent=found?'':'Вставьте одну ссылку на дом или участок на Авито.';
       if(!found)return;
       f.land.value=found.area||'';
       f.house.disabled=!found.home;
       f.house.required=found.home;
       f.house.value=found.house||'';
       f.purpose.value=found.purpose;
       f.price.value=found.price||'';
       if(entries.has(found.id))bad('Ссылка уже есть. Изменить сведения можно в её карточке.');
    };
    if(el('avRemove'))el('avRemove').onclick=()=>{
       if(!confirm(offer.local?'Удалить ссылку и ваши заметки к ней?':'Удалить ваши дополнения? Исходная ссылка останется.'))return;
       if(offer.local)entries.delete(id);
       notes.delete(id);save();modal.close();pick='all';render();
    };
    form.onsubmit=e=>{
       e.preventDefault();
       const obj=offer||reader.read(f.share.value);
       if(!obj)return bad('Нужна ссылка на дом или участок на Авито.');
       if(!offer&&entries.has(obj.id))return bad('Это объявление уже добавлено.');
       if(!offer&&entries.size>=300)return bad('В подборке уже 300 ссылок.');
       const area=offer?obj.area:reader.number(f.land.value);
       const house=offer?obj.house:obj.home?reader.number(f.house.value):0;
       if(!isValid(area)||obj.home&&!isValid(house))return bad('Проверьте площадь земли и дома.');
       const cad=window.landCheck.cadOf(f.cad.value);
       if(f.cad.value.trim()&&!cad)return bad('Проверьте полный кадастровый номер участка.');
       const price=reader.number(f.price.value);
       if(f.price.value.trim()&&(!Number.isSafeInteger(price)||price<1))return bad('Укажите цену в целых рублях.');
       add({url:obj.url,area,house,purpose:offer?obj.purpose:f.purpose.value,price,cad,address:f.address.value,
          note:f.note.value,gas:f.gas.value,water:f.water.value},true);
       save();modal.close();
       if(!offer)pick='all';
       render();
       root.querySelector('[data-offer="'+obj.id+'"]')?.scrollIntoView({block:'nearest'});
    };
 }
 root.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-av-add'))edit();
    if(b.dataset.editOffer)edit(b.dataset.editOffer);
    if(b.dataset.avFilter){pick=b.dataset.avFilter;render();el('avitoPage').scrollTop=0}
 });
 access();
 return {render};
};
