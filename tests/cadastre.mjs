import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {startLocalServer} from '../tools/local-server.mjs';

const engine=process.argv.includes('--webkit')?webkit:chromium;
const server=await startLocalServer();
let browser;
try{
 browser=await engine.launch({headless:true,...(engine===chromium?{args:['--disable-webgl']}: {})});
 for(const [width,height] of [[1366,845],[390,844],[320,667],[812,375]]){
    const p=await browser.newPage({viewport:{width,height},isMobile:width<900,hasTouch:true,
       locale:'ru-RU',serviceWorkers:'block',reducedMotion:'reduce'});
    p.setDefaultTimeout(6500);
    const errors=[];
    p.on('pageerror',err=>errors.push(err.message));
    await p.route('**/*',route=>{
       const u=route.request().url();
       if(u.startsWith(server.url)||u.startsWith('data:')||u.startsWith('blob:'))return route.continue();
       errors.push('External request');return route.abort();
    });
    const first=s=>p.locator(s).first(),tap=s=>first(s).tap();
    const count=s=>p.locator(s).count();
    const waitForPin=()=>first('#pins .parcelPin').waitFor({state:'visible'});
    const fit=async()=>{
       const bad=await p.evaluate(()=>[...document.querySelectorAll('.mapTop button,#cadPanel,#placeTools,#cadPanel button,.cadSpot,.cadResource,.cadSource,.placeForm,.placeRows,.modalScroll,.cadShortcut')].filter(e=>{
         const r=e.getBoundingClientRect();
         return r.width>0&&(r.left<-.5||r.right>innerWidth+.5||e.scrollWidth>e.clientWidth+2);
       }).map(e=>e.id||e.className));
       assert.deepEqual(bad,[],'Overflow at '+width+' '+bad.join(', '));
    };
    await p.goto(server.url+'#cadastre');
    await waitForPin();await fit();
    assert.equal(await count('#rows .row'),14);
    assert.equal(await first('[data-cad-pick=yes] b').innerText(),'0');
    await tap('[data-action=findLand]');await fit();
    assert.deepEqual(await p.locator('.cadResource').evaluateAll(links=>links.map(a=>a.href)),
       ['https://nspd.gov.ru/construction-nspd','https://nspd.gov.ru/land-nspd','https://nspd.gov.ru/map']);
    await tap('.landSearch [data-action=checkFilter]');
    await tap('.cadShortcut');await waitForPin();
    await p.goto(server.url+'#nspd/101');
    await first('#checkForm').waitFor();
    await fit();
    await first('#checkForm [name=cad]').fill('00:00:0000000:1');
    await tap('#checkForm [type=submit]');
    await first('#details .cadSpot').waitFor();
    assert.match(await first('.cadSpot').textContent(),/00:00:0000000:1/);
    await tap('#details [data-action=back]');await waitForPin();
    await tap('[data-cad-pick=yes]');
    assert.equal(await count('#rows .row'),1);
    assert.equal(await first('[data-cad-pick=no] b').innerText(),'13');
    await first('.parcelPin.known').waitFor({state:'attached'});
    await tap('[data-cad-pick=no]');
    assert.equal(await count('#rows .row'),13);
    await tap('[data-cad-pick=all]');await fit();

    await tap('#placeAdd');
    assert.equal(await first('#placeAdd').getAttribute('aria-pressed'),'true');
    await p.keyboard.press('Escape');
    assert.equal(await first('#placeAdd').getAttribute('aria-pressed'),'false');
    await tap('#placeAdd');
    const pick=async()=>{
       const {x,y}=await p.evaluate(()=>{
          const r=document.getElementById('mapArea').getBoundingClientRect();
          for(const v of [.52,.65,.38])for(const u of [.45,.56,.32]){
             const x=r.left+u*r.width,y=r.top+v*r.height;
             const e=document.elementFromPoint(x,y);
             if(e?.closest('#flat,#map'))return {x,y};
          }
          throw Error('No usable map area');
       });
       await p.touchscreen.tap(x,y);
       await first('#placeForm').waitFor();
    };
    await pick();await fit();
    await first('#placeForm [name=reason]').selectOption('empty');
    await first('#placeForm [name=note]').fill('Тестовая метка <b>один</b>');
    await first('#placeForm [name=cad]').fill('00:00:1:1');
    await tap('#placeForm [type=submit]');
    assert.match(await first('#placeError').textContent(),/формат/);
    await first('#placeForm [name=cad]').fill('');
    await tap('#placeForm [type=submit]');
    assert.equal(await count('.placePin'),1);
    assert.equal(await count('#rows .row'),14);
    await p.reload();await waitForPin();
    assert.equal(await count('.placePin'),1);
    assert.equal(await first('[data-cad-pick=yes] b').innerText(),'1');
    await tap('#placeList');await fit();
    assert.match(await first('.placeRows b').textContent(),/<b>один<\/b>/);
    assert.equal(await count('.placeRows b b'),0);
    await tap('.placeRows [data-point]');
    assert.equal(await first('#placeForm [name=reason]').inputValue(),'empty');
    await first('#placeForm [name=note]').fill('Новая заметка');
    await tap('#placeForm [type=submit]');
    assert.equal(await first('.placePin').getAttribute('title'),'Новая заметка');
    await tap('#placeList');await tap('.placeRows [data-point]');
    await tap('#placeRemove');await tap('#placeRemove');
    assert.equal(await count('.placePin'),0);
    await tap('#cadToggle');
    assert.equal(await first('#cadToggle').getAttribute('aria-pressed'),'false');
    // Deleting a flag doesn't change the map scale. Reset to the full circle
    // before checking ordinary listing pins that may have been off screen.
    await tap('#fit');
    await p.waitForFunction(()=>document.querySelector('.pin:not(.parcelPin)'));
    assert.equal(await count('.parcelPin'),0);
    await p.reload();
    assert.equal(await count('.placePin'),0);
    assert.deepEqual(errors,[]);
    console.log(engine.name(),width,height,'OK · cadastral labels, saved numbers, external links, flags');
    await p.close();
 }
}finally{server.stop();await browser?.close()}
