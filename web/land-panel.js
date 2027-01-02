'use strict';
window.landPanel=function({db,load,store,esc,dialog,link,toast,changed}){
 const logic=window.landCheck;
 const key='checklist.v1';
 const records=new Map(),cache=new Map();
 const ids=new Set(db.cards.map(r=>r.id)),raw=load(key,{});
 if(raw&&typeof raw==='object')for(const [i,v] of Object.entries(raw)){
    if(ids.has(+i)&&v&&typeof v==='object')records.set(+i,logic.sanitized(v));
 }
 const state=r=>{
    const day=logic.today();
    if(cache.get(r)?.day!==day)cache.set(r,{day,value:logic.screening(r,records.get(r.id),day)});
    return cache.get(r).value;
 };
 const active=f=>Object.keys(logic.rules).some(k=>f[k]);
 const match=(r,f)=>!active(f)||logic.match(state(r),f);
 const select=(name,options,val)=>`<select name="${name}">${Object.entries(options).map(([k,label])=>`<option value="${esc(k)}"${val===k?' selected':''}>${esc(label)}</option>`).join('')}</select>`;
 const filters=f=>`<fieldset class="screenFilters"><legend>Земля и сети</legend>
   <label class="field">${logic.names.landRule}${select('landRule',logic.rules.landRule,f.landRule)}</label>
   <div class="netCols">${['gasRule','waterRule'].map(k=>`<label class="field">${logic.names[k]}${select(k,logic.rules[k],f[k])}</label>`).join('')}</div>
   <p class="hint">Первичный отбор учитывает слова продавца. Для строгой проверки выберите технические условия (ТУ) или акт. Скважина и колодец учитываются отдельно.</p></fieldset>`;
 const readFilters=data=>Object.fromEntries(Object.keys(logic.rules).map(k=>[k,data.get(k)||'']));
 function quick(f,count,apply){
    dialog('Земля и сети',`<form id="quickFilters" class="form">
       <button class="cadShortcut" type="button" data-action="cadMap"><span><b>Кадастр · НСПД</b><small>Подсветить участки с кадастровым номером</small></span><span>→</span></button>
       <div class="presetRow"><button type="button" data-preset="both">Газ и водопровод</button><button type="button" data-preset="proof">Документы на обе сети</button><button type="button" data-preset="home">Убрать неподходящий ВРИ</button></div>
       ${filters(f)}
       <div class="scopeHint">${db.demo?'Учебные примеры. ':''}ВРИ — установленный вид разрешённого использования. Для проверки откройте участок и добавьте сведения НСПД или выписки ЕГРН. Газификация посёлка не гарантирует подключения.</div>
       <button type="button" class="batchOpen" id="batchOpen">Сверить документы по номерам <span>${db.cards.filter(r=>state(r).cad).length} из ${db.cards.length} с номером →</span></button>
       <div class="spread quickFoot"><button type="button" data-preset="clear"  class="ghost">Очистить</button><button class="primary" type="submit" id="applyQuick"></button></div>
    </form>`,'screenDialog');
    const form=document.getElementById('quickFilters');
    const values=()=>readFilters(new FormData(form));
    const update=()=>{document.getElementById('applyQuick').textContent='Показать · '+count(values())};
    form.onchange=update;
    document.getElementById('batchOpen').onclick=()=>bulk(()=>quick({...f,...values()},count,apply));
    form.onclick=e=>{
       const preset=e.target.closest('[data-preset]')?.dataset.preset;
       if(!preset)return;
       if(preset==='home')form.elements.landRule.value='eligible';
       else if(preset==='clear')for(const k of Object.keys(logic.rules))form.elements[k].value='';
       else for(const k of ['gasRule','waterRule'])form.elements[k].value=preset==='proof'?'doc':'available';
       update();
    };
    form.onsubmit=e=>{e.preventDefault();apply(values())};update();
 }
 function utilityLabel(r,n){
    const prefix=r.demo?'Пример':n.document?'По документу':'По объявлению';
    return n.state==='unknown'?'Нет сведений':prefix+' · '+n.label;
 }
 function rowHint(r){
    const check=state(r);
    const items=[check.land.state==='stop'?'ВРИ не подходит':check.mismatch?'Сверить ВРИ':check.land.state==='izhs'?'ВРИ · ИЖС':check.cad?'Есть номер':'',
                 check.gas.available?'Газ':check.gas.state==='denied'?'Отказ по газу':'',
                 check.water.available?'Водопровод':check.water.state==='local'?'Свой источник':check.water.state==='denied'?'Отказ по воде':''];
    if(!items.some(Boolean))return '';
    return `<span class="rowUtilities${check.land.state==='stop'?' alert':''}">${items.filter(Boolean).join(' · ')}</span>`;
 }
 const docLabel=s=>logic.sources[s.source]+(s.date?' · '+s.date.split('-').reverse().join('.'):'');
 function summary(r){
    const s=state(r);
    return `<button class="checkCard" type="button" data-action="checkLand" data-id="${r.id}">
       <span class="checkHeading"><b>Земля и сети</b><span>Проверить →</span></span>
       <span class="checkVerdict ${s.land.state}">${esc(s.land.label)}${s.mismatch?' · Расхождение':''}</span>
       <span class="checkCaption">${esc(s.category||'Категория не указана')} · ${esc(s.cad||'Нет номера')}</span>
       <span class="checkPairs"><span>Газ<b>${s.gas.label}</b></span><span>Вода<b>${s.water.label}</b></span></span>
       <span class="checkCaption">${r.demo?'Учебные сведения':s.gas.document||s.water.document?'Откройте для проверки источников':'Сети по описанию продавца'}</span>
    </button>`;
 }
 function table(r){
    const s=state(r);
    return `<td><button data-action="checkLand" data-id="${r.id}" class="tableLink checkVerdict ${s.land.state}">${esc(s.land.label)}</button><small>${esc(s.category||'Категория неизвестна')}</small><small>${esc(s.vri||'ВРИ не установлен в карте')}</small><small>${esc(s.cad||'Нет номера')} · ${esc(docLabel(s))}</small>${s.mismatch?'<small class="warn">Расхождение с объявлением</small>':''}</td>`;
 }
 const linksFor=(r,cad)=>{
    const region=cad?.slice(0,2)||db.geo.regionCode||(db.demo?'50':'');
    const about=[['https://nspd.gov.ru/map','Карта НСПД']];
    const gas=[['https://connectgas.ru/gasification_program','Проверить адрес']];
    const water=[];
    if(region==='50'){
       about.push(['https://rgis.mosreg.ru/v3/#/','Градпроработка МО'],['https://uslugi.mosreg.ru/services/18469','Сведения ГИСОГД МО']);
       gas.push(['https://mosoblgaz.ru/grs/','Мощности ГРС'],['https://mosoblgaz.ru/connection/services/tekhnologicheskoe-prisoedinenie/','Мособлгаз · подключение']);
       water.push(['https://arki.mosreg.ru/sobytiya/novosti-ministerstva/videoinstrukiya-po-ispolzovaniyu-karty-svobodnyx-moshhnostei','АРКИ · как открыть карту'],['https://uslugi.mosreg.ru/services/20817','Запросить ТУ на сети']);
    }
    if(db.geo.services&&region===db.geo.regionCode){
       for(const [name,values] of Object.entries(db.geo.services)){
          if(!['about','gas','water'].includes(name))continue;
          for(const [url,title] of values)if(/^https:\/\//.test(url))({about,gas,water})[name].push([url,cleanTitle(title)]);
       }
    }
    return {about,gas,water};
 };
 const cleanTitle=t=>logic.clean(t,70);
 function sourceLinks(links){
    return links.map(([href,title])=>link(href,esc(title)+' ↗','sourceGo')).join('')||'<small>Запросите условия у местного водоканала.</small>';
 }
 const input=(name,label,value='',more='')=>`<label class="field">${label}<input name="${name}" value="${esc(value)}" ${more}></label>`;
 const dayField=(name,label,value='')=>input(name,label,value,'type="date" max="'+logic.today()+'"');
 const sources={manual:'Записано вручную',nspd:'НСПД',egrn:'Выписка ЕГРН',region:'ГИСОГД / ГПЗУ'};
 function netEditor(r,check,item,k,refs){
    const info=check[k],proof=item[k],title=k==='gas'?'Магистральный газ':'Центральная вода';
    return `<section class="proofBlock"><div class="checkHeading"><b>${title}</b><small id="${k}State">${info.label}</small></div>
      <p class="hint">${r.demo?'В примере':'В объявлении'} · ${esc(r[k]||'нет сведений')}</p>
      <div class="sourceLinks" id="${k}Links">${sourceLinks(refs[k])}</div>
      <label class="field">Документ на этот участок${select(k,logic.evidence,proof.state)}</label>
      <div class="netCols" id="${k}Dates">${dayField(k+'Date','Дата документа',proof.date)}${input(k+'Until','Срок ТУ до',proof.until,'type="date"')}</div>
    </section>`;
 }

 async function readFile(f){
   if(f.size>20_000_000)throw Error('Выберите документ размером до 20 МБ.');
   const file=new Uint8Array(await f.arrayBuffer());
   if(!/\.pdf$/i.test(f.name)&&String.fromCharCode(...file.subarray(0,5))!=='%PDF-'){
      const head=new TextDecoder().decode(file.slice(0,200));
      const charset=/encoding=["'](?:windows-1251|cp1251)["']/i.test(head)?'windows-1251':'utf-8';
      return new TextDecoder(charset,{fatal:true}).decode(file);
   }
   // The single-file edition supplies both modules as local blob URLs.
   const resolve=name=>typeof Lfile==='function'?Lfile('vendor/'+name):new URL('./vendor/'+name,document.baseURI).href;
   const pdf=await import(resolve('pdf.min.mjs'));
   pdf.GlobalWorkerOptions.workerSrc=resolve('pdf.worker.min.mjs');
   const task=pdf.getDocument({data:file,isEvalSupported:false,disableFontFace:true,useSystemFonts:false,useWorkerFetch:false,enableXfa:false});
   try{
     const doc=await task.promise;
     if(doc.numPages>60)throw Error('Большой PDF. Скопируйте текст раздела с характеристиками участка.');
     let text='';
     for(let n=1;n<=doc.numPages;n++){
        const page=await doc.getPage(n),content=await page.getTextContent();
        for(const item of content.items)if(typeof item.str==='string')text+=item.str+(item.hasEOL?'\n':' ');
        text+='\n';
        if(text.length>6000000)throw Error('Слишком много текста. Вставьте выделенный фрагмент.');
        page.cleanup();
     }
     if(!text.trim())throw Error('В PDF нет текстового слоя. Для скана заполните поля вручную.');
     return text;
   }finally{await task.destroy()}
 }
 function edit(r){
    const data=state(r),item=logic.sanitized(records.get(r.id)),refs=linksFor(r,data.cad);
    const priorNum=logic.numberFromAd(r);
    dialog('Сверка участка · НСПД',`<form class="form checkEdit" id="checkForm" autocomplete="off">
       <section class="checkIntro"><div class="checkHeading"><b>${esc(r.address)}</b><span>${esc(r.area)} сот.</span></div>
       <p class="hint">${r.demo?'Учебный пример · все условия вымышлены':'В объявлении · '+esc(r.purpose||'ВРИ не указан')}${priorNum?' · № '+esc(priorNum):''}</p></section>
       <div class="verdictBox" id="landVerdict" role="status"></div>
       <div class="cadSource"><div class="cadRow">${input('cad','Кадастровый номер',data.cad,'inputmode="text" placeholder="XX:XX:XXXXXXX:XX" maxlength="30"')}<button type="button" class="secondary" id="copyCad">Скопировать</button></div>
       <div class="sourceLinks" id="landLinks">${sourceLinks(refs.about)}</div></div>
       <p class="hint">Откройте источник, вставьте номер в поиск и сверьте границы. В ГИСОГД смотрите зону и ограничения. Перечень возможных ВРИ в зоне не заменяет установленный ВРИ участка.</p>
       <details class="checkImport"><summary>Взять сведения из документа</summary>
        <div class="importInner"><p class="hint">Выберите XML выписки ЕГРН, текстовый PDF, JSON или TXT. Можно вставить строки из карточки НСПД. Файлы читаются только здесь, оригинал не сохраняется.</p>
        <input type="file" id="proofFile" accept=".pdf,.xml,.json,.geojson,.txt" aria-label="Документ об участке">
        <textarea id="proofText" rows="4" placeholder="Кадастровый номер&#10;Категория земель&#10;Вид разрешённого использования" aria-label="Сведения о земле"></textarea>
        <button class="secondary" type="button" id="useText">Разобрать текст</button><p class="hint" id="parseState" role="status"></p></div>
       </details>
       <div class="netCols">${input('category','Категория земли',item.category,'list="categoryHints" maxlength="180" placeholder="Уточните категорию"')}${input('zone','Территориальная зона',item.zone,'maxlength="80" placeholder="По ПЗЗ или ГПЗУ"')}</div>
       <datalist id="categoryHints">${Object.values(logic.categories).map(x=>`<option value="${x}"></option>`).join('')}</datalist>
       ${input('vri','Установленный ВРИ',item.vri,'list="vriHints" maxlength="300" placeholder="Точное название или код"')}
       <datalist id="vriHints">${Object.entries(logic.useLabels).map(([key,label])=>`<option value="${key} · ${label}"></option>`).join('')}</datalist>
       <div class="netCols"><label class="field">Источник сведений${select('source',sources,item.source)}</label>${dayField('date','Дата сверки',item.date)}</div>
       <section class="utilityProofs">${['gas','water'].map(k=>netEditor(r,data,item,k,refs)).join('')}</section>
       <p class="hint">Мощности района, программа газификации и соседняя труба не гарантируют врезку. ТУ описывают условия, фактическое подключение подтверждает акт. Данные о документах вносите после проверки оригинала.</p>
       <div class="saveProof"><p id="checkError" role="alert"></p><div class="spread"><button class="ghost" type="button" id="resetProof">${records.has(r.id)?'Удалить сверку':'Отмена'}</button><button type="submit" class="primary">Сохранить</button></div></div>
    </form>`,'checkDialog');
    const form=document.getElementById('checkForm'),el=name=>form.elements.namedItem(name),find=id=>form.querySelector('#'+id);
    const value=name=>el(name).value.trim(),put=(name,v)=>el(name).value=v||'';
    const network=k=>({state:value(k),date:value(k+'Date'),until:value(k+'Until')});
    const current=()=>({cad:value('cad'),vri:value('vri'),category:value('category'),zone:value('zone'),source:value('source'),date:value('date'),gas:network('gas'),water:network('water')});
    function repaint(){
      const v=current(),updated=logic.screening(r,v);
      const item=updated.land;
      find('landVerdict').innerHTML=`<b class="checkVerdict ${item.state}">${esc(item.label)}</b>
      <p>${esc(item.reason)}</p>
      <small>${esc(docLabel(updated))}${updated.vri?' · '+esc(updated.vri):''}${updated.category?' · '+esc(updated.category):''}</small>
      ${updated.mismatch?'<p class="warn">В объявлении и сведениях о земле есть расхождение.</p>':''}`;
      find('copyCad').disabled=!logic.cadOf(value('cad'));
      const next=linksFor(r,logic.cadOf(value('cad')));
      find('landLinks').innerHTML=sourceLinks(next.about);
      for(const k of ['gas','water']){
         find(k+'Links').innerHTML=sourceLinks(next[k]);
         find(k+'Dates').hidden=v[k].state==='none';
         el(k+'Date').required=v[k].state!=='none';
         el(k+'Date').disabled=v[k].state==='none';
         el(k+'Until').closest('label').hidden=v[k].state!=='tu';
         el(k+'Until').disabled=v[k].state!=='tu';
         el(k+'Until').min=value(k+'Date');
         find(k+'State').textContent=updated[k].label;
      }
    }
    let attempt=0,validatedNumber='';
    const say=(msg,warn=false)=>{find('parseState').textContent=msg;find('parseState').classList.toggle('warn',warn)};
    async function extract(file){
       const ticket=++attempt;
       say('Читаю сведения на устройстве…');
       form.querySelector('button[type=submit]').disabled=true;
       try{
          const text=file?await readFile(file):find('proofText').value;
          if(!form.isConnected||ticket!==attempt)return;
          const info=logic.parse(text,priorNum||item.cad||value('cad'));
          validatedNumber=info.cad;
          if(info.cad)put('cad',info.cad);
          for(const k of ['category','vri','zone'])put(k,info[k]);
          put('source',info.origin||'manual');put('date',logic.today());
          say('Заполнены поля ниже. '+(info.cad?'Номер найден. ':'В документе нет номера. ')+(!info.origin?'Укажите источник. ':'')+'Сверьте значения перед сохранением.');
          find('proofText').value='';
          repaint();
       }catch(err){
          if(form.isConnected&&ticket===attempt)say(/[\u0400-\u04FF]/.test(err.message)?err.message:'Формат не распознан. Вставьте текст нужных строк.',true);
       }finally{
          if(form.isConnected&&ticket===attempt){form.querySelector('button[type=submit]').disabled=false;find('proofFile').value=''}
       }
    }
    find('proofFile').onchange=e=>{const f=e.target.files[0];if(f)extract(f)};
    find('useText').onclick=()=>extract();
    find('copyCad').onclick=async e=>{
      const b=e.currentTarget;
      try{await navigator.clipboard.writeText(logic.cadOf(value('cad')));b.textContent='Скопировано'}
      catch{el('cad').select();b.textContent='Выделено'}
    };
    form.oninput=event=>{
       if(event.target.name==='cad')find('copyCad').textContent='Скопировать';
       find('checkError').textContent='';repaint();
    };
    form.onchange=repaint;
    let confirmClear=false;
    find('resetProof').onclick=e=>{
       if(!records.has(r.id)){form.closest('dialog').close();return}
       if(!confirmClear){confirmClear=true;e.currentTarget.textContent='Точно удалить?';return}
       finalize(null);
    };
    function finalize(v){
       if(v)records.set(r.id,logic.sanitized(v));else records.delete(r.id);
       cache.delete(r);
       const kept=store(key,Object.fromEntries(records));
       form.closest('dialog').close();changed(r);
       toast(kept?(v?'Сверка сохранена в этом браузере':'Сверка удалена'):'Хранилище недоступно. Изменения видны только во вкладке.',4200);
    }
    form.onsubmit=event=>{
       event.preventDefault();
       const v=current(),cad=logic.cadOf(v.cad),bad=msg=>{find('checkError').textContent=msg};
       if(v.cad&&!cad)return bad('Проверьте четыре части кадастрового номера.');
       if([priorNum,validatedNumber,item.cad].some(num=>num&&num!==cad))return bad('Номер отличается от исходной записи. Сверьте объект.');
       if(v.source!=='manual'&&(!cad||!v.date||(!v.category&&!v.vri&&!v.zone)))return bad('Для источника нужны кадастровый номер, дата и сведения о земле.');
       if(!cad&&[v.gas,v.water].some(n=>n.state!=='none'))return bad('Укажите номер участка, к которому относятся документы на сети.');
       if(!cad&&!v.category&&!v.vri&&!v.zone)return bad('Добавьте номер или сведения о земле.');
       finalize(v);
    };
    repaint();
 }
 function bulk(goBack){
    const index=new Map();
    for(const r of db.cards){
       const num=state(r).cad;
       if(!num)continue;
       if(!index.has(num))index.set(num,[]);
       index.get(num).push(r);
    }
    dialog('Сверка по номерам',`<form class="form checkEdit" id="batchForm" autocomplete="off">
      <p class="hint">${index.size?'В подборке уникальных номеров · '+index.size+'. Сопоставление по полному номеру. По адресу или соседней метке данные не переносятся.':'В карточках пока нет кадастровых номеров. Внесите номер в разделе «Земля и сети» нужного участка или импортируйте объявление с номером.'}</p>
      ${index.size?`<label class="field">XML выписки, JSON, PDF или TXT<input type="file" id="batchFiles" accept=".xml,.json,.geojson,.pdf,.txt" multiple></label>
      <div class="netCols"><label class="field">Источник сведений${select('source',sources,'manual')}</label>${dayField('date','Дата сверки',logic.today())}</div>
      <p class="hint">Выберите документы из одного источника. Для XML выписки определяется ЕГРН. Проверьте сведения перед сохранением. Обновление заменяет категорию, ВРИ и зону, сохраняя записи на сети.</p>
      <div role="status" class="batchResults"></div>`:''}
      <div class="spread quickFoot"><button type="button" class="ghost" id="batchReturn">К фильтрам</button>${index.size?'<button type="submit" class="primary" disabled>Сохранить</button>':''}</div>
    </form>`,'checkDialog');
    const form=document.getElementById('batchForm');
    form.querySelector('#batchReturn').onclick=goBack;
    if(!index.size)return;
    const results=form.querySelector('.batchResults'),files=form.querySelector('#batchFiles'),save=form.querySelector('[type=submit]');
    let candidates=[],ticket=0;
    const selected=()=>[...form.querySelectorAll('[name=take]:checked')].map(el=>candidates[+el.value]).filter(Boolean);
    const update=()=>{
       const n=selected().length;save.disabled=!n;save.textContent='Сохранить · '+n;
    };
    form.elements.date.required=true;
    files.onchange=async()=>{
       const turn=++ticket;save.disabled=true;candidates=[];
       results.textContent='Читаю документы локально…';
       const inputs=Array.from(files.files);
       if(inputs.length>50||inputs.reduce((sum,f)=>sum+f.size,0)>60000000){
          results.textContent='Выберите до 50 документов общим размером до 60 МБ.';return;
       }
       const byNum=new Map(),errors=[];
       for(const [i,file] of inputs.entries()){
          try{
             const input=await readFile(file);
             if(!form.isConnected||turn!==ticket)return;
             const entries=logic.parseBatch(input,index.keys());
             if(!entries.length)errors.push('Файл '+(i+1)+' · нет совпавших номеров.');
             for(const row of entries){
                if(!byNum.has(row.cad))byNum.set(row.cad,[]);
                byNum.get(row.cad).push(row);
             }
          }catch{errors.push('Файл '+(i+1)+' · не удалось выделить поля. Сверьте через карточку участка.')}
       }
       if(!form.isConnected||turn!==ticket)return;
       for(const [num,rows] of byNum){
          if(rows.length!==1){errors.push(num+' · найдено несколько записей, проверьте вручную.');continue}
          for(const r of index.get(num))candidates.push({r,row:rows[0]});
       }
       results.innerHTML=errors.map(m=>`<p class="hint warn">${esc(m)}</p>`).join('')+
          candidates.map(({r,row},i)=>{
            const seen=records.has(r.id);
            return `<label class="takeRow"><input name="take" value="${i}" type="checkbox" ${seen?'':'checked'}>
             <span><b>${esc(r.address)}</b> · ${esc(row.cad)}<small>${esc(row.category||'Нет категории')} · ${esc(row.vri||'Нет ВРИ')} ${esc(row.zone)}</small>
             ${seen?'<small class="warn">Есть сохранённые сведения. Отметьте для замены.</small>':''}</span></label>`;
          }).join('');
       update();
    };
    results.onchange=update;
    form.onsubmit=e=>{
       e.preventDefault();const list=selected();
       if(!list.length||!logic.validDay(form.elements.date.value))return;
       for(const {r,row} of list){
          if(state(r).cad!==row.cad)continue;
          records.set(r.id,logic.sanitized({...records.get(r.id),...row,source:row.origin||form.elements.source.value,date:form.elements.date.value}));
          cache.delete(r);
       }
       const kept=store(key,Object.fromEntries(records));
       form.closest('dialog').close();changed(list[0].r);
       toast(kept?'Обновлено карточек · '+list.length:'Изменения видны только в этой вкладке.',4000);
    };
 }

 return {state,match,active,filters,quick,readFilters,summary,rowHint,table,edit,utilityLabel};
};
