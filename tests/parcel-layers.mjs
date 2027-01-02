import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {startLocalServer} from '../tools/local-server.mjs';
const engine=process.argv.includes('--webkit')?webkit:chromium;
const server=await startLocalServer();
const coords=[[37.4808,55.4376],[37.4812,55.4376],[37.4812,55.438],[37.4808,55.438],[37.4808,55.4376]];
const feature={type:'Feature',properties:{cad:'00:00:0000000:1',vri:'1.16',owner:'Omitted test field'},geometry:{type:'Polygon',coordinates:[coords]}};
const kml='<kml><Document><Placemark><name>Зона &lt;i&gt;А&lt;/i&gt;</name><Polygon><outerBoundaryIs><LinearRing><coordinates>'+coords.map(x=>x.join(',')).join(' ')+'</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></Document></kml>';
async function check(width,height,flat){
 const browser=await engine.launch({headless:true,...engine===chromium?{args:flat?['--disable-webgl']:['--enable-gpu','--enable-webgl',...(process.platform==='darwin'?['--use-angle=metal']:[])]}:{}});
 try{
    const p=await browser.newPage({viewport:{width,height},isMobile:width<900,hasTouch:true,locale:'ru-RU',serviceWorkers:'block',reducedMotion:'reduce'});
    p.setDefaultTimeout(7000);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>{
       const u=r.request().url();
       if(u.startsWith(server.url)||/^(data|blob):/.test(u))return r.continue();
       errors.push('Unexpected external request');return r.abort();
    });
    if(flat&&engine===webkit)await p.addInitScript(()=>{window.WebGL2RenderingContext=undefined;const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(mode,...args){return mode.startsWith('webgl')?null:get.call(this,mode,...args)}});
    const first=s=>p.locator(s).first(),tap=s=>first(s).tap();
    const fit=async()=>{
       const bad=await p.evaluate(()=>[...document.querySelectorAll('#openParcelLayers,.fileLayer,.layerBody,.layerBody button,.lotTitle,.coverage,.portalRow')].filter(e=>{
          const a=e.getBoundingClientRect();
          return a.width>0&&(a.left<-.5||a.right>innerWidth+.5||e.scrollWidth>e.clientWidth+2);
       }).map(e=>e.id||e.className));
       assert.deepEqual(bad,[]);
    };
    const openFile=(layer,filename,s)=>first('[data-layer="'+layer+'"]').setInputFiles({name:filename,mimeType:'text/plain',buffer:Buffer.from(s)});
    const flatHit=async index=>{
       const q=await p.locator('#flatPolygons path').nth(index).boundingBox();
       assert(q&&q.width>=10&&q.height>=10);
       await p.touchscreen.tap(q.x+q.width/2,q.y+q.height/2);
    };
    await p.goto(server.url+'#cadastre/example');
    await first('#mapArea.hasContours').waitFor();
    await p.waitForLoadState('networkidle');
    assert.equal(await first('#flat').isVisible(),flat);
    if(flat){
       assert.equal(await p.locator('#flatPolygons path').count(),10);
       await flatHit(1);
    }else{
       await tap('button[data-mode="3d"]');
       await first('#mapArea[data-mode="3d"]').waitFor();
       await p.waitForLoadState('networkidle');
       const box=await first('#mapArea').boundingBox();
       // The lower central lot must remain in view after the first elevation tiles arrive.
       await p.touchscreen.tap(box.x+box.width*.325,box.y+box.height*.595);
    }
    await first('.coverage').waitFor();await fit();
    assert.match(await first('.lotTitle').innerText(),/0000000:2/);
    assert.match(await first('.coverage').innerText(),/ЛЭП/);
    assert.match(await first('.coverage').innerText(),/газопровода/);
    await tap('.layerBody [data-action="close"]');
    await tap('#openParcelLayers');await fit();
    await tap('[data-eye=zones]');
    assert.equal(await first('[data-eye=zones]').getAttribute('aria-pressed'),'false');
    await tap('#frameLayers');
    if(flat)assert.equal(await p.locator('#flatPolygons path').count(),9);
    await tap('button[data-mode=sat]');await first('#mapArea[data-mode=sat]').waitFor();
    await tap('button[data-mode=height]');await first('#mapArea[data-mode=height]').waitFor();
    await tap('button[data-mode=street]');
    await tap('#openParcelLayers');await tap('#clearExample');
    assert.equal(await p.locator('#mapArea.hasContours').count(),0);
    assert.equal(new URL(await first('.portalPoint').getAttribute('href')).hostname,'nspd.gov.ru');
    await openFile('parcels','test.geojson',JSON.stringify(feature));
    await first('[data-remove=parcels]').waitFor();
    await openFile('zones','test.kml',kml);
    await first('[data-remove=zones]').waitFor();await fit();
    await openFile('parcels','bad.geojson','{"type":"Point","coordinates":[0,0]}');
    await first('#layerError:not(:empty)').waitFor();
    assert.equal(await p.locator('[data-remove]').count(),2);
    await tap('#frameLayers');
    if(flat){
       await flatHit(0);await first('.coverage').waitFor();await fit();
       assert.match(await first('.coverage').innerText(),/100%/);
       assert((await first('.coverage').innerText()).includes('<i>А</i>'));
       assert.equal(await p.locator('.coverage i').count(),0);
       await tap('.layerBody [data-action=close]');
    }
    assert.equal(await p.evaluate(()=>JSON.stringify(localStorage).includes('Omitted test field')||JSON.stringify(localStorage).includes('37.4808')),false);
    await p.goto(server.url+'#nspd/101');
    await first('#checkForm [name=cad]').fill('00:00:0000000:1');
    await tap('#checkForm [type=submit]');
    await tap('.cardLayers');await tap('#inspectNumber');
    assert.match(await first('.lotMatch').innerText(),/ИЖС/);
    assert.match(await first('.lotMatch').innerText(),/расхождение/);
    await tap('.layerBody [data-action=close]');
    await tap('.insight [data-action=gasCheck]');
    assert.match(await first('#gasRequest').inputValue(),/ЛЭП или газопровода/);
    await p.reload();
    assert.equal(await p.locator('#mapArea.hasContours').count(),0);
    assert.deepEqual(errors,[]);
    console.log(engine.name(),width,height,flat?'2D':'WebGL 3D','OK · geometry, inspection, two zones, switching layers, local files, matching and privacy');
 }finally{await browser.close()}
}
try{
 if(engine===chromium)await check(1366,845,false);
 await check(390,844,true);
 await check(320,667,true);
}finally{server.stop()}
