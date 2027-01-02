import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium, webkit} from 'playwright';
import {startLocalServer} from '../tools/local-server.mjs';

const engine=process.argv.includes('--webkit')?webkit:chromium;
const server=await startLocalServer();
let browser;
try{
 browser=await engine.launch({headless:true});
 for(const [width,height] of [[320,667],[390,844],[812,375],[844,390],[1366,840]]){
   const p=await browser.newPage({viewport:{width,height},isMobile:width<1000,hasTouch:true,
     locale:'ru-RU',serviceWorkers:'block',reducedMotion:'reduce'});
   p.setDefaultTimeout(6500);
   const failures=[];
   p.on('pageerror',e=>failures.push(e.message));
   p.on('response',r=>{if(r.status()>=400)failures.push(r.status()+' '+r.url())});
   await p.route('**/*',req=>{
      if(req.request().url().startsWith(server.url))return req.continue();
      failures.push('Network request outside test host');return req.abort();
   });
   const first=s=>p.locator(s).first(),tap=s=>first(s).tap();
   async function fit(){
      const out=await p.evaluate(()=>[...document.querySelectorAll('.top button,.top a,#nav,.detailNav>*,.caseActions>*,.avLine>*,.avTabs button,.avRefList .refCard,#modalBody,.modalScroll,.mobileMenu,#phonePair,.phoneTools,main:not([hidden])')].filter(e=>{
         const r=e.getBoundingClientRect();
         return r.width>0&&(r.left<-.6||r.right>innerWidth+.6||e.scrollWidth>e.clientWidth+2);
      }).map(e=>e.id||e.className||e.textContent.slice(0,12)));
      assert.deepEqual(out,[],'Overflow at '+width+' px '+out.join(', '));
   }
   await p.goto(server.url);
   await fit();
   await tap('#criteria');await tap('#rows [data-open="101"]');await fit();
   assert.equal(await p.locator('#details .sourceButton').count(),0,'demo links to a real listing');
   if(width<=820&&height>590){
      await tap('#details .sheetHandle');
      assert.equal(await first('.sheetHandle').getAttribute('aria-expanded'),'true');
      await tap('#details .sheetHandle');
      await tap('[data-action="back"]');
      assert(await first('#rows').isVisible());
   }
   await tap('#nav [data-page=compare]');await fit();
   if(width<=820){
      assert.equal(await p.locator('#phoneCards article').count(),4);
      await tap('#phoneCards [data-pair]');
      await p.locator('#phoneCards [data-pair]').nth(1).tap();
      assert(await first('#phonePair').isEnabled());
      await tap('#phonePair');await fit();
      assert.equal(await p.locator('.pairNames button').count(),2);
      assert.match(await first('.pairCompare').innerText(),/Земля и ВРИ/);
      await tap('#modal [data-action="close"]');
      await tap('#clearPair');assert(!(await first('#phonePair').isEnabled()));
   }
   await tap('#nav [data-page=avito]');await fit();
   assert.equal(await p.locator('.sharedCard').count(),0);
   await tap('[data-av-add]');
   const source='https://www.avito.ru/demo/zemelnye_uchastki/plot_00000001';
   await first('[name=share]').fill('Участок 11,5 сот. (ИЖС)\n'+source+'?utm_source=example');
   assert.equal(await first('[name=land]').inputValue(),'11.5');
   await first('[name=price]').fill('8 500 000');
   await tap('#avForm [type=submit]');await fit();
   assert.equal(await first('.avMain').getAttribute('href'),source);
   await tap('[data-edit-offer]');
   const upload=s=>first('#avFile').setInputFiles({name:'example.html',mimeType:'text/html',buffer:Buffer.from(s)});
   await upload('<html><head><meta property="og:url" content="'+source+'1"></head></html>');
   await p.waitForFunction(()=>document.querySelector('#avPreview').textContent.includes('другой номер'));
   await upload('<html><head><meta property="og:url" content="'+source+'"><meta name="description" content="Сосны и река"><meta property="product:price:amount" content="9000000"></head></html>');
   await p.waitForFunction(()=>document.querySelector('[name=note]').value==='Сосны и река');
   assert.equal(await first('[name=price]').inputValue(),'8500000');
   await tap('#avForm [type=submit]');await p.reload();
   assert.equal(await p.locator('.avMain').count(),1);
   assert.equal(await p.locator('.avCards .refCard').count(),0,'demo and real offers must stay separate');
   await tap('[data-av-add]');
   await first('[name=share]').fill('Дом 143,8 м² на участке 6 сот.\nhttps://avito.ru/demo/doma_dachi_kottedzhi/test_00000002');
   assert.equal(await first('[name=house]').inputValue(),'143.8');
   await tap('#avForm [type=submit]');
   assert.equal(await p.locator('.avCards article.sharedCard').count(),2);
   assert.equal(await p.locator('[data-av-filter=match]').count(),0);
   await tap('#nav [data-page=map]');
   const filterButton=await first('#mobFilter').isVisible()?'#mobFilter':'#mapPage .filterBtn';
   await tap(filterButton);
   assert.equal(await first('#filterForm [name=min]').inputValue(),'');
   assert.equal(await first('#filterForm [name=max]').inputValue(),'');
   await first('#filterForm [name=min]').fill('10');
   await tap('#filterForm [type=submit]');
   await tap('#nav [data-page=avito]');
   await tap('[data-av-filter=match]');assert.equal(await p.locator('.avMain').count(),1);
   await tap('[data-av-filter=home]');await fit();
   assert.match(await first('.avCards').innerText(),/Вне диапазона/);
   await tap('#pickData');
   const sample=fs.readFileSync('tests/sample.html','utf8').replaceAll('"id": 501','"id": 10000001');
   await first('#pickHTML').setInputFiles({name:'example.html',mimeType:'text/html',buffer:Buffer.from(sample)});
   await tap('[data-action="addFile"]');await tap('#rows [data-open="10000001"]');
   const href=await first('.detailNav .sourceButton').getAttribute('href');
   assert(href.endsWith('/10000001/')&&new URL(href).hostname==='www.cian.ru');
   await fit();await tap('#nav [data-page=avito]');
   assert.equal(await p.locator('.avCards .refCard').count(),0,'do not match a much smaller lot');
   await tap('[data-av-filter=land]');
   assert.equal(await p.locator('.avCards .refCard').count(),1);
   await tap('.avRef summary');await tap('.refHead [data-open]');
   assert.equal(await first('.detailNav .sourceButton').getAttribute('href'),href);
   await tap('#details [data-action=back]');
   assert(await first('.sharedCard').isVisible());
   await fit();
   assert.deepEqual(failures,[]);
   console.log(engine.name(),width,height,'OK · comparison, return, local input, original source');
   await p.close();
 }
} finally {server.stop();await browser?.close()}
