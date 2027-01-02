import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {startLocalServer} from '../tools/local-server.mjs';

const server=await startLocalServer();
const {url}=server;
let browser;
const failures=[];
const num='00:00:0000000:1',another='00:00:0000000:2';
const category='Земли населённых пунктов',agri='Земли сельскохозяйственного назначения';
const xmlRecord=(cad,cat,vri)=>`<e:land_record>
 <e:object><e:common_data><e:cad_number>${cad}</e:cad_number></e:common_data></e:object>
 <e:params><e:category><e:type><e:value>${cat}</e:value></e:type></e:category>
 <e:permitted_use><e:permitted_use_established><e:by_document>${vri}</e:by_document></e:permitted_use_established></e:permitted_use></e:params>
 </e:land_record>`;
const xml=(body)=>`<?xml version="1.0" encoding="UTF-8"?><e:extract xmlns:e="urn:synthetic-for-tests">${body}</e:extract>`;
try{
 browser=await chromium.launch({headless:true,args:['--disable-webgl']});
 const base=await browser.newPage();
 await base.setContent(`<!doctype html><meta charset="utf-8"><body style="font:14px Arial">
    <p>Кадастровый номер: ${num}</p><p>Категория земель: ${category}</p>
    <p>Вид разрешённого использования: 2.1</p><p>Территориальная зона: Ж-2</p></body>`);
 const pdf=await base.pdf({format:'A4'});await base.close();
 for(const [width,height] of [[1366,850],[320,730]]){
   const page=await browser.newPage({viewport:{width,height},locale:'ru-RU',reducedMotion:'reduce',serviceWorkers:'block'});
   page.setDefaultTimeout(8000);
   page.on('pageerror',e=>failures.push(e.message));
   page.on('response',r=>{if(r.status()>=400)failures.push([r.status(),r.url()])});
   await page.route('**/*',route=>{
      const u=route.request().url();
      if(u.startsWith(url)||u.startsWith('blob:')||u.startsWith('data:'))return route.continue();
      failures.push('Unrequested external traffic');return route.abort();
   });
   const l=s=>page.locator(s).first();
   const click=s=>l(s).click();
   const field=k=>l('#checkForm [name="'+k+'"]');
   const button='#checkForm button[type=submit]';
   const visible=()=>page.locator('#rows .row').count();
   const overflow=async()=>{
      const problems=await page.evaluate(()=>[...document.querySelectorAll('#modal,#modalBody,.modalScroll,.checkDialog .field,.checkEdit,.proofBlock,.checkCard,.checkShortcut,.checkImport,.takeRow,.screenFilters')]
        .filter(x=>x.clientWidth&&x.scrollWidth>x.clientWidth+2).map(x=>x.className));
      assert.deepEqual(problems,[]);
   };
   await page.goto(url+'#networks');
   assert.equal(await visible(),6);
   assert.match(await l('#rows .listFoot').innerText(),/^6 карточек/);
   await click('#checkShortcut');
   await overflow();
   await click('[data-preset="proof"]');
   assert.match(await l('#applyQuick').innerText(),/· 0/);
   await click('[data-preset="clear"]');
   await l('#quickFilters [name=landRule]').selectOption('stop');
   await click('#applyQuick');
   assert.equal(await visible(),2);
   await click('#rows [data-open="106"]');await click('.checkCard');
   await overflow();
   assert.match(await l('#landVerdict').innerText(),/Полевое ЛПХ/);
   assert(await l('a[href="https://nspd.gov.ru/map"]').isVisible());
   assert(await l('a[href*="rgis.mosreg.ru"]').isVisible());
   assert(await l('a[href*="/services/18469"]').isVisible());
   await click('.checkImport summary');
   await l('#proofFile').setInputFiles({name:'extract.pdf',buffer:pdf,mimeType:'application/pdf'});
   await page.waitForFunction(()=>document.querySelector('#parseState').textContent.includes('Заполнены'));
   assert.equal(await field('cad').inputValue(),num);
   assert.equal(await field('category').inputValue(),category);
   assert.equal(await field('vri').inputValue(),'2.1');
   assert.equal(await field('zone').inputValue(),'Ж-2');
   await l('#proofText').fill('Кадастровый номер: '+another+'\nВРИ: 13.1');
   await click('#useText');
   assert.match(await l('#parseState').innerText(),/не совпадает/);
   assert.equal(await field('vri').inputValue(),'2.1');
   await field('source').selectOption('egrn');
   for(const k of ['gas','water']){
     await field(k).selectOption('act');
     await field(k+'Date').fill('2024-05-05');
   }
   await overflow();
   await click(button);
   assert.equal(await visible(),1);
   await page.goto(url+'#106');
   await page.reload();
   await page.waitForFunction(()=>document.querySelector('.checkCard')?.innerText.includes('Акт подключения'));
   await click('.checkCard');
   await click('.checkImport summary');
   const records=xmlRecord(another,category,'2.2')+xmlRecord(num,agri,'13.2');
   await l('#proofFile').setInputFiles({name:'extract.xml',buffer:Buffer.from(xml(records)),mimeType:'application/xml'});
   await page.waitForFunction(()=>document.querySelector('#checkForm [name=vri]').value==='13.2');
   assert.equal(await field('category').inputValue(),agri);
   assert.equal(await field('cad').inputValue(),num);
   assert.match(await l('#landVerdict').innerText(),/Садовый участок/);
   await click(button);
   await page.goto(url+'#check');
   await click('#batchOpen');
   const batch=(data)=>l('#batchFiles').setInputFiles({name:'list.xml',buffer:Buffer.from(xml(data)),mimeType:'application/xml'});
   await batch(xmlRecord(num,agri,'1.16').repeat(2));
   await page.waitForFunction(()=>document.querySelector('.batchResults').innerText.includes('несколько записей'));
   assert.equal(await page.locator('.takeRow').count(),0);
   await batch(xmlRecord(num,category,'2.1')+xmlRecord(another,agri,'13.1'));
   await l('.takeRow').waitFor();
   assert.equal(await page.locator('.takeRow').count(),1);
   assert(!(await l('.takeRow input').isChecked()));
   await click('.takeRow input');await overflow();
   await click('#batchForm [type=submit]');
   await page.goto(url+'#networks');
   await click('#checkShortcut');await click('[data-preset=proof]');await click('#applyQuick');
   assert.equal(await visible(),1);
   await click('#rows [data-open="106"]');await click('.checkCard');
   assert.match(await l('#landVerdict').innerText(),/ИЖС по ВРИ/);
   assert.equal(await field('gas').inputValue(),'act');
   await field('water').selectOption('denied');
   await click(button);
   assert.equal(await visible(),0);
   await page.goto(url+'#106');
   await click('.checkCard');await click('#resetProof');await click('#resetProof');
   assert.match(await l('.checkCard').innerText(),/Полевое ЛПХ/);
   await page.goto(url+'#compare');
   await page.waitForFunction(()=>document.getElementById('stats').textContent.includes('карточ'));
   assert.match(await l('#stats').innerText(),/^14 карточек/);
   assert(!((await page.locator('body').innerText()).includes('[object Object]')));
   assert.deepEqual(failures,[]);
   await page.close();
   console.log(width,'OK · PDF, XML, zoning, bulk updates, network filters, saved state and removal');
 }
}finally{server.stop();await browser?.close()}
