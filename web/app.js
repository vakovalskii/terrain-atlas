'use strict';
(()=>{

 const $=id=>document.getElementById(id), $$=q=>Array.from(document.querySelectorAll(q));
 const db=window.LAND, cards=db.cards, byId=new Map(cards.flatMap(r=>[r.id,...(r.copies||[])].map(i=>[Number(i),r])));
 const money=x=>x.toLocaleString('ru-RU')+' ₽', fmt=(n,d=2)=>n.toLocaleString('ru-RU',{maximumFractionDigits:d}), area=a=>fmt(a)+' сот.', unit=r=>money(r.unit)+'/сот.';
 const pricePin=n=>fmt(n/1e6,n%100000===0?1:2)+' млн', dist=d=>!d?'Уточнить адрес':d<1000?Math.round(d)+' м':fmt(d/1000,2)+' км', cost=r=>fmt(r.price/1e6+12)+' млн ₽';
 const addr=r=>r.address;
 const esc=s=>String(s??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
 const ico=n=>`<svg aria-hidden="true" class="ico ${n}"><use href="icons.svg#${n}"></use></svg>`;
 const link=(u,label,cls='')=>`<a class="${cls}" href="${esc(u)}" target="_blank" rel="noreferrer noopener">${label}</a>`;
 const official='https://nspd.gov.ru/map', gpzu='https://www.consultant.ru/document/cons_doc_LAW_51040/fb76ce1fdb5356574b298a9dcdafcfc8fc6c937b/';
 const pointLink=(p,z=18)=>`https://yandex.ru/maps/?ll=${p.join(',')}&pt=${p.join(',')},pm2rdm&z=${z}&l=sat`;
 const words=(n,a,b,c)=>n+' '+(n%100>=11&&n%100<15?c:n%10===1?a:[2,3,4].includes(n%10)?b:c);
 const countN=n=>words(n,'объявление','объявления','объявлений'),countR=n=>words(n,'карточка','карточки','карточек');
 const stamp=(date,withTime=false)=>new Date(date).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'short',...(withTime?{hour:'2-digit',minute:'2-digit'}:{year:'numeric'})}).replace(' г.','').replace(' г.','');
 const normalize=s=>String(s).toLowerCase().replace(/ё/g,'е').replace(/[^а-яa-z0-9]/gi,'');
 const mobile=()=>matchMedia('(max-width: 820px)').matches;
 const rated={visit:'К осмотру',ask:'Уточнить',special:'Особые условия',other:'Проверить ВРИ'};
 const badge=r=>`<span class="tag ${r.stage}">${rated[r.stage]}</span>`;
 const how={demo:'Демонстрационная точка. Объект и условия вымышлены.',estimate:'Это предположительное место по материалам продавца. Границы не подтверждены.',address:'В объявлении указан адрес с номером.',area:'Приблизительная метка улицы, района или посёлка.',city:'В адресе указан только город. Точное место нужно уточнить.',mismatch:'Адрес в описании отличается от метки на карте.'};
 const altNames={};
 function load(key,fallback){
    try{return JSON.parse(localStorage.getItem('atlas-demo.v1.'+key))??fallback}catch{return fallback}
 }
 function store(key,value){
    try{localStorage.setItem('atlas-demo.v1.'+key,JSON.stringify(value));return true}catch{return false}
 }
 function registerMore(list){
    for(const r of list){
       const ids=[r.id,...r.copies||[]];
       if(ids.some(i=>byId.has(i)))continue;
       cards.push(r);for(const id of ids)byId.set(id,r);
       db.total+=ids.length;
    }
 }
 const historySnapshot=cards.length;
 registerMore(window.landImport?.restore(load('added',[]),db)||[]);
 let pending=null;
 function fileDialog(){
    pending=null;
    dialog('Сверка с ЦИАН',`<div class="textBlock">
       <p>Выберите сохранённые страницы ЦИАН. В импорт попадут участки любой площади в радиусе ${dist(db.radiusM)}. Фильтры можно применить после импорта.</p>
       <label id="localDrop" class="drop">${ico('file-text')}<b>Выберите HTML или перетащите сюда</b><span>Файлы обрабатываются только в браузере</span><input type="file" id="pickHTML" accept=".html,.htm,text/html" multiple></label>
       <div id="fileResult" role="status"></div>
       <p class="hint">В Safari используйте «Сохранить как» и формат «Исходный код страницы». Чужие скрипты, учётные данные и файлы cookie из страницы не используются. Если страница содержит только часть выдачи, уже известные участки остаются в списке.</p>
       <div class="chips"><button class="textLink" data-action="info">О карте</button></div></div>`);
    const area=$('localDrop');
    $('pickHTML').onchange=e=>readFiles(e.target.files);
    area.ondragover=e=>{e.preventDefault();area.classList.add('over')};
    area.ondragleave=()=>area.classList.remove('over');
    area.ondrop=e=>{e.preventDefault();area.classList.remove('over');return readFiles(e.dataTransfer.files)};
 }
 async function readFiles(files){
    const host=$('fileResult'),pages=[],errors=[];
    if(!host||!files.length)return;
    if(files.length>12){host.textContent='Выберите до 12 страниц за раз.';return}
    const ticket={};pending=ticket;
    host.textContent='Сверяю участки…';
    for(const f of files){
       try{
          if(f.size>25000000)throw Error('Файл больше 25 МБ.');
          pages.push(window.landImport.readPage(await f.text()));
       }catch(err){errors.push(f.name+' — '+err.message)}
    }
    if(!host.isConnected||pending!==ticket)return;
    const report=window.landImport.compare(pages,db);
    pending=report;
    const results=report.fresh.map(r=>`<p><b>${esc(r.address)}</b><br>${area(r.area)} · ${money(r.price)} · ${r.dist?dist(r.dist):'Нет точного адреса'}</p>`).join('');
    const edits=report.changes.map(v=>`<p><b>${esc(addr(byId.get(v.id)))}</b><br>В базе ${money(v.old)}, в файле ${money(v.price)}.</p>`).join('');
    const groups=report.groups.map(v=>`<p>В группе «${esc(addr(byId.get(v.id)))}» есть новые номера ${v.extra.join(', ')}. Это может быть ещё одно предложение по тому же участку.</p>`).join('');
    host.innerHTML=errors.map(t=>'<p class="warn">'+esc(t)+'</p>').join('')+(pages.length?`
       <h3>Новых карточек · ${report.fresh.length}</h3>
       <p class="hint">В файлах ${countN(report.total)} по условиям поиска. Уже учтено ${countR(report.existing)}. Пропущено повторов — ${report.repeat}, вне условий или с неполными данными — ${report.skip}.</p>
       ${results}${edits}${groups}
       ${report.fresh.length?'<button class="primary" data-action="addFile">Добавить новые на карту</button>':''}
       <p class="hint">Новыми считаются номера, которых ещё нет в подборке. Дата появления в файле может отличаться от даты публикации. Цены старых карточек сохраняются.</p>`:'');
 }
 function addSelectedFile(){
    if(!pending?.fresh?.length)return;
    const additions=pending.fresh.map(r=>({...r,found:new Date().toISOString()}));
    registerMore(additions);pending=null;
    const kept=store('added',cards.slice(historySnapshot));
    modal.close();from='';setPage('map');full(false);back();filter={...initial(),fresh:true};refresh(true);
    if(mobile())showList(true);
    toast(kept?'Добавлено на карту · '+additions.length:'Чтобы сохранить подборку, разрешите локальное хранилище браузера. Новые видны в этой вкладке.',4600);
 }

 const saved=new Set(load('saved',[]).filter(i=>byId.has(i)));
 const memos=load('notes',{}), visits=load('visits',{});
 const initial=()=>({q:'',kind:'all',only:false,landRule:'',gasRule:'',waterRule:'',stage:'all',min:0,max:0,cap:0,sort:'best',desc:false,purpose:'',fresh:false,flatDry:false,gasNear:false});
 let filter=initial(),view='map',current=null,visible=cards.slice(),timer,atlas,from='',clipboard='',originRow,notBefore=0;
 const pane=$('mapPage'), modal=$('modal');
 const toast=(msg,ms=3500)=>{clearTimeout(timer);$('toast').textContent=msg;$('toast').hidden=false;timer=setTimeout(()=>$('toast').hidden=true,ms)};
 const checks=window.landPanel({db,load,store,esc,dialog,link,toast,changed:r=>{
   refresh();
   if(current?.id===r.id){
      if(visible.includes(r))detail(r,true);
      else back();
   }
 }});
 const places=window.landPlaces({db,load,store,esc,ico,dialog,link,toast,locate:point=>atlas.focus({point:[point[1],point[0]]})});
 const cadastre=window.cadastreView({db,checks,esc,ico,link,dialog});
 const outlines=window.parcelLayers({db,checks,dialog,esc,link,toast,
    position:()=>atlas.position(),enable:()=>{if(!filter.cadastre)setCadastre('all');expandSheet(false)}});
 const sellerQuestions=r=>[r.check,outlines.seller].filter(Boolean).join(' ');
 const buildCompact=window.landCompare?.({sellerQuestions,byId,addr,area,heart:r=>heart(r),thumb,money,unit,dist,esc,checks,badge,sourceButton,cost:r=>cost(r),dialog,icon:ico,changeSort,toast,empty});
 const inbox=window.landInbox?.({db,checks,esc,addr,money,area,fmt,unit,cost,dist,toast,dialog,modal,link,icon:ico,byId,load,store,sourceButton,fitsArea,areaRange});
 function fitsHome(r){
   const s=checks.state(r);
   return r.purpose==='ИЖС'&&!r.usageConflict&&!s.mismatch&&s.land.state!=='stop';
 }
 const gasAt=r=>{
   const gas=checks.state(r).gas;
   return gas.document||r.imported?gas.available:!!r.gasNear&&gas.available;
 };
 const nearCenter=r=>Number.isFinite(r.dist)&&r.dist<=2000;
 function fitsArea(value){return value>=filter.min&&(!filter.max||value<=filter.max)}
 function areaRange(){
    return [filter.min?'от '+fmt(filter.min):'',filter.max?'до '+fmt(filter.max):''].filter(Boolean).join(' ');
 }
 function screenFilters(){
    checks.quick(filter,values=>cards.filter(r=>matched(r,false,values)).length,values=>{
       filter={...filter,...values};modal.close();refresh(true);
       if(mobile()&&view==='map')showList(true);
    });
 }
 const fav=id=>saved.has(id);
 const heart=r=>`<button class="love" type="button" data-like="${r.id}" aria-pressed="${fav(r.id)}" aria-label="${fav(r.id)?'Удалить из избранного':'В избранное'} · ${esc(addr(r))}" title="${fav(r.id)?'Удалить из избранного':'В избранное'}">${ico('heart')}</button>`;
 const totalOf=rows=>rows.reduce((n,r)=>n+1+(r.copies?.length||0),0);
 function toggleSaved(id){
    if(saved.has(id))saved.delete(id);else saved.add(id);
    if(!store('saved',[...saved]))toast('Избранное доступно только в открытой вкладке.');
    if(filter.only&&!fav(id)&&current?.id===id)back();
    refresh();if(current)detail(current,true);
 }
 function matched(r,skipKind=false,screen=filter,ignoreCad=false){
    if(!ignoreCad&&!cadastre.accepts(r,filter.cadastre))return false;
    if(!checks.match(r,screen))return false;
    if(filter.only&&!fav(r.id)||filter.fresh&&!r.found||filter.stage!=='all'&&r.stage!==filter.stage)return false;
    if(filter.flatDry&&!r.flatDry||filter.gasNear&&!gasAt(r))return false;
    if(!skipKind&&(filter.kind==='target'&&!nearCenter(r)||filter.kind==='home'&&!fitsHome(r)))return false;
    if(filter.purpose&&(filter.purpose!==(r.purpose||'unknown')||filter.purpose==='ИЖС'&&r.usageConflict))return false;
    if(filter.cap&&r.price>filter.cap*1e6||!fitsArea(r.area))return false;
    const q=normalize(filter.q);
    return !q||[r.address,r.id,...(r.copies||[]),checks.state(r).cad,checks.state(r).vri,checks.state(r).category,checks.state(r).zone,r.info,r.gas,r.review?.title||'',r.near?.stationName||''].some(t=>normalize(t).includes(q));
 }
 const stageOrder={visit:0,ask:1,special:2,other:3};
 const key=(r,k)=>({address:addr(r),purpose:r.purpose||'я',stage:stageOrder[r.stage],date:r.date||r.groupDate||'',recent:r.date||r.groupDate||'',alt:r.alt,station:r.near?.station,shop:r.near?.shop,school:r.near?.school,bus:r.near?.bus,dist:r.dist,price:r.price,area:r.area,unit:r.unit,total:r.price})[k];
 function sortRows(a,b){
    if(filter.cadastre==='all'&&filter.sort==='best'){
       const diff=Number(!!cadastre.number(b))-Number(!!cadastre.number(a));
       if(diff)return diff;
    }
    if(filter.sort==='best')return Number(!!b.found)-Number(!!a.found)||Number(!!nearCenter(b))-Number(!!nearCenter(a))||(a.order||1000)-(b.order||1000)||stageOrder[a.stage]-stageOrder[b.stage];
    const x=key(a,filter.sort),y=key(b,filter.sort);
    if(x==null||y==null)return Number(x==null)-Number(y==null);
    let dir=filter.desc?-1:1;
    return (typeof x==='string'?x.localeCompare(y,'ru'):x-y)*dir;
 }
 function row(r){
    return `<article class="row" data-item="${r.id}">
       <button class="openRow" data-open="${r.id}" aria-label="${esc(addr(r))}, ${area(r.area)}, ${money(r.price)}">
       ${thumb(r)}
       <span class="rowText"><span class="price">${money(r.price)}</span>
       <span class="props">${area(r.area)}<em>·</em>${esc(r.purpose||'ВРИ не указан')}</span>
       <span class="address">${esc(addr(r))}</span>${filter.cadastre?cadastre.row(r):checks.rowHint(r)}
       <span class="meta">${r.found?'<span class="tag new">Новое</span>':badge(r)}<span>${ico('map-pin')}${r.dist?dist(r.dist):'Нет адреса'}</span>${r.copies?`<span>${ico('layers')}${1+r.copies.length}</span>`:''}</span></span>
       </button>${heart(r)}</article>`;
 }
 function empty(){return `<div class="empty"><h3>${filter.only&&!saved.size?'Пока ничего не сохранено':'Подходящих участков нет'}</h3><p>${filter.only&&!saved.size?'Нажмите на сердечко в предложении, чтобы вернуться к нему и сравнить с другими.':'Измените условия поиска или покажите всю подборку.'}</p><button class="secondary" data-action="reset">Все участки</button></div>`}
 function refresh(reset=false){
    const any=cards.filter(r=>matched(r,true));
    visible=any.filter(r=>matched(r)).sort(sortRows);
    if(!filter.cadastre)places.cancel();
    outlines.toggle(!!filter.cadastre);
    cadastre.update(filter.cadastre,filter.cadastre?cards.filter(r=>matched(r,false,filter,true)):[]);
    const nums={all:any.length,home:any.filter(fitsHome).length,target:any.filter(nearCenter).length};
    const chips={all:'Все',home:'ИЖС',target:'До 2 км'};
    $$('.controls .tabs').forEach(e=>e.innerHTML=Object.entries(chips).map(([key,name])=>`<button type="button" data-kind="${key}" aria-pressed="${filter.kind===key}">${name} <small>${nums[key]}</small></button>`).join(''));
    $$('.query input').forEach(q=>{if(q.value!==filter.q)q.value=filter.q});
    const activeScreen=checks.active(filter);
    $('checkShortcut').setAttribute('aria-pressed',String(activeScreen));
    $('checkShortcut').lastElementChild.textContent=activeScreen?'В отборе · '+visible.length:'ВРИ · Газ · Вода';
    const set=activeScreen||filter.min||filter.max||filter.cap||filter.fresh||filter.flatDry||filter.gasNear||filter.purpose||filter.stage!=='all';
    $$('.filterBtn').forEach(b=>b.classList.toggle('set',!!set));
    $('stage').value=filter.stage;
    if(Array.from($('sort').options).some(o=>o.value===filter.sort))$('sort').value=filter.sort;
    else $('sort').value='best';
    const count=totalOf(visible);
    $('matchCount').textContent=cards.filter(nearCenter).length;
    $('criteria').setAttribute('aria-pressed',String(filter.kind==='target'));
    $('conditionLine').hidden=filter.kind!=='target';
    $('found').textContent=filter.cadastre?countR(visible.length):filter.only?'Избранное · '+visible.length:countN(count);
    $('mobileCount').textContent='Список · '+visible.length;
    $('nSaved').textContent=saved.size;
    $$('[data-action=saved],[data-action=only]').forEach(b=>b.setAttribute('aria-pressed',String(filter.only)));
    const list=$('rows'),pos=list.scrollTop;
    list.innerHTML=visible.length?visible.map(row).join('')+`<div class="listFoot">${countR(visible.length)} · ${countN(count)}. Учебные цены и характеристики. Расстояния до центра по прямой.<button data-action="method">Как отбирали участки</button></div>`:empty();
    list.scrollTop=reset?0:pos;
    if(view==='compare')renderTable();
    if(view==='avito')inbox?.render();
    if(reset){
       const table=document.querySelector('.tableWrap');
       if(table)table.scrollTop=0;
    }
    atlas?.choose(visible,current);
 }
 function highlight(ids){$$('#rows .row.hot').forEach(x=>x.classList.remove('hot'));for(const id of ids)document.querySelector('#rows [data-item="'+id+'"]')?.classList.add('hot')}
 function changeSort(k,desc=['recent','area','date'].includes(k)){filter.sort=k;filter.desc=desc;refresh(true)}
 function setPage(v){
    // Map-only filters should not narrow the comparison or inbox.
    if(v!=='map'&&filter.cadastre){delete filter.cadastre;refresh(true)}
    places.cancel();
    const prev=view;view=v;
    document.body.dataset.page=v;
    for(const name of ['map','compare','agents','avito'])$(name+'Page').hidden=v!==name;
    $$('#nav button[data-page]').forEach(z=>{if(z.dataset.page===v)z.setAttribute('aria-current','page');else z.removeAttribute('aria-current')});
    if(v==='compare')renderTable();
    if(v==='map'&&prev!==v)requestAnimationFrame(()=>atlas.resize());
    if(v==='agents')$('agentsPage').scrollTop=0;
    if(v==='avito')inbox?.render();
 }
 function changeHash(h,replace=false){
    if(location.hash===h||!h&&!location.hash)return;
    try{history[replace?'replaceState':'pushState']({},'',location.pathname+location.search+h)}catch{}
 }
 function full(toggle){
    pane.classList.toggle('full',toggle);
    $('full').innerHTML=ico(toggle?'minimize':'maximize');
    $('full').title=toggle?'Показать список':'Карта на весь экран';
    $('full').setAttribute('aria-label',$('full').title);
    atlas?.resize();
 }
 function showList(yes){
    pane.classList.toggle('listUp',yes);$('closeList').hidden=!yes;
 }
 function showPage(v){
    if(v==='map'&&view==='map'){from='';full(false);back();return}
    if(v==='map'&&current){changeHash('#'+current.id);setPage(v);return}
    changeHash(v==='map'?'':'#'+v);setPage(v);
 }
 function back(fit=true,historyMode=true){
    const cameFrom=view==='map'&&current?from:'';
    const previous=['compare','avito'].includes(cameFrom)?cameFrom:'';
    pane.classList.remove('sheetUp');
    current=null;from='';pane.classList.remove('detail');$('details').hidden=true;$('listPane').hidden=false;$('return').hidden=true;
    atlas.choose(visible,null);showList(false);
    if(historyMode)changeHash(previous?'#'+previous:cadastre.hash(filter.cadastre),true);
    if(fit)atlas.fit();
    if(previous)setPage(previous);
    else if(cameFrom==='list'&&mobile())showList(true);
    else if(originRow&&originRow.isConnected)originRow.focus({preventScroll:true});
    originRow=null;
 }
 function reset(){
   from='';filter=initial();setPage('map');full(false);back();refresh(true);
 }
 function openItem(r,linkIt=true){
    if(!r)return;
    if(modal.open)modal.close();
    if(view==='compare'||view==='avito')from=view;
    else if(!current)from=mobile()&&pane.classList.contains('listUp')?'list':'map';
    pane.classList.remove('sheetUp');
    if(!current)originRow=document.activeElement;
    if(!visible.includes(r)){filter=initial();refresh(true)}
    current=r;setPage('map');full(false);showList(false);
    $('listPane').hidden=true;$('details').hidden=false;pane.classList.add('detail');
    if(linkIt)changeHash(cadastre.hash(filter.cadastre,r));
    detail(r);
    atlas.resize();atlas.choose(visible,r,true);
 }


 function detailsList(d){return `<dl>${Object.entries(d).map(([a,b])=>`<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>`}
 const fold=(head,content,open=false)=>`<details ${open?'open':''}><summary>${head}${ico('chevron-down')}</summary><div class="fold">${content}</div></details>`;
 const slidePos=new Map();
 const slideAt=r=>slidePos.get(r.id)??(r.review?.frames?.[0]||1)-1;
 const localPhoto=src=>src?.startsWith('previews/')||src?.startsWith('data:');
 function thumb(r){
    const src=r.photos?.[slideAt(r)];
    if(r.imported)return `<span class="thumb added" aria-hidden="true">${ico('map-pin')}</span>`;
    if(!src||!localPhoto(src))return `<span class="thumb ${!r.dist?'approx':''}" aria-hidden="true" style="background-image:url('previews/${r.id}.svg')">${ico('map-pin')}</span>`;
    return `<span class="thumb hasPhoto" aria-hidden="true"><img loading="lazy" src="${esc(src)}" alt=""><small>${ico('images')}${r.photos.length}</small></span>`;
 }
 function showProfile(r){
    dialog('Профиль высот',`<div class="textBlock profilePanel">
       <div class="profileHead"><h3>${esc(addr(r))}</h3><div class="tabs">
         <button id="profileEW" aria-pressed="true">Запад → восток</button>
         <button id="profileNS" aria-pressed="false">Север → юг</button>
       </div></div>
       <div id="profileChart" aria-live="polite">Загружаю высоты…</div>
       <div class="profileMeasure"><span id="profileWhere">Метка</span><strong id="profileValue"></strong></div>
       <input type="range" min="0" max="40" step="1" value="20" id="profileCursor" aria-label="Положение на профиле через каждые 25 м">
       <p class="hint">От метки по 500 м в каждую сторону. На графике по горизонтали отложено расстояние, по вертикали — высота поверхности над уровнем моря. Высоты включают постройки и кроны деревьев. Исходный шаг около 30 м.</p>
       <p class="hint">${esc(how[r.accuracy])} Для оценки уклона самого участка нужна съёмка на месте.</p>
    </div>`,'sectionDialog');
    const ew=$('profileEW'),ns=$('profileNS'),chart=$('profileChart'),cursor=$('profileCursor');
    let last=0;
    async function plot(axis){
       const seq=++last;
       const horiz=axis==='ew';
       ew.setAttribute('aria-pressed',String(horiz));ns.setAttribute('aria-pressed',String(!horiz));
       let heights;
       try{heights=await atlas.profileAt(r.point,axis)}catch{
         if(chart.isConnected){chart.textContent='Не удалось загрузить модель поверхности для этой точки.';cursor.hidden=true}
         return;
       }
       if(seq!==last||!chart.isConnected)return;
       const low=Math.min(...heights),high=Math.max(...heights),bottom=Math.floor((low-1)/5)*5,top=Math.ceil((high+1)/5)*5;
       const a=horiz?'Запад':'Север',b=horiz?'Восток':'Юг';
       const X=j=>48+500*j/40,Y=v=>Math.round((200-160*(v-bottom)/(top-bottom))*10)/10;
       const curve=heights.map((v,j)=>(j?'L':'M')+X(j)+' '+Y(v)).join(' ');
       chart.innerHTML=`<svg viewBox="0 0 570 244" role="img" aria-label="${a} — ${b}. У метки ${heights[20]} м, минимум ${low} м, максимум ${high} м.">
       ${[top,(bottom+top)/2,bottom].map(t=>`<path d="M48 ${Y(t)} H548" stroke="#cbd9d6" stroke-dasharray="3 3"/><text x="42" y="${Y(t)+5}" text-anchor="end">${fmt(t)}</text>`).join('')}
       <path d="${curve} L548 200 H48Z" fill="#c4eadf" fill-opacity=".75"/>
       <path d="${curve}" stroke="#08634c" stroke-width="3" fill="none" stroke-linejoin="round"/>
       <path d="M298 17V200" stroke="#748f85" stroke-width="1.5" stroke-dasharray="5 5"/>
       <text x="48" y="228">${a}</text><text x="298" y="228" text-anchor="middle">Метка</text><text x="548" y="228" text-anchor="end">${b}</text>
       <path id="profileBar" stroke="#d65725" stroke-width="1.7"/><circle id="profileDot" r="6.5" fill="#d65725" stroke="white" stroke-width="2.5"/>
       </svg>`;
       cursor.hidden=false;cursor.value='20';
       const update=()=>{
          const j=Number(cursor.value),v=heights[j],d=(j-20)*25;
          const pos=d===0?'У метки':Math.abs(d)+' м '+(horiz?(d>0?'к востоку':'к западу'):(d>0?'к югу':'к северу'));
          const delta=v-heights[20];
          const note=delta===0?(d?' · как у метки':''):' · '+(delta>0?'+':'−')+Math.abs(delta)+' м';
          $('profileWhere').textContent=pos;$('profileValue').textContent='≈ '+v+' м'+note;
          cursor.setAttribute('aria-valuetext',pos+', около '+v+' м');
          $('profileDot').setAttribute('cx',X(j));$('profileDot').setAttribute('cy',Y(v));
          $('profileBar').setAttribute('d','M'+X(j)+' 200V'+Y(v));
       };
       const graph=chart.querySelector('svg');
       graph.onclick=e=>{
          const rect=graph.getBoundingClientRect();
          cursor.value=String(Math.max(0,Math.min(40,Math.round(((e.clientX-rect.left)/rect.width*570-48)/12.5))));
          update();
       };
       cursor.oninput=update;update();
    }
    ew.onclick=()=>plot('ew');ns.onclick=()=>plot('ns');plot('ew');
 }

 function marks(r){
    return `<div class="matchBadges">${r.flatDry?'<span>'+ico('droplet')+'Ровный и сухой</span>':''}<span class="${r.gasNear?'':'maybe'}">${ico('flame')}Газ · ${esc(r.gas.toLowerCase())}</span>${r.alt!=null?`<button data-action="height">${ico('mountain')}≈ ${r.alt} м</button>`:''}</div>`;
 }
 function gallery(r,big=false){
    if(!r.photos?.length)return '';
    const j=slideAt(r),src=r.photos[j];
    return `<section class="gallery ${big?'zoomed':''}" data-gallery="${r.id}" aria-label="Материалы участка">
      <div class="frame">
       <button class="frameOpen" data-action="${big?'enlarge':'zoomPic'}" aria-label="${big?'Изменить масштаб фотографии':'Посмотреть фотографию крупно'}">
        <img class="frameImage" alt="${esc(addr(r))}, фото ${j+1}" referrerpolicy="no-referrer" src="${esc(src)}">
        <span class="failed" hidden>Этот кадр недоступен. Перейдите к соседнему снимку.</span>
       </button>
       ${r.photos.length>1?`<button class="movePic prev" data-step="-1" aria-label="Предыдущее фото">${ico('chevron-left')}</button><button class="movePic next" data-step="1" aria-label="Следующее фото">${ico('chevron-right')}</button>`:''}
       <span class="numberPic" aria-live="polite">${j+1} / ${r.photos.length}</span>
       <button class="expandPic" data-action="${big?'enlarge':'zoomPic'}" aria-label="${big?'Приблизить снимок':'Развернуть галерею'}">${ico('expand')}</button>
      </div>
      ${big?`<div class="roll">${r.photos.map((u,k)=>`<button data-pic="${k}" aria-pressed="${j===k}" aria-label="Фото ${k+1}">${localPhoto(u)?`<img alt="" loading="lazy" src="${esc(u)}">`:'<span>'+ico('image')+'</span>'}<b>${k+1}</b></button>`).join('')}</div>`:''}
    </section>`;
 }
 function photoReview(r){
    const v=r.review;
    if(!v)return '';
    return `<div class="review${r.warning?' waterAlert':''}"><div class="reviewLabel">Просмотрено ${v.frames.length} из ${r.demo?'Профиль':r.photos.length+' фото'}</div><h3>${esc(v.title)}</h3><p>${esc(v.visible)}</p>
    <div class="frameLinks"><span>Кадры</span>${(v.key||v.frames).map(n=>`<button data-frame="${n-1}" title="Показать кадр ${n}">${n}</button>`).join('')}</div>
    <p class="verifyThis">${esc(v.check)}</p>
    </div>`;
 }
 function locationPicker(r){
    if(!r.places)return '';
    return `<div class="twoPlaces"><strong>Расхождение меток · ${r.gap} м</strong>
      <div class="togglePlaces"><button data-place="1" aria-pressed="${r.placeChoice===1}">По описанию</button><button data-place="0" aria-pressed="${r.placeChoice===0}">По карте</button></div></div>`;
 }
 function chooseLocation(r,idx){
    if(!r?.places?.[idx])return;
    Object.assign(r,r.places[idx]);r.placeChoice=idx;
    const y=$('details').querySelector('.scroll')?.scrollTop||0;
    refresh();detail(r,true);atlas.choose(visible,r,true);
    const sc=$('details').querySelector('.scroll');if(sc)sc.scrollTop=y;
 }
 const activeSource=r=>r&&byId.get(+location.hash.slice(1))===r?+location.hash.slice(1):r?.id;
 function sourceURL(r,id=r?.id){
    // Only offer numbers belonging to this card can produce an outgoing link.
    if(!r||r.demo||!Number.isSafeInteger(id)||id<1000000||id>999999999999||
       ![r.id,...(r.copies||[])].includes(id))return '';
    return 'https://www.cian.ru/sale/suburban/'+id+'/';
 }
 const outgoing='<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 18 6M7 6h11v11"/></svg>';
 function sourceButton(r,id=r.id,label='На ЦИАН',css='sourceButton'){
    const url=sourceURL(r,id);
    if(!url)return '';
    return `<a class="${css}" href="${url}" target="_blank" rel="noopener noreferrer" aria-label="Читать на ЦИАН · № ${id}" title="Открыть на ЦИАН · № ${id}">${esc(label)}${outgoing}</a>`;
 }
 function listingText(r){
    if(!r.text)return '';
    return `<div class="sourceText"><p class="hint">${r.demo?'Демо':'ЦИАН'} · № ${r.sourceId} · ${area(r.sourceArea)}${r.geoFrom?' · из группы объявлений':''}</p><p class="original">${esc(r.text)}</p></div>`;
 }
 function readOffer(r){
    dialog(addr(r),`<div class="originalTop"><span>${money(r.price)} · ${area(r.sourceArea||r.area)} · ${esc(r.purpose||'Назначение не указано')}</span>${sourceButton(r,r.sourceId,'Читать на ЦИАН')}</div>${gallery(r)}${marks(r)}${listingText(r)}${photoReview(r)}`,'readDialog');
 }
 function zoomPic(r){
    dialog(addr(r),gallery(r,true)+`<div class="photoMeta"><span>${money(r.price)} · ${area(r.area)} · ${r.demo?'Демо':'ЦИАН'} № ${r.sourceId}</span>${sourceButton(r,r.sourceId,'На ЦИАН','sourceTextLink')}<button data-action="read" data-id="${r.id}" class="textLink">${r.demo?'Описание':'Текст объявления'}</button></div>`,'imageDialog galleryDialog');
    modal.querySelector('.roll [aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'center'});
 }
 function showFrame(r,index){
    if(!r?.photos?.length)return;
    const j=(index+r.photos.length)%r.photos.length;
    slidePos.set(r.id,j);
    $$('.gallery[data-gallery="'+r.id+'"]').forEach(el=>{
       el.classList.remove('detailZoom');
       const im=el.querySelector('.frameImage');
       im.hidden=false;el.querySelector('.failed').hidden=true;
       im.alt=addr(r)+', фото '+(j+1);
       im.src=r.photos[j];
       el.querySelector('.numberPic').textContent=(j+1)+' / '+r.photos.length;
       el.querySelectorAll('[data-pic]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.pic===j)));
       el.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'center'});
    });
 }
 document.addEventListener('error',e=>{
    if(e.target.matches?.('.frameImage')){
       e.target.hidden=true;
       const msg=e.target.parentElement.querySelector('.failed');
       if(msg){msg.hidden=false;msg.textContent=navigator.onLine?'Фото не загрузилось. Можно перейти к соседнему кадру.':'Этот снимок требует подключения к интернету.'}
    }
 },true);
 let drag;
 document.addEventListener('touchcancel',()=>{drag=null},{passive:true});
 document.addEventListener('touchstart',e=>{
    const g=e.target.closest?.('.gallery:not(.detailZoom) .frame');
    if(!g||e.touches.length!==1){drag=null;return}
    drag={r:byId.get(+g.closest('.gallery').dataset.gallery),x:e.touches[0].clientX,y:e.touches[0].clientY};
 },{passive:true});
 document.addEventListener('touchend',e=>{
    if(!drag||e.touches.length||!e.changedTouches.length){drag=null;return}
    const dx=e.changedTouches[0].clientX-drag.x,dy=e.changedTouches[0].clientY-drag.y;
    if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.4)showFrame(drag.r,slideAt(drag.r)+(dx<0?1:-1));
    drag=null;
 },{passive:true});
 document.addEventListener('keydown',e=>{
    if(e.target.matches?.('input,select,textarea')||!['ArrowLeft','ArrowRight'].includes(e.key))return;
    const g=modal.open?modal.querySelector('.gallery'):view==='map'&&current&&e.target.closest?.('#details')?.querySelector('.gallery');
    if(!g)return;
    const r=byId.get(+g.dataset.gallery);
    e.preventDefault();showFrame(r,slideAt(r)+(e.key==='ArrowLeft'?-1:1));
 });
 function panorama(){
    if(!navigator.onLine){if(modal.open)modal.close();toast('Панорамы улиц загружаются через интернет.');return}
    const street=current?.pano, fallback=current?[...current.point].reverse():atlas.position().map(n=>Number(n.toFixed(6)));
    const p=street?.pt||fallback;
    const params=new URLSearchParams({ll:p.join(','),'panorama[point]':p.join(','),'panorama[direction]':(street?.angle||0)+',5','panorama[span]':'110,70',z:'17',lang:'ru_RU'});
    const src='https://yandex.ru/map-widget/v1/?'+params;
    const hint=street?`${esc(street.name)} · около ${Math.max(5,Math.round(street.distance/5)*5)} м от метки. Направление задано в сторону участка.`:'Поиск ближайшего снимка к текущей точке карты.';
    dialog('Street View · '+(current?addr(current):'Дубровицы'),`<div class="photo"><iframe src="${esc(src)}" title="Панорамы Яндекс Карт" referrerpolicy="no-referrer" allowfullscreen></iframe></div>
     <div class="photoCaption"><div><b>${hint}</b><p class="hint">Панорама может быть снята с другой улицы или отсутствовать. Проверьте ракурс по воротам и соседним домам.</p></div><button class="secondary" data-action="satellite">${ico('satellite')}Спутник</button></div>`,'imageDialog');
 }


 function gasCheck(r){
   const ask='Где проходит ближайший газопровод и кому он принадлежит? Есть ли уже подключение на участке?';
   const cad=checks.state(r).cad;
   const which=cad?'Подтвердите, пожалуйста, кадастровый номер '+cad+'.':'Пришлите, пожалуйста, кадастровый номер участка.';
   const request='Здравствуйте! Интересует участок по адресу '+r.address+' ('+area(r.area)+'). '+which+' '+outlines.seller+' '+ask+' Если есть технические условия, схема или акт подключения, можете прислать их без личных данных?';
   dialog('Вопросы продавцу и проверка газа',`<div class="textBlock">
     <div><h3>${esc(addr(r))} · ${area(r.area)}</h3><p>Газ по объявлению — ${esc(r.gas.toLowerCase())}. Документов для проверки у нас нет.</p></div>
     <label for="gasRequest"><b>Вопросы продавцу</b></label>
     <textarea rows="6" id="gasRequest">${esc(request)}</textarea>
     <div class="chips"><button class="primary" data-action="copyGas">${ico('copy')}Скопировать</button><button class="textLink" data-id="${r.id}" data-action="read">Карточка и материалы</button></div>
     <h3>Проверка у оператора</h3>
     <p>Назовите адрес и кадастровый номер. Уточните, кто обслуживает сеть, как проверить возможность подключения нового дома, сроки и затраты. Если сеть частная, запросите условия у её владельца.</p>
   </div>`);
 }

 function detail(r,keep=false){
   const n=r.near,coord=r.point.join(', '),p=[...r.point].reverse();
   const ds=$('details').querySelector('.scroll')?.scrollTop||0;
   const repeat=cards.filter(x=>x!==r&&x.point.join()===r.point.join());
   const others=[...new Set([...(r.compare||[]).map(id=>byId.get(id)),...repeat])].filter(Boolean);
   const near=n?detailsList({'Остановка':dist(n.bus),'Магазин':dist(n.shop),'Школа':dist(n.school),'Детский сад':dist(n.kindergarten),['Ст. '+n.stationName]:dist(n.station),'Железная дорога':dist(n.rail),'Крупная дорога':dist(n.main),'Водоём или река':dist(n.water),'Ручей':dist(n.creek)})+`<p class="hint">По прямой до ближайшей отметки в OpenStreetMap. Маршрут пешком может быть длиннее. Наличие и доступность объектов нужно уточнять на месте.</p>`:'<p class="hint">Для этой метки нужен точный адрес. Расстояния до объектов не рассчитаны.</p>';
   const additional=(r.copies||[]).length?fold('В группе · '+countN(1+r.copies.length),`<p class="hint">ЦИАН объединил предложения. Данные и фотографии из № ${r.sourceId}. В одной группе могут быть разные наделы.</p><div class="adgroup">${[r.id,...r.copies].map(i=>`<p>${sourceButton(r,i,'№ '+i,'sourceTextLink')||'№ '+i} · ${esc(altNames[i]||'Ещё одно предложение')}</p>`).join('')}</div>`,true):'';
   const comparisons=others.length?fold('Сравнить рядом',others.map(x=>`<button class="near" data-open="${x.id}"><span>${esc(addr(x))}<small>${area(x.area)} · ${unit(x)}</small></span><b>${pricePin(x.price)}</b></button>`).join(''),true):'';
   const mail=`<textarea id="memo" rows="3" aria-label="Мои заметки" placeholder="Что спросить, когда посмотреть…">${esc(memos[r.id])}</textarea><label class="checkline"><input type="checkbox" id="seenIt" ${visits[r.id]?'checked':''}> Уже смотрел на месте</label><p class="hint">Заметки и избранное остаются в этом браузере.</p>`;
   const date=r.date||r.groupDate;
   const detail=$('details');
   const expanded=keep?Array.from(detail.querySelectorAll('details')).map(d=>d.open):[];
   detail.innerHTML=`<button class="sheetHandle" type="button" aria-label="Развернуть карточку" aria-expanded="${pane.classList.contains('sheetUp')}"><span></span></button><div class="detailNav spread"><button class="ghost" data-action="back">${ico(from==='compare'?'table-2':'list')}${from==='compare'?'К сравнению':from==='avito'?'К Авито':from==='list'?'К списку':'Все участки'}</button>${sourceButton(r,activeSource(r))}<div class="tools"><button class="iconBtn" data-action="share" aria-label="${sourceURL(r)?'Скопировать ссылку на ЦИАН':'Скопировать ссылку на карту'}" title="Скопировать ссылку">${ico('share-2')}</button>${heart(r)}</div></div>
    <div class="scroll detailScroll">
      <div class="mobileLine"></div>
      <div class="chips">${badge(r)}${r.demo?'<span class="demoMark">Пример</span>':''}${r.found?'<span class="tag new">Новое</span>':''}<span class="subDate">${date?(r.date?'Создано ':'В группе с ')+stamp(date):''}</span></div>
      <h2>${esc(addr(r))}</h2>
      <div class="props">${area(r.area)} <em>·</em> ${esc(r.purpose||'ВРИ не указан')} <em>·</em> ${r.dist?dist(r.dist)+' от центра':'Уточнить место'}</div>
      <div class="linePrice"><span class="price">${money(r.price)}</span><span>${unit(r)}</span></div>
      ${cadastre.spot(r)}
      <button type="button" class="cardLayers" data-action="layers" data-id="${r.id}"><span class="layerMark"></span>Границы и ЗОУИТ ${ico('chevron-right')}</button>
      ${gallery(r)}
      <div class="actionRow"><button class="secondary" data-action="satellite">${ico('satellite')}Спутник</button><button data-action="view3" class="secondary">${ico('box')}3D</button><button class="secondary" data-action="panorama">${ico('view')}Street View</button></div>
      ${marks(r)}
      ${checks.summary(r)}
      ${locationPicker(r)}
      <div class="openOriginal"><button class="primary" data-action="read" data-id="${r.id}">${ico('file-text')}${r.demo?'Описание':'Читать объявление'}</button>${r.photos?.length?`<button class="secondary" data-action="zoomPic">${ico('images')} ${r.demo?'Профиль':r.photos.length+' фото'}</button>`:''}</div>
      ${photoReview(r)}
      ${fold(r.demo?'Условия примера':'Текст продавца',listingText(r))}
      <div class="insight"><strong>${ico('clipboard-list')} Перед просмотром</strong><p>${esc(r.info)}</p><p class="ask">${esc(sellerQuestions(r))}</p><button class="textLink" data-action="gasCheck" data-id="${r.id}">Вопросы продавцу →</button></div>
      <div class="budget"><span>Земля + дом</span><strong>${cost(r)}</strong></div>
      <p class="hint">Условный пример с домом за 12 млн ₽. Подготовка, сети и оформление оплачиваются отдельно.</p>
      ${fold('Высота и рельеф',`<p class="hint">${r.alt==null?'Слишком приблизительная метка.':('У отметки около '+r.alt+' м над уровнем моря.')} Модель поверхности учитывает здания и деревья. Шаг около 30 м. Уклон внутри участка и уровень грунтовых вод требуют выезда.</p><button class="textLink" data-action="height">${ico('mountain')} Карта высот</button>
        ${r.accuracy==='city'||r.accuracy==='mismatch'?'':`<button class="textLink" data-action="section" data-id="${r.id}">${ico('chart-no-axes-column')}Профиль в двух направлениях</button>`}`)}
      ${fold('Место и координаты',`<div class="hint ${r.accuracy!=='address'?'warn':''}">${how[r.accuracy]} ${repeat.length?'На метке '+countR(repeat.length+1)+'. ':''}Метка не определяет границы надела.</div>
      <button class="copyText" data-copy="${coord}" title="Скопировать координаты">${ico('copy')}${coord}</button>
      ${r.altPoint?`<p class="hint">Вторая точка по тексту объявления</p><button class="copyText" data-copy="${r.altPoint.join(', ')}">${ico('copy')}${r.altPoint.join(', ')}</button>`:''}
      ${r.cad?`<div class="hint">Кадастровый номер со слов продавца</div><button class="copyText" data-copy="${r.cad}">${ico('copy')}${r.cad}</button>`:''}
      <div class="chips">${link(official,'Карта НСПД','textLink')}<button class="textLink" data-action="focus">Показать метку</button></div>`,r.accuracy!=='address'||r.cad)}
      ${fold('Сети по объявлению',detailsList({'Электричество':r.power,'Газ':r.gas,'Вода':r.water})+`<p class="hint">Фактические подключения и цены на работы документами не подтверждены.</p><button class="textLink" data-action="gasCheck" data-id="${r.id}">${ico('flame')}Как проверить газ</button>`,true)}
      ${fold('Что рядом',near,true)}
      ${additional}${comparisons}${fold('Мои заметки',mail,!!memos[r.id])}
      <button class="textLink" data-action="method">${ico('info')}Критерии отбора</button>
    </div>`;
   wireSheet(detail.querySelector('.sheetHandle'));
   const memo=$('memo');
   memo.oninput=()=>{memos[r.id]=memo.value;if(!store('notes',memos))toast('Сохранение доступно только в этом окне')};
   $('seenIt').onchange=e=>{visits[r.id]=e.currentTarget.checked;store('visits',visits)};
   if(keep){
      detail.querySelectorAll('details').forEach((d,i)=>d.open=expanded[i]??d.open);
      detail.querySelector('.scroll').scrollTop=ds;
   }
 }
 function expandSheet(open){
    pane.classList.toggle('sheetUp',open);
    const handle=pane.querySelector('.sheetHandle');
    if(handle){
       handle.setAttribute('aria-expanded',String(open));
       handle.setAttribute('aria-label',open?'Показать карту':'Развернуть карточку');
    }
    requestAnimationFrame(()=>atlas?.resize());
 }
 function wireSheet(handle){
    let start=null,swiped=false;
    handle.onpointerdown=e=>{
       if(!e.isPrimary)return;
       start=e.clientY;swiped=false;
       handle.setPointerCapture?.(e.pointerId);
    };
    handle.onpointerup=e=>{
       if(start===null)return;
       const dy=e.clientY-start;
       start=null;
       if(Math.abs(dy)<20)return;
       swiped=true;
       if(dy>0&&!pane.classList.contains('sheetUp'))back();
       else expandSheet(dy<0);
    };
    handle.onpointercancel=()=>{start=null;swiped=false};
    handle.onclick=e=>{
       if(swiped&&e.detail){swiped=false;return}
       expandSheet(!pane.classList.contains('sheetUp'));
    };
    if(pane.classList.contains('sheetUp'))handle.setAttribute('aria-label','Показать карту');
 }
 function tableRow(r){
   const near=r.near;
   const val=x=>x?dist(x):'—';
   return `<tr data-tr="${r.id}"><td><div class="rowTitle">${heart(r)}<button data-open="${r.id}">${esc(addr(r))}<small>${esc(r.purpose||'Не указано')} · ${area(r.area)}</small></button></div></td>
     <td>${badge(r)}${r.demo?'<span class="demoMark">Пример</span>':''}${r.found?'<span class="tag new">Новое</span>':''}</td><td><b>${money(r.price)}</b><small>${unit(r)}</small></td>
     ${checks.table(r)}
     <td>${esc(checks.utilityLabel(r,checks.state(r).gas))}<small>${r.flatDry?'Ровный и сухой по тексту':'Рельеф или сухость уточнить'}</small></td>
     <td>${r.alt!=null?'≈ '+r.alt+' м':'—'}</td>
     <td>${sourceButton(r,r.id,'На ЦИАН','sourceTextLink')}<button class="tableLink" data-action="read" data-id="${r.id}">${r.demo?'Схема и профиль':(r.photos?.length||0)+' фото · текст'}</button>${r.review?'<small>'+esc(r.review.title)+'</small>':''}</td>
     <td>${cost(r)}</td><td class="concern">${esc(r.info)}<small>${esc(sellerQuestions(r))}</small></td>
     <td>${val(r.dist)}</td><td>${val(near?.station)}<small>${esc(near?.stationName)}</small></td><td>${val(near?.bus)}</td><td>${val(near?.shop)}</td><td>${val(near?.school)}</td>
     <td>${esc(r.power)}</td><td>${esc(checks.utilityLabel(r,checks.state(r).water))}</td>
     <td>${r.date?stamp(r.date):'Группа'}</td><td>${[r.id,...r.copies||[]].map(id=>'<small>'+(sourceButton(r,id,'№ '+id,'sourceTextLink')||'№ '+id)+'</small>').join('')}</td></tr>`;
 }
 function renderTable(){
    $('stats').textContent=countR(visible.length)+' · '+countN(totalOf(visible))+' · расстояния по прямой от метки';
    const headers=[['address','Участок'],['stage','Отбор'],['price','Цена земли'],['','Земля и ВРИ'],['','Газ и участок'],['alt','Высота'],['','Объявление'],['total','Земля + дом'],['','Особенности и вопросы'],['dist','Центр'],['station','Станция'],['bus','Остановка'],['shop','Магазин'],['school','Школа'],['','Свет'],['','Вода'],['date','Создано'],['','Номер']];
    $('th').innerHTML=headers.map(([k,label])=>`<th ${filter.sort===k?'aria-sort="'+(filter.desc?'descending':'ascending')+'"':''}>${k?`<button data-order="${k}" class="${filter.sort===k?'active':''}">${label}${filter.sort===k?ico('chevron-down'):''}</button>`:label}</th>`).join('');
    $('tbody').innerHTML=visible.map(tableRow).join('');
    buildCompact?.(visible,filter.sort);
    $('emptyTable').hidden=visible.length>0;$('emptyTable').innerHTML=empty();
 }
 function dialog(title,body,css=''){
    modal.className=css;modal.setAttribute('aria-label',title);
    $('modalBody').innerHTML=`<div class="modalHead spread"><h2>${esc(title)}</h2><button class="iconBtn" aria-label="Закрыть" data-action="close">${ico('x')}</button></div><div class="modalScroll scroll">${body}</div>`;
    if(!modal.open)modal.showModal();$('modalBody').querySelector('.modalScroll').scrollTop=0;
 }
 function group(rs){dialog('Рядом · '+countR(rs.length),`<p class="hint groupHint">У этих предложений совпадает или почти совпадает место на карте. Нажмите на нужное, чтобы посмотреть детали.</p>${rs.map(row).join('')}`,'clusterDialog')}
 function satelliteView(){
    if(!navigator.onLine){
      if(modal.open)modal.close();
      if(atlas.mode()!=='sat')atlas.setMode('sat');
      toast('Обзорный снимок сохранён в браузере. Для крупного спутникового вида нужен интернет.');return;
    }
    const p=current?[...current.point].reverse():atlas.position().map(n=>Number(n.toFixed(6)));
    const z=current?.accuracy==='city'?15:current?18:16;
    const param=`ll=${p.join(',')}&pt=${p.join(',')},pm2rdm&z=${z}&l=sat`;
    const u='https://yandex.ru/map-widget/v1/?'+param+'&lang=ru_RU';
    dialog(current?addr(current):'Спутник · Дубровицы',`<div class="photo"><iframe title="Спутниковый вид Яндекс Карт" src="${esc(u)}" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>
      <div class="photoCaption"><div><b>${p[1]}, ${p[0]}</b><p class="hint">${current?how[current.accuracy]+' Ориентировочная точка, без кадастровых границ.':'Метка поставлена в центре текущего вида.'}</p></div><button class="secondary" data-action="panorama">${ico('view')}Street View</button></div>`,'imageDialog');
 }
 function settings(){
    const fields=[['min','От, соток',filter.min],['max','До, соток',filter.max]];
    dialog('Фильтры',`<form id="filterForm" class="form">
     <div class="formRow">${fields.map(([k,label,val])=>`<label class="field">${label}<input type="number" name="${k}" min="0.01" inputmode="decimal" step="0.01" placeholder="Любая" value="${val||''}"></label>`).join('')}</div>
     <label class="field">Цена до, млн ₽<input type="number" name="cap" inputmode="decimal" step="0.01" min="0" placeholder="Без ограничения" value="${filter.cap||''}"></label>
     <label class="field">Назначение по объявлению<select name="purpose">${Object.entries({'':'Все виды','ИЖС':'ИЖС','ДНП':'ДНП','Садоводство':'Садоводство',unknown:'Не указано'}).map(([k,l])=>`<option value="${k}"${(filter.kind==='home'?'ИЖС':filter.purpose)===k?' selected':''}>${l}</option>`).join('')}</select></label>
     <label class="field">Предварительный отбор<select name="stage">${Object.entries({all:'Все варианты',...rated}).map(([k,l])=>`<option value="${k}"${filter.stage===k?' selected':''}>${l}</option>`).join('')}</select></label>
     <div class="filterBlock"><label class="checkline"><input type="checkbox" name="flatDry" ${filter.flatDry?'checked':''}> Ровный и сухой по описанию</label>
     <label class="checkline"><input type="checkbox" name="gasNear" ${filter.gasNear?'checked':''}> Газ на участке или рядом</label>
     <p class="hint">Сведения продавца. Возможность подключения без указания места трубы в отбор не входит.</p></div>
     ${checks.filters(filter)}
     <label class="checkline"><input type="checkbox" name="fresh"  ${filter.fresh?'checked':''}> Только новые с начала наблюдения (${cards.filter(r=>r.found).length})</label>
     <p class="hint">Оставьте лишние поля пустыми. Диапазон площади действует и для ссылок Авито.</p>
     <div class="spread"><button type="button" class="ghost" data-action="reset">Сбросить всё</button><button type="submit" class="primary">Применить</button></div></form>`);
    $('filterForm').onsubmit=e=>{
      e.preventDefault();const x=new FormData(e.currentTarget), min=+x.get('min'),max=+x.get('max');
      if(max&&min>max){const inp=e.currentTarget.elements.max;inp.setCustomValidity('Верхний предел меньше нижнего.');inp.reportValidity();inp.oninput=e.currentTarget.elements.min.oninput=()=>inp.setCustomValidity('');return}
      filter={...filter,...checks.readFilters(x),min,max,kind:filter.kind==='target'?'target':'all',purpose:x.get('purpose'),cap:+x.get('cap'),fresh:x.has('fresh'),flatDry:x.has('flatDry'),gasNear:x.has('gasNear'),stage:x.get('stage')};
      modal.close();refresh(true);
    }
 }


 function method(){
    const nums=k=>cards.filter(r=>r.stage===k).length;
    dialog('Как отбирали участки',`<div class="textBlock">
      <p>Здесь показан пример отбора участков ИЖС. Все демонстрационные условия, цены и участки вымышлены.</p>
      <h3>До 2 км · ${cards.filter(nearCenter).length}</h3><p>Этот фильтр показывает участки в пределах двух километров от центра посёлка по прямой. Площадь, назначение и другие параметры можно задать в фильтрах отдельно.</p>
      <p>На снимках проверьте видимый перепад, лужи, колеи, канавы, застройку и подъезд. Отсутствие воды в кадре не гарантирует сухую весну, а труба не гарантирует подключение. Для оценки нужны съёмка участка, сведения о грунтовых водах и документы на подключение.</p>
      <h3>Очередность проверки</h3>
      <p><b>${nums('visit')} к осмотру.</b> Наиболее интересные по условиям примера. До выезда запросите документы, уточните границы, дренаж и готовность сетей.</p>
      <p><b>${nums('ask')} требуют уточнения.</b> Важные детали отсутствуют или расходятся. В первую очередь нужны кадастровый номер, место и условия подключения.</p>
      <p><b>${nums('special')} с особыми условиями.</b> В продаже могут быть доля, несколько участков, постройки, бизнес или подряд. Сюда также попали явные расхождения в площади или назначении.</p>
      <p><b>${nums('other')} с другим или неизвестным назначением.</b> ДНП, садоводство и карточки без статуса. Сверьте вид разрешённого использования (ВРИ) с документами.</p>
      <h3>До внесения аванса</h3><p>Сопоставьте точные границы и ВРИ, права, обременения и зоны ограничений с актуальной выпиской ЕГРН. Попросите градостроительный план участка (ГПЗУ) и схему размещения именно вашего дома. Проверьте законность подъезда и технические условия на сети.</p>
      <p>Это предварительное сравнение по текстам объявлений и открытой карте. Проекты, выписки, грунт и фактическая доступность сетей не проверялись. Цена за сотку рассчитана из заявленной площади, включая карточки со строениями.</p>
      <div class="chips">${link(official,'Карта НСПД','textLink')}${link(gpzu,'Состав ГПЗУ','textLink')}</div></div>`);
 }
 function info(){
    const points=new Set(cards.map(r=>r.point.join())).size;
    dialog('Поиск и источники',`<div class="textBlock">
      <div class="chips"><span class="tag visit">Демо</span><span class="tag">Радиус ${dist(db.radiusM)}</span></div>
      <h3>Дубровицы · Московская область</h3>
      <p>Здесь <b>${countR(historySnapshot)}</b> с вымышленными ценами, площадями и условиями. Метки показывают, как работает интерфейс. Они не означают, что землю продают. Карта, инфраструктура и высоты взяты из открытых геоданных.</p>
      <p>Расстояния измеряются от центра посёлка по прямой. Цвет соответствует высоте поверхности над уровнем моря. Вертикальный масштаб рельефа 1×. Значения при нажатии и на графиках приведены в метрах исходной модели.</p>
      <p>Добавлено из ваших файлов в этом браузере — ${cards.length-historySnapshot}. Локальный импорт сопоставляет номера объявлений и дубли. Сайт сам не обращается к поиску ЦИАН.</p>
      <div class="chips"><button class="primary" data-action="importData">${ico('file-text')}Сверить HTML</button></div>
      <h3>Как устроена карта</h3>
      <p>Улицы, инфраструктура и контуры построек — ${link('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors')}, ${link('https://opendatacommons.org/licenses/odbl/1-0/','ODbL')}. Расстояния до отмеченных объектов указаны по прямой. Данные карты на 1 января 2027 года.</p>
      <p>Обзорный снимок — ${link('https://cloudless.eox.at/','EOxCloudless')} by ${link('https://eox.at/','EOX IT Services GmbH')} (Contains modified Copernicus Sentinel data 2025), ${link('https://creativecommons.org/licenses/by-nc-sa/4.0/','CC BY-NC-SA 4.0')}. Шаг около 10 м. Обзорный снимок сохранён в проекте. Подробный снимок и просмотр улиц открываются через виджет Яндекс Карт. Для них нужен интернет. Дата съёмки и наличие панорам зависят от места.</p>
      <p>В режиме «Высоты» цвет показывает отметку поверхности над уровнем моря. Подписи на изолиниях даны через 10 м. Нажмите на карту, чтобы проверить высоту выбранного места. Значок метки рядом со шкалой скрывает цены. В 3D рельеф показан в масштабе 1×. Ползунок «Цвет» меняет прозрачность окраски, числовые отметки сохраняются.</p>
      <p>Вид 3D построен по ${link('dem/NOTICE.txt','Copernicus GLO-30')}. Из 12 995 контуров зданий внутри круга у 162 задана высота в OpenStreetMap. Остальные оценены по этажности или типу строения. Шаг модели около 30 м. Деревья и постройки влияют на отметку поверхности.</p>
      <button class="textLink" data-action="method">Критерии отбора</button>
      <p class="hint">Избранное и заметки сохраняются в текущем браузере. Свою геопозицию можно показать кнопкой на карте. Она остаётся в памяти этой вкладки. При открытии подробного спутника или панорамы Яндекс получает координаты выбранной точки. Фото за пределами сохранённых галерей загружаются с сервера изображений ЦИАН при просмотре.</p></div>`);
 }
 const agencies=[
    ['Агент покупателя','Поиск и осмотр','Заранее согласуйте критерии поиска, количество выездов, вознаграждение и проверку новых объявлений.','Кто оплачивает работу агента? Как исключается конфликт интересов?'],
    ['Инженер по изысканиям','Вода и уклон','Попросите план высот, оценку отвода воды и программу проверки грунтов под будущим домом.','Будут ли в отчёте отметки дороги, пятна дома и канавы?'],
    ['Юрист по недвижимости','Документы','Сопоставьте права продавца, границы, вид использования, обременения и законность проезда.','Вы получите письменное заключение и список вопросов до аванса?'],
    ['Строительный эксперт','Бюджет стройки','Оцените доступ техники, демонтаж, подготовку, требования к фундаменту и подведение коммуникаций.','Возможен ли независимый осмотр без обязательного договора на строительство?']
 ];
 const brief='Здравствуйте! Интересует подбор участка в районе [место]. Цель покупки — [цель]. Площадь и другие условия — [условия]. Расскажите, пожалуйста, какие проверки входят в услугу, кто выезжает на место, сколько это стоит и какой отчёт я получу. Можно ли посмотреть образец заключения без персональных данных?';
 function agents(){
   $('agencyInner').innerHTML=`<h1>Кому поручить подбор</h1><p class="lead">Какие вопросы задать до оплаты услуг</p>
   <div class="agencyGrid"><div class="firms">${agencies.map(([name,type,a,b])=>`<article class="firm">
     <div class="spread"><h2>${name}</h2><span class="tag">${type}</span></div><p>${a}</p><p class="sub">${b}</p></article>`).join('')}</div>
   <aside class="brief"><h2>Запрос агентству</h2><p>Заполните условия под свою задачу. Текст можно скопировать и отправить выбранному специалисту.</p>
   <textarea aria-label="Текст запроса" id="briefText" rows="13">${esc(brief)}</textarea>
   <button class="primary" data-action="brief">${ico('copy')}Скопировать запрос</button>
   <button class="textLink" data-action="method">${ico('file-check-2')}Что проверить до покупки</button></aside></div>`;
 }

 async function copy(text,btn){
    try{
       if(!navigator.clipboard)throw Error('clipboard');
       await navigator.clipboard.writeText(text);
       if(btn&&modal.open){const old=btn.innerHTML;btn.innerHTML=ico('check')+'Скопировано';setTimeout(()=>btn.innerHTML=old,1600)}
       else toast('Скопировано');
    }catch{
       const ta=document.createElement('textarea');ta.value=text;(modal.open?$('modalBody'):document.body).appendChild(ta);ta.select();
       try{if(!document.execCommand('copy'))throw Error('manual');ta.remove();toast('Скопировано')}catch{dialog('Скопируйте текст',`<textarea class="manual" rows="8" readonly>${esc(text)}</textarea>`);modal.querySelector('textarea').select();ta.remove()}
    }
 }
 function external3D(){
    const p=current?[...current.point].reverse():atlas.position();
    dialog('Объёмная карта',`<div class="textBlock"><p>Этот браузер не запустил WebGL 2. Можно открыть выбранную точку в Google Earth. Детализация зависит от места.</p>${link('https://earth.google.com/web/search/'+p[1]+','+p[0],'Открыть Google Earth','primary')}</div>`);
 }
 function setCadastre(mode){
    if(modal.open)modal.close();
    if(view!=='map')setPage('map');
    filter.cadastre=mode;
    if(current&&!cadastre.accepts(current,mode)){from='';back(true,false)}
    refresh(true);
    if(mode&&!current&&mobile())showList(false);
    changeHash(cadastre.hash(mode,current),true);
 }
 function route(){
   const h=location.hash.slice(1);
   if(modal.open)modal.close();
    const layer=h.match(/^cadastre(?:\/(yes|no))?(?:\/(\d{1,12}))?$/);
    const verify=h.match(/^nspd\/(\d{1,12})$/);
    if(h==='cadastre/layers'||(h==='cadastre/example'&&db.demo)){
       from='';setPage('map');full(false);back(true,false);filter={...initial(),cadastre:'all'};
       refresh(true);
       if(h==='cadastre/example')outlines.demo();else outlines.manage();
       return;
    }
    if(h==='cadastre/find'){
       from='';setPage('map');full(false);back(true,false);filter={...initial(),cadastre:'all'};
       refresh(true);cadastre.findLand();return;
    }
    if(layer||verify){
       const r=byId.get(Number(verify?.[1]||layer?.[2]));
       const scope=layer?.[1]||'all';
       from='';setPage('map');full(false);back(!r,false);
       filter={...initial(),cadastre:r&&!cadastre.accepts(r,scope)?'all':scope};
       refresh(true);
       if(r){openItem(r,false);if(verify)checks.edit(r)}
       return;
    }
    if(filter.cadastre){delete filter.cadastre;refresh(true)}
    if(h==='top'||h==='heights'||h==='3d'){
       from='';setPage('map');back(true,false);filter={...initial(),kind:h==='top'?'target':'all'};refresh(true);
       atlas.setMode(h==='heights'?'height':h==='3d'?'3d':'street');
       return;
    }
    if(h==='networks'||h==='check'){
      from='';setPage('map');back(true,false);
      filter={...initial(),...(h==='networks'?{landRule:'eligible',gasRule:'available',waterRule:'available'}:{})};refresh(true);
      if(h==='check')screenFilters();else if(mobile())showList(true);
      return;
    }
    if(byId.has(+h)){openItem(byId.get(+h),false);return}
   if(['compare','agents','avito'].includes(h)){setPage(h);return}
   setPage('map');from='';back(true,false);
 }
 $$('[data-icon]').forEach(b=>b.insertAdjacentHTML('afterbegin',ico(b.dataset.icon)));
 $$('[data-i]').forEach(b=>b.outerHTML=ico(b.dataset.i));
 $$('.controls').forEach(el=>{
    el.innerHTML=`<label class="query">${ico('search')}<input type="search" placeholder="Улица, район или номер" aria-label="Поиск по адресу или номеру" autocomplete="off"></label><button class="iconBtn filterBtn" data-action="filter" aria-label="Фильтры по цене, площади и назначению" title="Фильтры">${ico('sliders-horizontal')}</button><div class="tabs" role="group" aria-label="Быстрый отбор"></div>`;
    el.querySelector('input').oninput=e=>{filter.q=e.target.value;refresh(true)};
 });
 $('criteria').onclick=()=>{
    const desired=filter.kind==='target'?'all':'target';
    from='';setPage('map');full(false);back();filter={...initial(),kind:desired};refresh(true);changeHash(desired==='target'?'#top':'',true);
    if(mobile())showList(true);
 };
 $('updated').innerHTML=ico('info')+'<span>Демо<span class="ext"> · примеры</span></span>';
 $('updated').title='Дубровицы. Карта и рельеф реальные, участки и цены вымышлены';
 $('updated').setAttribute('aria-label',$('updated').title);
 $('toPhone').hidden=location.protocol!=='http:'||!['localhost','127.0.0.1'].includes(location.hostname);
 $('home').onclick=reset;
 $('cadToggle').onclick=()=>setCadastre(filter.cadastre?'':'all');
 $('full').onclick=()=>{const value=!pane.classList.contains('full');full(value);$('return').hidden=!(value&&current);if(current)atlas.focus(current,false)};
 $('showList').onclick=()=>showList(true);$('closeList').onclick=()=>showList(false);
 $('sort').onchange=e=>changeSort(e.target.value);
 $('stage').onchange=e=>{filter.kind='all';filter.stage=e.target.value;refresh(true)};
 $('rows').onmouseover=e=>{const id=e.target.closest('[data-item]')?.dataset.item;if(id)atlas.hover(+id)};
 $('rows').onmouseleave=()=>atlas.hover(null);
 modal.addEventListener('close',()=>{
    if(modal.open)return;
    $('modalBody').replaceChildren();
    if(['#cadastre/find','#cadastre/layers'].includes(location.hash))changeHash(cadastre.hash(filter.cadastre,current),true);
    if(current&&location.hash==='#nspd/'+current.id)changeHash(cadastre.hash(filter.cadastre,current),true);
 });
 modal.addEventListener('click',e=>{if(e.target===modal){const b=modal.getBoundingClientRect();if(e.clientX<b.left||e.clientY<b.top||e.clientX>b.right||e.clientY>b.bottom)modal.close()}});
 document.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b)return;
    const d=b.dataset;
    if(d.cadPick){setCadastre(d.cadPick);return}
    if(d.open){openItem(byId.get(+d.open));return}
    if(d.like){toggleSaved(+d.like);return}
    if(d.page){showPage(d.page);return}
    if(d.copy){copy(d.copy,b);return}
    if(d.order){changeSort(d.order,d.order===filter.sort?!filter.desc:false);return}
    if(d.kind){filter.kind=d.kind;filter.stage='all';filter.purpose='';refresh(true);if(view==='map')changeHash(filter.cadastre?cadastre.hash(filter.cadastre):d.kind==='target'?'#top':'',true);return}
    const g=b.closest('.gallery'),r=g?byId.get(+g.dataset.gallery):d.id?byId.get(+d.id):current;
    if(d.place!=null&&r){chooseLocation(r,+d.place);return}
    if(d.step&&r){showFrame(r,slideAt(r)+Number(d.step));return}
    if(d.pic!=null&&r){showFrame(r,+d.pic);return}
    if(d.frame!=null){const item=byId.get(+(b.closest('.modalScroll,.detailScroll')?.querySelector('.gallery')?.dataset.gallery||r?.id));if(item){showFrame(item,+d.frame);zoomPic(item)}return}
    switch(d.action){
      case 'reset':if(modal.open)modal.close();reset();break;
      case 'close':modal.close();break;
      case 'back':full(false);back();break;
      case 'method':method();break;
      case 'section':if(r)showProfile(r);break;
      case 'info':info();break;
      case 'filter':settings();break;
      case 'checkFilter':screenFilters();break;
      case 'findLand':cadastre.findLand();break;
      case 'layers':outlines.manage(r);break;
      case 'cadMap':setCadastre('all');break;
      case 'checkLand':if(r)checks.edit(r);break;
      case 'satellite':satelliteView();break;
      case 'panorama':panorama();break;
      case 'height':{
          const id=modal.open?modal.querySelector('.gallery')?.dataset.gallery:null;
          if(modal.open)modal.close();if(id)openItem(byId.get(+id));expandSheet(false);atlas.setMode('height');break;
      }
      case 'read':if(r)readOffer(r);break;
      case 'gasCheck':if(r)gasCheck(r);break;
      case 'copyGas':copy($('gasRequest').value,b);break;
      case 'enlarge':g?.classList.toggle('detailZoom');break;
      case 'zoomPic':if(r){if(r.demo)showFrame(r,1);zoomPic(r)}break;
      case 'view3':expandSheet(false);atlas.setMode('3d');break;
      case 'focus':expandSheet(false);atlas.focus(current);break;
      case 'importData':fileDialog();break;
      case 'addFile':addSelectedFile();break;
      case 'brief':copy($('briefText').value,b);break;
      case 'share':copy(sourceURL(r,activeSource(r))||location.href,b);break;
      case 'saved':
        from='';setPage('map');full(false);back();
        filter={...initial(),only:!filter.only};refresh(true);if(mobile())showList(true);break;
      case 'only':filter.only=!filter.only;refresh(true);break;
    }
 });
 document.addEventListener('keydown',e=>{
   if(e.key!=='Escape'||modal.open||e.target.matches?.('textarea,input,select'))return;
   if(places.cancel())return;
   if(pane.classList.contains('full')){full(false);$('return').hidden=true}
   else if(current&&view==='map'&&pane.classList.contains('sheetUp'))expandSheet(false);
   else if(current&&view==='map')back();
   else if(pane.classList.contains('listUp'))showList(false);
   else if(view!=='map')showPage('map');
 });
 window.addEventListener('popstate',route);
 agents();refresh();
 atlas=window.makeAtlas({places,outlines,cadActive:()=>!!filter.cadastre,hasNumber:cadastre.hasNumber,parcel:cadastre.pin,
    icon:ico,toast,title:addr,area,money,pricePin,favorite:fav,highlight,open:openItem,group,zoomPhoto:satelliteView,external3D,back:(doFit=true)=>{from='';back(doFit)}});
 atlas.choose(visible,null);
 if(location.hash)route();

})();
