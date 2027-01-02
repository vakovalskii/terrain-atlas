import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {startLocalServer} from '../tools/local-server.mjs';
const server=await startLocalServer();
const {url}=server;
const bad=[];
let browser;
try{
 assert.equal((await fetch(url+'work/grid.json')).status,404);
 assert.equal((await fetch(url+'web/')).status,404);
 const fallback=process.argv.includes('--fallback');
 browser=await chromium.launch({headless:true,args:fallback?['--disable-webgl']:['--enable-gpu','--enable-webgl',...(process.platform==='darwin'?['--use-angle=metal']:[])]});
 async function newPage(viewport){
   const page=await browser.newPage({viewport,locale:'ru-RU',reducedMotion:'reduce',serviceWorkers:'block'});
   await page.route('**/*',r=>{
     if(r.request().url().startsWith(url))return r.continue();
     bad.push('unexpected request');return r.abort();
   });
   page.on('pageerror',e=>bad.push(e.message));
   page.on('response',r=>{if(r.status()>=400)bad.push([r.status(),r.url()])});
   return page;
 }
 if(fallback){
   const page=await newPage({width:1440,height:900});
   await page.goto(url+'#3d');
   await page.locator('#flat').waitFor({timeout:5000});
   assert.match(await page.locator('#modal').innerText(),/WebGL 2/);
   await page.locator('#modal [data-action="close"]').first().click();
   await page.locator('button[data-mode="height"]').first().click();
   assert(await page.locator('#heightKey').isVisible());
   await page.locator('#criteria').click();
   assert.equal(await page.locator('#rows .openRow').count(),4);
   await page.close();
   console.log('WebGL отключён · плоская карта, слой высот и фильтр работают');
 }
 else for(const [width,height] of [[1440,900],[390,844],[320,730]]){
   const page=await newPage({width,height});
   const locator=s=>page.locator(s).first();
   const click=async s=>locator(s).click({timeout:4500});
   await page.goto(url+'#3d');
   assert.equal(await page.locator('#mapArea').count(),1,'Нет контейнера карты в проверяемой копии');
   await page.waitForFunction(()=>document.querySelector('#mapArea').dataset.mode==='3d'||!document.querySelector('#flat').hidden);
   assert.equal(await locator('#mapArea').getAttribute('data-mode'),'3d','Карта перешла в 2D. Проверьте WebGL 2 и локальные файлы. Для отдельной проверки 2D запустите npm run test:browser -- --fallback');
   assert.equal(await locator('#mapArea').getAttribute('data-levels'),'true');
   assert(await locator('#heatOpacity').isVisible());
   assert.equal(await page.locator('#reliefScale').count(),0);
   const over=await page.evaluate(()=>Array.from(document.querySelectorAll('.top button,.mapTop button,#orbit button,#heightKey')).filter(e=>{
       const r=e.getBoundingClientRect();return r.width&&(r.x<-.5||r.right>innerWidth+.5);
   }).map(e=>e.id||e.textContent));
   assert.deepEqual(over,[],String(width)+'px overflow '+over);
   await click('button[data-mode="height"]');
   assert.equal(await locator('#mapArea').getAttribute('data-mode'),'3d');
   assert.equal(await locator('#mapArea').getAttribute('data-levels'),'false');
   await click('button[data-mode="height"]');
   await click('#pinSwitch');
   const bounds=await locator('#mapArea').boundingBox();
   await page.mouse.click(bounds.x+bounds.width*.52,bounds.y+bounds.height*.5);
   await page.waitForFunction(()=>document.getElementById('heightRead').textContent.includes('поверхности'));
   await click('#criteria');
   assert.equal(await page.locator('#rows .openRow').count(),4);
   await click('#rows [data-open="101"]');
   await click('#details [data-action="zoomPic"]');
   assert.equal(await locator('#modal .numberPic').textContent(),'2 / 2');
   await click('#modal [data-action="close"]');
   await locator('#details [data-action="section"]').evaluate(b=>b.closest('details').open=true);
   await click('#details [data-action="section"]');
   await page.waitForFunction(()=>document.querySelector('#profileValue')?.textContent.includes('132 м'));
   await click('#profileNS');
   await page.locator('#profileCursor').press('Home');
   assert.equal(await locator('#profileWhere').textContent(),'500 м к северу');
   await page.locator('#profileCursor').press('End');
   assert.equal(await locator('#profileWhere').textContent(),'500 м к югу');
   await click('#modal [data-action="close"]');
   if(width>1000){
      const guard=await newPage({width,height});
      await guard.goto(url);
      const areaFilter=async(min,max)=>{
         await guard.locator('#mapPage .filterBtn').click();
         const f=guard.locator('#filterForm');
         await f.locator('[name=min]').fill(min);
         await f.locator('[name=max]').fill(max);
         await f.locator('[type=submit]').click();
      };
      await areaFilter('','7');
      assert.equal(await guard.locator('#rows .row').count(),1);
      await areaFilter('22','');
      assert.equal(await guard.locator('#rows .row').count(),1);
      await areaFilter('','');
      assert.equal(await guard.locator('#rows .row').count(),14);
      await areaFilter('18','12');
      assert(await guard.locator('#filterForm [name=max]').evaluate(e=>!e.validity.valid));
      await guard.close();
      await click('#details [data-like="101"]');
      await click('nav [data-page="compare"]');
      await click('#favoritesCompare');
      assert.equal(await page.locator('#tbody tr').count(),1);
      await click('#pickData');
      await locator('#pickHTML').setInputFiles('tests/sample.html');
      await click('[data-action="addFile"]');
      assert.equal(await page.locator('#rows .row').count(),1);
      await page.reload();
      await page.waitForFunction(()=>window.LAND.cards.length===15);
   }
   console.log(width,'×',height,'OK');await page.close();
 }
 assert.deepEqual(bad,[]);
}finally{server.stop();await browser?.close()}
