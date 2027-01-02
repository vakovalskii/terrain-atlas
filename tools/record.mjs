/* Запись только страницы демо в отдельном экземпляре Chromium без доступа к рабочему столу. */
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import fs from 'node:fs';
import assert from 'node:assert/strict';

import {startLocalServer} from './local-server.mjs';
const phone=process.argv[2]==='mobile';
const width=phone?432:1600,height=phone?768:900,scale=phone?2.5:1,rate=30;
const sleep=ms=>new Promise(ok=>setTimeout(ok,ms));
const kind=process.argv[2]||'terrain';
assert(['terrain','selection','import','checks','mobile','cadastre'].includes(kind));
const folder='work/'+kind;
fs.mkdirSync(folder,{recursive:true});
fs.mkdirSync('media',{recursive:true});
const start=phone||kind==='terrain'?'#heights':'';
const shell=`<!doctype html><html lang="ru"><meta charset="utf-8">
<style>
@font-face{font-family:Inter;src:url('/fonts/inter-cyrillic-wght-normal.woff2');unicode-range:U+0400-052F}
@font-face{font-family:Inter;src:url('/fonts/inter-latin-wght-normal.woff2')}
*{box-sizing:border-box}body{margin:0;color:white;background:#07332d;font-family:Inter,Arial,sans-serif}iframe{display:block;width:100%;height:818px;border:0}
footer{height:82px;display:flex;align-items:center;gap:19px;padding:0 36px;position:relative}
#scene{background:#b7f1cc;color:#073c2d;font-weight:680;font-size:20px;border-radius:12px;padding:8px 14px;font-variant-numeric:tabular-nums}
#subtitle{font-size:26px;font-weight:540;letter-spacing:-.6px}
aside{font-size:17px;font-weight:500;color:#c7e3d5;margin-left:auto;display:flex;gap:13px;align-items:center}
aside b{border:1px solid #5c907c;color:#c1f0d1;font-size:15px;border-radius:24px;letter-spacing:1px;padding:7px 12px}
#pointer{position:fixed;pointer-events:none;top:-3px;left:-4px;z-index:10;transform:translate(1200px,645px);filter:drop-shadow(1px 2px 3px #17362b80)}
#click{width:18px;height:18px;position:absolute;top:3px;left:4px;margin:-9px;background:#ec6828aa;border:2px solid #fff;border-radius:50px;opacity:0}
@media(max-width:1100px){
 html{overflow:hidden}
 body{overflow:hidden;width:${width}px;height:${height}px;transform-origin:0 0;transform:scale(${scale})}
 iframe{height:692px}
 footer{height:76px;padding:0 17px 0 19px;gap:13px}
 #scene{font-size:15px;border-radius:10px;padding:7px 9px}
 #subtitle{font-size:17px;font-weight:590;letter-spacing:-.35px;line-height:1.27;max-width:272px}
 aside{font-size:0;gap:0}
 aside b{padding:6px 7px;font-size:10px;letter-spacing:.6px}
 #pointer svg{display:none}
 #pointer{filter:none}
 #click{width:25px;height:25px;margin:-12.5px;border-width:1.6px}
}
</style><iframe src="/${start}" title="Дубровицы"></iframe>
<footer><div id="scene"></div><div id="subtitle"></div><aside>Дубровицы · Московская область<b>ДЕМО</b></aside></footer>
<div id="pointer"><div id="click"></div><svg width="34" height="38" viewBox="0 0 34 38"><path d="M4 3L28 23L16 24L9 34Z" stroke="#fff" stroke-width="3" fill="#152e2b" stroke-linejoin="round"/></svg></div></html>`;
let frameMeta=[];
if(process.argv.includes('--encode-only')){
 frameMeta=JSON.parse(fs.readFileSync(folder+'/frames.json','utf8'));
}else{
const browser=await chromium.launch({headless:true,args:['--enable-gpu','--enable-webgl','--disable-background-networking',...(process.platform==='darwin'?['--use-angle=metal']:[])]});
let queued=Promise.resolve(),dropped=0;
const failures=[];
let server;
try{
 server=await startLocalServer();
 const root=server.url;
 const page=await browser.newPage({viewport:{width:width*scale,height:height*scale},hasTouch:phone,locale:'ru-RU',serviceWorkers:'block'});
 await page.route('**/*',r=>{
   const u=r.request().url();
   if(u===root+'screen')return r.fulfill({contentType:'text/html; charset=utf-8',body:shell});
   if(u.startsWith(root))return r.continue();
   failures.push('Unexpected external request');return r.abort();
 });
 page.on('pageerror',e=>failures.push(e.message));
 page.on('response',r=>{if(r.status()>=400)failures.push('HTTP '+r.status())});
 await page.goto(root+'screen');
 const app=page.frames().find(f=>f.parentFrame());
 const at=s=>app.locator(s).first();
 await at('#rows .openRow').waitFor({state:phone?'attached':'visible'});
 assert(await app.evaluate(()=>window.LAND.demo===true&&window.LAND.geo.name==='Дубровицы'&&window.LAND.cards.every(r=>r.demo)));
 await app.waitForFunction(()=>!!document.querySelector('canvas')&&!document.querySelector('#flat:not([hidden])')&&document.querySelectorAll('.pin').length>2);
 if(kind==='cadastre'){
    // Enter fictional numbers in an isolated browser. No registry is contacted.
    for(const id of [101,103,106,109,112]){
       await at('#rows [data-open="'+id+'"]').click();
       await at('.cadSpot').click();
       await at('#checkForm [name=cad]').fill('00:00:0000000:'+id);
       await at('#checkForm button[type=submit]').click();
       await at('#details [data-action=back]').click();
    }
    await at('#rows').evaluate(el=>el.scrollTop=0);
    await at('#toast').waitFor({state:'hidden'});
 }
 await app.evaluate(()=>document.fonts.ready);
 await page.evaluate(()=>document.fonts.ready);
 await sleep(2300);
 const scene=async(no,subtitle)=>{
    console.log(kind,no,subtitle);
    await page.evaluate(([no,txt])=>{
       const el=document.querySelector('#subtitle');
       el.textContent=txt;
       document.querySelector('#scene').textContent=String(no).padStart(2,'0');
       el.animate([{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:200});
    },[no,subtitle]);
 };
 const shot=async n=>page.screenshot({path:folder+'/stage-'+n+'.png'});
 async function move(x,y,duration=570){
    await page.evaluate(async ([x,y,ms])=>{
       const ptr=document.getElementById('pointer');
       const to='translate('+Math.round(x)+'px,'+Math.round(y)+'px)';
       const a=ptr.animate([{transform:getComputedStyle(ptr).transform},{transform:to}],{duration:ms,easing:'cubic-bezier(.23,.65,.37,1)',fill:'both'});
       await a.finished;ptr.style.transform=to;a.cancel();
    },[x,y,duration]);
    await page.mouse.move(x,y);
 }
 async function press(x,y){
    await page.evaluate(()=>document.getElementById('click').animate([{opacity:1,transform:'scale(0.45)'},{opacity:.72,transform:'scale(2.7)'},{opacity:0,transform:'scale(3.3)'}],{duration:420}));
    await page.mouse.click(x,y);await sleep(450);
 }
 async function click(s,f=.5){
    const l=at(s);
    await l.waitFor({state:'visible',timeout:6500});
    const position=await l.boundingBox();
    if(position.y<0||position.y+position.height>810){
      await l.evaluate(el=>el.scrollIntoView({behavior:'smooth',block:'center'}));
      await sleep(800);
    }
    const r=await l.boundingBox();
    const x=r.x+f*r.width,y=r.y+r.height*.5;
    assert(y<818&&y>0,s+' is outside the viewport');
    await move(x,y);await sleep(135);await press(x,y);
 }
 async function sample(x,y){
    await move(x,y);await press(x,y);
    const answer=await at('#heightRead').textContent();
    assert(answer.includes('поверхности'),answer);
    console.log(answer);await sleep(1350);
 }
 async function slider(t){
    const b=await at('#heatOpacity').boundingBox();
    const y=b.y+b.height/2;
    const x=v=>b.x+8+(b.width-16)*v/100;
    const from=Number(await at('#heatOpacity').inputValue());
    await move(x(from),y);await page.mouse.down();
    for(let i=1;i<=26;i++){
       const p=x(from+(t-from)*i/26);
       await page.mouse.move(p,y);
       await page.evaluate(v=>document.getElementById('pointer').style.transform='translate('+v[0]+'px,'+v[1]+'px)',[p,y]);
       await sleep(20);
    }
    await page.mouse.up();await sleep(380);
 }
 const client=await page.context().newCDPSession(page);
 const first={cadastre:'Кадастр на карте · номера и объявления в примере вымышлены',mobile:'Дубровицы · где низины и возвышенности',checks:'Проверяем землю, газ и воду в одном месте',terrain:'Цвет показывает высоту поверхности над уровнем моря',selection:'Дубровицы · 14 вымышленных предложений',import:'Добавляем новые предложения из сохранённого файла'}[kind];
 await scene(1,first);await sleep(300);
 await shot(1);
 client.on('Page.screencastFrame',event=>{
     const ts=event.metadata.timestamp;
     const prev=frameMeta.at(-1);
     if(!prev||ts-prev.ts>0.021){
       const path=folder+'/frame-'+String(frameMeta.length).padStart(5,'0')+'.jpg';
       frameMeta.push({path,ts});
       queued=queued.then(()=>fs.promises.writeFile(path,Buffer.from(event.data,'base64')));
     }else dropped++;
     client.send('Page.screencastFrameAck',{sessionId:event.sessionId}).catch(()=>{});
 });
 await client.send('Page.startScreencast',{format:'jpeg',quality:96,maxWidth:width*scale,maxHeight:height*scale,everyNthFrame:1});
 await sleep(2150);
 if(phone){
    async function touch(selector){
      const target=at(selector);
      await target.waitFor({state:'visible',timeout:6000});
      const safe=await target.evaluate(e=>{
         const r=e.getBoundingClientRect();
         return r.bottom<innerHeight-5&&r.top>0&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      });
      if(!safe){
         await target.evaluate(e=>(e.closest('[data-case]')||e).scrollIntoView({behavior:'smooth',block:'center'}));
         await sleep(810);
      }
      const [x,y]=await target.evaluate(e=>{
         const r=e.getBoundingClientRect();
         return [r.x+r.width/2,r.y+r.height/2];
      });
      assert(y>0&&y<692,selector);
      await page.evaluate(([x,y])=>{
         document.getElementById('pointer').style.transform='translate('+x+'px,'+y+'px)';
         document.getElementById('click').animate([{opacity:1,transform:'scale(.4)'},{opacity:.85,transform:'scale(1.3)'},{opacity:0,transform:'scale(2.4)'}],{duration:465});
      },[x,y]);
      await sleep(150);await page.touchscreen.tap(x*scale,y*scale);await sleep(500);
    }
    await scene(2,'Включаем рельеф в 3D и поворачиваем карту');
    await touch('button[data-mode="3d"]');await sleep(1750);
    assert.equal(await at('#mapArea').getAttribute('data-mode'),'3d');
    await touch('#cw');await sleep(1660);await shot(2);
    await scene(3,'Оставляем участки в двух километрах от центра');
    await touch('#criteria');await sleep(1560);
    assert.equal(await app.locator('#rows .row').count(),4);
    await shot(3);await touch('#rows [data-open="101"]');await sleep(1350);
    await scene(4,'Разворачиваем карточку и смотрим участок');
    await touch('.sheetHandle');await sleep(1480);await shot(4);
    await scene(5,'Выбираем два участка для сравнения');
    await touch('nav [data-page="compare"]');await sleep(1000);
    await touch('[data-pair="101"]');await sleep(650);
    await touch('[data-pair="102"]');await sleep(920);await shot(5);
    await scene(6,'Сравниваем цены, площадь и коммуникации');
    await touch('#phonePair');await sleep(2250);await shot(6);
    assert.equal(await app.locator('.pairNames button').count(),2);
    await at('.pairCompare .modalScroll').evaluate(e=>e.scrollTo({top:399,behavior:'smooth'}));
    await sleep(2100);await shot(7);
    await scene(7,'Возвращаемся к выбранной точке на карте');
    await touch('.pairNames [data-open="102"]');await sleep(1500);
    await touch('#full');await sleep(600);
    await touch('#minus');await touch('#minus');await sleep(490);
    await scene(8,'Смотрим высоту участка и соседних улиц');
    await touch('button[data-mode="height"]');await sleep(1500);
    await shot(8);
 }else if(kind==='terrain'){
    await click('#pinSwitch');await sleep(460);
    await scene(2,'Наклоняем карту в 3D · масштаб рельефа 1×');
    await click('button[data-mode="3d"]');await sleep(2850);
    assert.equal(await at('#tilt').textContent(),'56°');
    await move(1320,660);await shot(2);
    await scene(3,'Высоту в метрах можно узнать нажатием на карту');
    await sample(1010,594);
    await shot(3);
    await sample(1360,303);
    await scene(4,'Вращаем карту и смотрим, где проходит долина реки');
    await click('#cw');await sleep(1250);
    await click('#tilt');await sleep(1600);
    await shot(4);
    await scene(5,'Меняем прозрачность слоя, чтобы рассмотреть дороги');
    await slider(18);await sleep(830);await slider(86);
    await scene(6,'Те же улицы и дома с цветом высот и без него');
    await click('button[data-mode="height"]');await sleep(1510);
    await click('button[data-mode="height"]');await sleep(560);
    await move(1370,641);await sleep(1450);
    assert.equal(await at('#mapArea').getAttribute('data-levels'),'true');
    await shot(6);
 }else if(kind==='selection'){
    await scene(2,'Смотрим участки в пределах двух километров от центра');
    await click('#criteria');await sleep(1400);
    assert.equal(await app.locator('#rows .row').count(),4);
    await shot(2);
    await scene(3,'Открываем карточку и смотрим положение участка');
    await click('#rows [data-open="101"]');await sleep(1600);
    await click('#details [data-like="101"]');await shot(3);
    await scene(4,'Смотрим профиль местности в пределах 500 м от метки');
    await click('#details [data-action="zoomPic"]');await sleep(1700);
    assert.equal(await at('#modal .numberPic').textContent(),'2 / 2');
    await shot(4);await click('#modal [data-action="close"]');
    await scene(5,'Сравниваем цену, коммуникации и отметки высоты');
    await click('nav [data-page="compare"]');await sleep(1050);
    await click('button[data-order="alt"]');await sleep(1320);
    assert.equal(await app.locator('tbody tr').count(),4);
    await shot(5);
    await scene(6,'Сохраняем второй вариант и оставляем только избранное');
    await click('tbody [data-like="102"]');await sleep(380);await click('#favoritesCompare');
    await move(1332,730);await sleep(1950);
    assert.equal(await app.locator('tbody tr').count(),2);
    await shot(6);
 }else if(kind==='cadastre'){
    await click('#cadToggle');await move(1320,670);await sleep(1250);
    await scene(2,'Синие метки — с кадастровым номером, белые — без номера');
    await sleep(1650);await shot(2);
    await click('[data-cad-pick=yes]');await sleep(1100);
    assert.equal(await app.locator('#rows .row').count(),5);
    await scene(3,'Открываем карточку и проверяем источник номера');
    await click('#rows [data-open="101"]');await sleep(1300);await shot(3);
    await click('.cadSpot');await sleep(500);
    await scene(4,'В НСПД можно сверить границы и назначение по номеру');
    assert(await at('#landLinks a').isVisible());
    const a=await at('#landLinks a').boundingBox();
    await move(a.x+a.width/2,a.y+a.height/2);await sleep(1500);await shot(4);
    await click('#modal [data-action=close]');await click('#details [data-action=back]');
    await sleep(820);await click('[data-cad-pick=all]');
    await scene(5,'Где искать землю без объявления · сервисы НСПД');
    await click('[data-action=findLand]');await move(1190,677);await sleep(2180);await shot(5);
    await click('#modal [data-action=close]');
    await scene(6,'Отмечаем место, которое стоит осмотреть');
    await click('#placeAdd');await move(1033,502);await press(1033,502);
    await at('#placeForm [name=reason]').selectOption('check');
    await at('#placeForm [name=note]').pressSequentially('Проверить подъезд и границы',{delay:55});
    await sleep(850);await shot(6);
    await click('#placeForm [type=submit]');
    await scene(7,'Жёлтый флажок — личная заметка. Статус земли ещё неизвестен');
    await move(1330,645);await sleep(2500);await shot(7);
    assert.equal(await app.locator('.placePin').count(),1);
    await click('#fit');await sleep(900);await move(1300,610);await sleep(1600);await shot(8);
 }else if(kind==='checks'){
    await click('#checkShortcut');await sleep(1100);
    await scene(2,'Убираем неподходящие ВРИ и ищем обе сети');
    await click('[data-preset="home"]');await sleep(540);
    await click('[data-preset="both"]');await sleep(1250);
    await shot(2);await click('#applyQuick');await sleep(1100);
    assert.equal(await app.locator('#rows .row').count(),6);
    await scene(3,'В шести примерах упомянуты газ и центральная вода');
    await click('#rows [data-open="101"]');await sleep(1200);
    await at('.checkCard').evaluate(el=>el.scrollIntoView({behavior:'smooth',block:'center'}));await sleep(950);await shot(3);
    await scene(4,'Сверяем назначение земли, категорию и зону');
    await click('.checkCard');await sleep(1350);await shot(4);
    await at('.checkImport summary').evaluate(el=>el.scrollIntoView({behavior:'smooth',block:'center'}));await sleep(860);
    await click('.checkImport summary');
    const text='Категория земель: Земли населённых пунктов\nВид разрешённого использования: 2.1\nТерриториальная зона: Ж-1';
    await at('#proofText').fill(text);await sleep(1150);
    await click('#useText');await sleep(900);
    await at('input[name="vri"]').evaluate(el=>el.scrollIntoView({behavior:'smooth',block:'center'}));await sleep(1100);
    assert.equal(await at('input[name="zone"]').inputValue(),'Ж-1');await shot(5);
    await scene(5,'Подключение подтверждаем документами на участок');
    await at('.utilityProofs').evaluate(el=>el.scrollIntoView({behavior:'smooth',block:'center'}));await sleep(1200);
    await move(1200,700);await sleep(1800);await shot(6);
    await click('#modal [data-action="close"]');await sleep(650);
    await scene(6,'Сравниваем отобранные варианты');
    await click('nav [data-page="compare"]');await sleep(1300);
    assert.equal(await app.locator('tbody tr').count(),6);
    await move(1250,735);await sleep(1800);await shot(7);
 }else{
    await click('#pickData');await sleep(920);
    await scene(2,'Один новый участок, повтор и точка за пределами круга');
    await move(790,425);
    await at('#pickHTML').setInputFiles('tests/sample.html');
    await at('[data-action="addFile"]').waitFor({timeout:5000});await sleep(1610);
    await shot(2);
    await scene(3,'Добавляем проверенную карточку на локальную карту');
    await click('[data-action="addFile"]');await sleep(1250);
    await shot(3);
    await click('#rows [data-open="501"]');await sleep(1400);
    await scene(4,'Проверяем окружение на обзорном спутниковом снимке');
    await click('button[data-mode="sat"]');await sleep(2200);
    await move(1330,675);await shot(4);
    await scene(5,'Переключаемся на высоты и осматриваем местность');
    await click('button[data-mode="height"]');await sleep(1500);
    await click('button[data-mode="3d"]');await sleep(2100);
    await move(1310,660);await sleep(1300);await shot(5);
 }
 await page.evaluate(()=>document.getElementById('pointer').style.opacity='.98');
 await sleep(160);
 await client.send('Page.stopScreencast');
 await queued;
 assert(failures.length===0,JSON.stringify(failures));
 fs.writeFileSync(folder+'/frames.json',JSON.stringify(frameMeta));
 console.log(frameMeta.length,'frames',Math.round((frameMeta.at(-1).ts-frameMeta[0].ts)*100)/100,'seconds');
}finally{server?.stop();await browser.close()}
}
// Если компьютер уснул во время записи, не включаем длинную паузу в видео.
for(let i=frameMeta.length-1;i>0;i--){
 const pause=frameMeta[i].ts-frameMeta[i-1].ts;
 if(pause>2.4){
    const cut=pause-(pause>5?.12:1.75);
    for(let j=i;j<frameMeta.length;j++)frameMeta[j].ts-=cut;
 }
}
const ff=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate',String(rate),'-vcodec','mjpeg','-i','pipe:0','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-c:v','libx264','-threads','5','-preset','fast','-crf',kind==='import'?'19':'16','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart','-an','-map_metadata','-1','media/'+kind+'.mp4'],{stdio:['pipe','ignore','inherit']});
const done=once(ff,'exit');
let current=null,last=-1,index=0;
const begin=frameMeta[0].ts,end=frameMeta.at(-1).ts;
for(let ts=begin;ts<end+.38;ts+=1/rate){
   while(index<frameMeta.length-1&&frameMeta[index+1].ts<=ts+.012)index++;
   if(last!==index){current=fs.readFileSync(frameMeta[index].path);last=index}
   if(!ff.stdin.write(current))await once(ff.stdin,'drain');
}
ff.stdin.end();
const [rc]=await done;
assert.equal(rc,0);
console.log(kind,'готово');
