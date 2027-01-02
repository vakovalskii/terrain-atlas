'use strict';
// Local screening only. Registry records and service documents are separate from ads.
window.landCheck=(()=>{
 const clean=(value,n=200)=>typeof value==='string'?value.replace(/\s+/gu,' ').trim().slice(0,n):'';
 const norm=x=>clean(x,20000).toLowerCase().replace(/ё/g,'е');
 const cadastral=/\b\d{2}\s*:\s*\d{2}\s*:\s*\d{6,7}\s*:\s*\d{1,10}\b/g;
 const idsIn=text=>[...new Set((String(text||'').match(cadastral)||[]).map(x=>x.replace(/\s/g,'')))];
 const cadOf=value=>{const s=clean(value,80).replace(/\s/g,'');return idsIn(s)[0]===s?s:''};
 function numberFromAd(r){
    const main=cadOf(r.cad)||cadOf(r.cadastralNumber);
    if(main)return main;
    const text=r.text||r.description||'',list=idsIn(text);
    if(list.length!==1)return '';
    const before=text.slice(0,text.search(cadastral)).slice(-90).toLowerCase();
    return /(?:кадастр\w*|кадастров|кад\.?|кн\b|номер|участ[ко]|зу)/iu.test(before)&&!/(?:дома|здания|смежного|соседнего)\s*[№:—-]*\s*$/iu.test(before)?list[0]:'';
 }
 const categories={settlement:'Земли населённых пунктов',agri:'Земли сельскохозяйственного назначения'};
 function categoryKind(value){
   const s=norm(value);
   if(!s)return 'unknown';
   if(/населенн[ыо][хг]|поселени[йя]|^знп$/.test(s))return 'settlement';
   if(/сельскохозяйствен|сельхоз|с[\/-]х назнач|^сх$/.test(s))return 'agri';
   return 'other';
 }
 const useLabels={
    '2.1':'Для индивидуального жилищного строительства',
    '2.2':'ЛПХ на приусадебном участке',
    '1.16':'ЛПХ на полевом участке',
    '13.1':'Ведение огородничества',
    '13.2':'Ведение садоводства',
    '1.5':'Садоводство как сельхозпроизводство'
 };
 function useKind(value){
   const s=norm(value);
   const codes=[...new Set(s.match(/(?<![\d.])\d{1,2}\.\d+(?:\.\d+)*(?![\d.])/g)||[])];
   if(!s)return 'unknown';
   const hit=new Set();
   if(/индивидуальн[а-я]* жилищн|^ижс$|(?:^|\s)ижс(?:\s|$)/.test(s))hit.add('2.1');
   if(/полево[ейм]|полевых|полевом|полевой участок/.test(s)&&/лпх|подсобн/.test(s))hit.add('1.16');
   if(/приусадебн/.test(s)&&/лпх|подсобн/.test(s))hit.add('2.2');
   if(/огородничеств|огородный земельный участок/.test(s))hit.add('13.1');
   if(/ведени[ея] садоводства|садовый земельный участок/.test(s))hit.add('13.2');
   if(/не допуска|запрещ|кроме|иные виды|возможные виды|условно разреш|допускаемые виды|допустимые виды|вспомогательн/.test(s))return 'ambiguous';
   for(const c of codes)hit.add(c);
   return hit.size>1?'ambiguous':(hit.values().next().value||'other');
 }
 function judge(category,vri){
   const c=categoryKind(category),u=useKind(vri);
   const answer=(state,label,reason)=>({state,label,reason,categoryKind:c,use:u});
   if(!vri)return answer('unknown','Уточнить ВРИ','Нужен установленный вид использования конкретного участка. Одна категория земли ничего не решает.');
   if(u==='ambiguous')return answer('review','Сверить ВРИ','Есть несколько видов, оговорки или расхождение кода и текста. Проверьте выписку и регламент.');
   if(u==='1.16')return answer('stop','Полевое ЛПХ','При таком ВРИ строительство дома не предусмотрено. Проверьте, что это именно полевой участок.');
   if(u==='13.1')return answer('stop','Огородничество','Этот ВРИ не предусматривает жилой дом. Проверьте актуальную выписку ЕГРН.');
   if(u==='1.5'||/^(?:для )?(?:ведения )?(?:сельскохозяйственного производства|сельхозпроизводства|растениеводства|сенокошения|выпаса скота)$/.test(norm(vri)))
      return answer('stop','Сельхозпроизводство','Не соответствует цели покупки участка для обычного дома ИЖС при текущем ВРИ. Специальные режимы требуют своей проверки.');
   if(u==='2.1'&&c==='settlement')return answer('izhs','ИЖС по ВРИ','Назначение соответствует цели. Перед покупкой проверьте ГПЗУ, ограничения, границы и отступы.');
   if(u==='2.1')return answer('review','Сверить категорию','Для ИЖС проверьте категорию земли по свежей выписке ЕГРН. В данных есть пробел или расхождение.');
   if(u==='13.2')return answer('review','Садовый участок','Проверьте территориальную зону, градостроительный регламент и ограничения для жилого дома. Одного слова «садоводство» мало.');
   if(u==='2.2')return answer('review','Приусадебное ЛПХ','Проверьте границу населённого пункта, ПЗЗ и ГПЗУ. Это отдельный вид использования.');
   return answer('review','Проверить назначение','Уточните полный ВРИ, его код и градостроительные ограничения. Похожее название не подтверждает ИЖС.');
 }
 const networks={
    unknown:'Нет сведений', untyped:'Неясен источник воды', listed:'Упомянута сеть', plan:'В перспективе', option:'Возможно подключение', local:'Скважина или колодец',
    near:'Сеть рядом', input:'Подвод к участку', claim:'Заявлено подключение', village:'Сеть в посёлке',
    no:'Сети нет по описанию', risk:'Уточнить врезку', act:'Акт подключения', tu:'Техусловия', denied:'Ответ об отказе',
    expired:'Срок ТУ истёк', check:'Сведения расходятся'
 };
 const evidence={none:'Нет документа',tu:'Выданы технические условия',act:'Есть акт подключения',denied:'Получен отказ'};
 const sources={manual:'Ручная запись',nspd:'НСПД',egrn:'Выписка ЕГРН',region:'ГИСОГД / ГПЗУ',demo:'Учебный пример',ad:'По объявлению'};
 const validDay=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().startsWith(v);
 const days=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow'});
 const today=()=>days.format(new Date());
 function adNetwork(r,key){
   const water=key==='water';
   const name=norm(r[key]);
   const text=norm(r.text||r.description);
   const local=/скважин|колод(?:ец|ц)/.test(name);
   if(water&&!/центральн|магистральн/.test(name)&&/по границе|на границе|проведена|заведена|подключена|сеть рядом/.test(name)){
      if(/возможн[а-я]* подключи[а-я ]{0,12}к городскому трубопроводу/.test(text))return 'option';
      if(!/водопровод|(?:городск[а-я]*|централ[а-я]*|магистральн[а-я]*|центр\.)[ —:.-]{1,5}(?:холодн[а-я]* )?вод|водоснабжение[ :—-]*централ/.test(text))return 'untyped';
   }
   if(/высокое давление|высокого давления|был в доме|к хозблоку|старого дома/.test(name))return 'risk';
   if(/(?:нет|отсутствует)$|^(?:без газа|нет сети)$/.test(name))return 'no';
   if(/обещан|планиру|перспектив|по программе/.test(name))return 'plan';
   if(/возможно|или скважина|техусловия|узел для подключен/.test(name))return 'option';
   if(/в кп|в поселк|сети поселка/.test(name))return 'village';
   if(/границ|рядом|по улице/.test(name))return 'near';
   if(/подведен|к участку|по участку|газ на участке/.test(name))return 'input';
   if(/заведен|проведен|подключен|в доме/.test(name))return 'claim';
   if(water&&local)return 'local';
   if(/центральн|магистральн/.test(name))return 'listed';
   const fragments=text.split(/[.!?;\n]/).filter(x=>(water?/водопровод|водоснабжени|центральн[а-я ]{0,10}вод[аыу]|вод[аыу][ \-—]*центральн|скважин|колод(?:ец|ц)/:/(?:^|[^а-я])газ(?:а|у|ом|опровод|ификац|ифиц|[^\p{L}]|$)/u).test(x));
   const values=new Set();
   for(const f of fragments){
      const target=water?'(?:водопровод[а-я]*|водоснабжени[а-я]*|центральн[а-я ]{0,10}вод[аыу]|вод[аыу][ —-]*центральн[а-я]*)':'(?:газ(?:а|у|ом)?|газопровод[а-я]*)';
      const around=(pattern,len=26)=>new RegExp('(?:'+target+'[^,;]{0,'+len+'}(?:'+pattern+')|(?:'+pattern+')[^,;]{0,'+len+'}'+target+')','u').test(f);
      if(around('(^|[^а-я])нет(?![а-я])|отсутствует|без возможности|невозможн',14))values.add('no');
      else if(around('высокого давления|охранная зона'))values.add('risk');
      else if(around('планир|перспектив|обеща|будет|ожидается|проект|программ|готовится'))values.add('plan');
      else if(around('не подключ|не подвед|не заведен|не провед'))values.add('check');
      else if(around('возможн|можно|услови[яй]|подключени[еяю]|подключить',40))values.add('option');
      else if(around('заведен|подключен(?!и)|проведен(?!и)|в доме'))values.add('claim');
      else if(around('подведен|на участке|по участку'))values.add('input');
      else if(around('рядом|по улице|границ|вдоль|у участка'))values.add('near');
      if(water&&/скважин|колод(?:ец|ц)/.test(f)&&!/бурить|требуется|нужно|предстоит|возможн/.test(f))values.add('local');
   }
   if(values.has('risk'))return 'risk';
   if(!values.size)return !water&&r.gasNear?'near':'unknown';
   if(values.size>1&&values.has('no')&&values.has('local')&&values.size===2)return 'local';
   return values.size===1?[...values][0]:'check';
 }

 const tuple=v=>['act','denied','tu'].includes(v);
 function account(raw){
    const state=tuple(raw?.state)&&validDay(raw?.date)?raw.state:'none';
    return {state,date:state==='none'?'':raw.date,until:state==='tu'&&validDay(raw?.until)?raw.until:''};
 }
 function sanitized(v){
    const record={cad:cadOf(v?.cad),vri:clean(v?.vri,300),category:clean(v?.category,180),zone:clean(v?.zone,80),source:['manual','nspd','egrn','region'].includes(v?.source)?v.source:'manual',date:validDay(v?.date)?v.date:'',gas:account(v?.gas),water:account(v?.water)};
    if(!record.cad||!record.date)record.source='manual';
    return record;
 }
 function screening(r,record,day=today()){
   const item=record?sanitized(record):null;
   const cad=item?.cad||numberFromAd(r);
   const ownLand=!!(item?.category||item?.vri);
   const category=ownLand?item.category:(r.demo?r.exampleLand?.category:r.landCategory)||'';
   const vri=ownLand?item.vri:(r.demo?r.exampleLand?.vri:r.sellerVri)||'';
   const source=item?.vri||item?.category?item.source:r.demo?'demo':'ad';
   const land=judge(category,vri);
   if((source==='ad'||source==='manual')&&['stop','izhs'].includes(land.state)){
     const explanation=land.label;
     land.state='review';land.label='Сверить ВРИ';land.reason=explanation+' указано без подтверждённого источника. Сверьте сведения по кадастровому номеру.';
   }
   const utility=(key)=>{
       const proof=item?.[key],ad=adNetwork(r,key);
       let state=proof?.state&&proof.state!=='none'?proof.state:ad;
       if(state==='tu'&&proof.until&&proof.until<day)state='expired';
       return {state,label:networks[state],ad,document:!!proof&&proof.state!=='none',
           available:(['claim','near','input','act','tu'].includes(state)||(key==='water'&&state==='listed'))};
   };
   const gas=utility('gas'),water=utility('water');
   const mismatch=r.usageConflict||r.purpose==='ИЖС'&&vri&&land.use!=='2.1'&&land.use!=='unknown'||r.purpose&&r.purpose!=='ИЖС'&&land.use==='2.1';
   return {cad,land,vri,category,source,zone:item?.zone||'',date:item?.date||'',gas,water,mismatch:!!mismatch};
 }
 function match(row,filters){
    const {land,gas,water}=row;
    const landFits={'':true,eligible:land.state!=='stop',izhs:land.state==='izhs'&&!row.mismatch,review:land.state==='review'||land.state==='unknown'||row.mismatch,stop:land.state==='stop',agri:land.categoryKind==='agri',cad:!!row.cad,conflict:row.mismatch};
    const netFits=(n,rule)=>!rule||({
       available:n.available,doc:['tu','act'].includes(n.state),act:n.state==='act',near:['near','input'].includes(n.state),
       unclear:['unknown','untyped','check','risk','plan','option','village','expired','listed'].includes(n.state),no:['denied','no'].includes(n.state),
       local:n.state==='local',denied:n.state==='denied'
    })[rule];
    return !!(landFits[filters.landRule||'']&&netFits(gas,filters.gasRule)&&netFits(water,filters.waterRule));
 }
 const landRules={'':'Все участки',eligible:'Скрыть неподходящий ВРИ',izhs:'ИЖС на землях поселений',review:'Нужна проверка',stop:'Не для обычного дома',agri:'Сельхозземли',cad:'Есть кадастровый номер',conflict:'Расхождение с объявлением'};
 const netRules={'':'Любые сведения',available:'Сеть, подвод или документ',doc:'Есть ТУ или акт',act:'Только акт подключения',near:'Сеть рядом или подведена',unclear:'Нужно уточнить',no:'Сети нет или получен отказ',denied:'Есть отказ оператора'};
 const rules={landRule:landRules,gasRule:netRules,waterRule:{...netRules,local:'Скважина или колодец'}};
 const names={landRule:'Земля под дом',gasRule:'Магистральный газ',waterRule:'Центральная вода'};
 function checkSize(f,n,field){
    const t=clean(f,n+1);
    if(t.length>n)throw Error('Слишком длинное поле «'+field+'». Оставьте одну строку из документа.');
    return t;
 }
 function parsed(cad,category,vri,zone,origin=''){
    const result={cad:cadOf(cad),category:checkSize(category,180,'Категория'),vri:checkSize(vri,300,'ВРИ'),zone:checkSize(zone,80,'Зона'),origin};
    if(!result.category&&!result.vri&&!result.zone)throw Error('Не найдены категория, установленный ВРИ или зона. Вставьте строки с названиями полей или заполните их вручную.');
    if(cad&&!result.cad)throw Error('Проверьте формат кадастрового номера в документе.');
    return result;
 }
 function chooseRecord(rows,expected){
   const relevant=expected?rows.filter(x=>x.cad===expected):rows;
   if(!relevant.length&&expected&&rows.length)throw Error('Документ относится к другому кадастровому номеру. Данные не изменены.');
   if(relevant.length!==1)throw Error('Выберите один участок. Если объектов несколько, сначала укажите его кадастровый номер.');
   return relevant[0];
 }
 function fromXML(text,expected){
    if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('Нужен XML выписки без внешних описаний.');
    const doc=new DOMParser().parseFromString(text,'application/xml');
    const all=(node,tag)=>Array.from(node.getElementsByTagNameNS('*',tag));
    if(all(doc,'parsererror').length)throw Error('XML не читается. Проверьте формат файла.');
    const sub=(node,tag)=>all(node,tag)[0];
    const val=(node,tag)=>sub(node,tag)?.textContent?.trim()||'';
    const land=all(doc,'land_record');
    if(!land.length)throw Error('В XML нет раздела land_record земельного участка.');
    const list=land.map(node=>({node,cad:cadOf(val(sub(node,'common_data')||node,'cad_number'))}));
    const read=({node,cad})=>{
    const params=sub(node,'params')||node,cat=sub(params,'category'),usage=sub(params,'permitted_use')||params;
    const values=all(usage,'permitted_use_established');
    if(values.length>1)throw Error('В записи несколько установленных ВРИ. Сопоставьте их вручную.');
    const use=values[0]||usage;
    const type=sub(use,'land_use')||sub(use,'land_use_mer')||sub(use,'land_use_type');
    const vri=val(use,'by_document')|| (type&&val(type,'value'))||'';
    return parsed(cad,cat&&val(cat,'value'),vri,'','egrn');
    };
    return expected instanceof Set?list.filter(x=>expected.has(x.cad)).map(read):read(chooseRecord(list,expected));
 }
 function fromJSON(text,expected){
    let object;
    try{object=JSON.parse(text)}catch{throw Error('Файл JSON не читается.')}
    const list=Array.isArray(object)?object:object?.type==='FeatureCollection'?object.features:[object];
    if(!Array.isArray(list)||list.length>10000)throw Error('Нужен один объект или небольшая коллекция участков.');
    const fields=list.filter(o=>o&&typeof o==='object').map(o=>{
       const props=o.properties||o,p=props.options||props;
       const cad=p.cad||p.cad_num||p.cad_number||p.cadastral_number||props.cadNumber||props.label||'';
       return {cad:cadOf(cad),raw:cad,p};
    });
    const read=({raw,p})=>{
    return parsed(raw,p.category||p.category_type||p.land_category,p.vri||p.permitted_use_established_by_document||p.permitted_use||p.land_use,p.zone||p.territorial_zone);
    };
    return expected instanceof Set?fields.filter(x=>expected.has(x.cad)).map(read):read(chooseRecord(fields,expected));
 }
 function fromText(text,expected){
    const lines=text.replace(/\u00a0/g,' ').replace(/\r/g,'\n').split('\n').map(l=>l.trim()).filter(Boolean);
    const numbers=idsIn(text);
    if(numbers.length>1)throw Error('В тексте несколько кадастровых номеров. Скопируйте только поля одного участка.');
    if(expected&&numbers.length&&numbers[0]!==expected)throw Error('Кадастровый номер не совпадает с выбранным участком.');
    const matchers={
      category:/^(?:категория\s+(?:земли|земель(?:ного участка)?|земельной площади)|категория)\s*(?:[:—–-]\s*|\s+|$)/iu,
      vri:/^(?:вид(?:ы)?\s+разреш[её]нного\s+использования(?:\s+(?:земельного участка|по документу|по классификатору))?|разреш[её]нное использование(?:\s+по документу)?|ВРИ(?:\s+по документу)?)\s*(?:[:—–-]\s*|\s+|$)/iu,
      zone:/^(?:территориальная зона|код территориальной зоны|индекс территориальной зоны)\s*(?:[:—–-]\s*|\s+|$)/iu
    };
    const out={};
    for(const [key,re] of Object.entries(matchers)){
       for(const [i,line] of lines.entries()){
         if(!re.test(line))continue;
         const value=line.replace(re,'').trim()||lines[i+1]||'';
         if(!value||/^(?:сведения отсутствуют|нет данных|не установлено|кадастров|адрес|собственник|площадь|местоположение|правообладател|основные виды)/iu.test(value)||value.includes(':')||Object.values(matchers).some(test=>test.test(value)))continue;
         if(out[key]&&norm(value)!==norm(out[key]))throw Error('В тексте несколько значений одного поля. Оставьте только запись выбранного участка.');
         out[key]=value;
       }
    }
    return parsed(numbers[0],out.category,out.vri,out.zone);
 }
 function parse(text,expected=''){
   const content=String(text||'').trim();
   if(content.length>6000000)throw Error('Выберите выписку об одном участке размером до 6 МБ текста.');
   if(expected&&!cadOf(expected))throw Error('Исправьте кадастровый номер перед сверкой.');
   expected=cadOf(expected);
   return content.startsWith('<')?fromXML(content,expected):/^[\[{]/.test(content)?fromJSON(content,expected):fromText(content,expected);
 }
 function parseBatch(text,numbers){
    const content=String(text||'').trim(),expected=new Set(numbers);
    if(content.length>6000000)throw Error('Слишком большой файл. Выберите меньшую выписку.');
    if(content.startsWith('<'))return fromXML(content,expected);
    if(/^[\[{]/.test(content))return fromJSON(content,expected);
    const row=fromText(content,'');
    return row.cad&&expected.has(row.cad)?[row]:[];
 }
 return {parseBatch,clean,numberFromAd,cadOf,idsIn,categoryKind,categories,useKind,useLabels,judge,adNetwork,networks,evidence,sources,sanitized,screening,match,names,rules,parse,today,validDay};
})();
