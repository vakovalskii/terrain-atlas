import fs from 'node:fs';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {PNG} from 'pngjs';
const window={};
const ctx=vm.createContext({window,URL});
for(const file of ['listings','land-check','land-panel','import','avito','compare','cadastre','places','parcel-map','parcel-geometry','parcel-layers','vendor/polygon-clipping.min','app','atlas']){
 const raw=await readFile('web/'+file+'.js','utf8');
 const script=new vm.Script(raw);
 if(['listings','land-check','land-panel','import','avito','compare'].includes(file))script.runInContext(ctx);
}
// The static checks must also catch a missing or empty entry point.
const index=fs.readFileSync('web/index.html','utf8');
assert.match(index,/id=["']mapArea["']/);
for(const file of ['listings','land-check','land-panel','import','avito','compare','cadastre','places','parcel-map','parcel-geometry','parcel-layers','vendor/polygon-clipping.min','app','atlas']){
 assert(index.includes(file+'.js'),'Missing entry script '+file);
}
for(const style of ['touch.css','cadastre.css','parcel-layers.css'])assert(index.includes(style)&&fs.existsSync('web/'+style));
const {LAND:db,landImport:reader,avitoReader}=window;
assert(!db.received,'Public demo must not ship with personal shares');
const sampleURL='https://www.avito.ru/demo/zemelnye_uchastki/parcel_00000001';
const item=avitoReader.read('Участок 11,5 сот. (ИЖС) '+sampleURL+'?utm_campaign=sample');
assert.equal(item.url,sampleURL);
assert.equal(item.area,11.5);
assert.equal(item.price,0);
assert.equal(avitoReader.read('Участок 9 сот. https://example.com/demo/zemelnye_uchastki/parcel_00000001'),null);
assert.equal(avitoReader.read(sampleURL+' '+sampleURL+'2'),null);
const details=avitoReader.details('8 000 000 ₽\nАдрес: Учебная улица',item);
assert.equal(details.price,8000000);
assert.equal(details.addr,'Учебная улица');
assert.throws(()=>avitoReader.details('<meta property="og:url" content="'+sampleURL+'2">',item));
assert.throws(()=>avitoReader.details('Продаётся 8 сот. земли',item));
assert.equal(avitoReader.details('Цена не указана',item).price,0);
assert(db.demo&&db.cards.length===14&&db.geo.name==='Дубровицы');
const ids=new Set(),g=db.geo.grid;
const grid=fs.readFileSync('web/dem/heights.bin');
assert.equal(grid.length,2*g.width*g.height);
const bands=JSON.parse(fs.readFileSync('web/dem/contours.json'));
assert(bands.features.length>150&&bands.features.every(c=>c.properties.m%10===0));
for(const c of db.cards){
 assert(c.demo&&c.id>=101&&c.id<=114&&!ids.has(c.id)&&Number.isFinite(c.area)&&c.area>0);
 ids.add(c.id);
 assert(!c.cad&&!c.copies&&!c.sourceUrl);
 assert(c.photos.length===2&&c.photos.every(u=>/^previews\/\d{3}(-profile)?\.svg$/.test(u)&&fs.existsSync('web/'+u)));
 const [lat,lon]=c.point;
 const d=reader.distance(c.point,db.center);
 assert(d<=db.radiusM&&Math.abs(d-c.dist)<1);
 const i=Math.floor(((lon+180)/360*8192-g.x0)*256/g.step);
 const j=Math.floor(((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*4096-g.y0)*256/g.step);
 assert.equal(grid.readInt16LE(2*(j*g.width+i)),c.alt);
 assert(!c.imported&&!c.found&&!c.sourceUrl&&!c.review&&!c.places);
}
assert.equal(db.cards.filter(c=>c.dist<=2000).length,4);
assert.equal(db.radiusM,4500);
assert.deepEqual(Array.from(db.center),[37.4876297,55.4400186]);
assert.equal(db.history.length,0);
assert.equal(db.total,db.cards.length);
const summary=JSON.parse(fs.readFileSync('docs/summary.json','utf8'));
const counts=key=>db.cards.reduce((out,row)=>{
 out[row[key]]=(out[row[key]]||0)+1;return out;
},{});
assert.deepEqual(summary,{source:'Synthetic demo only',demo:true,card_count:db.cards.length,
 purposes:counts('purpose'),stages:counts('stage')},'Use only the included synthetic cards in the published summary');
for(const file of ['received.js','comparison.pdf','photos','private']){
 assert(!fs.existsSync('web/'+file),'Remove private overlays from web/ before building the demo');
}
for(const c of db.cards){
 assert.equal(c.sourceId,c.id);
 assert.equal(c.accuracy,'demo');
 assert.equal(c.offline.length,2);
 assert(!c.text.includes('http')&&!c.text.includes('@'));
 assert(c.text.startsWith('Учебная карточка «'+c.address+'».'));
 assert(!window.landCheck.numberFromAd(c));
}
for(const [lon,lat] of db.circle.geometry.coordinates[0]){
 assert(Math.abs(reader.distance([lat,lon],db.center)-db.radiusM)<.1);
 for(let z=9;z<=13;z++){
   const x=Math.floor((lon+180)/360*2**z);
   const y=Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*2**(z-1));
   assert(fs.existsSync('web/dem/'+z+'/'+x+'/'+y+'.png'));
   assert(fs.existsSync('web/base/'+z+'/'+x+'/'+y+'.pbf'));
 }
}
const img=PNG.sync.read(fs.readFileSync('web/dem/elevation.png'));
assert.deepEqual([img.width,img.height],[g.width,g.height]);
const input=reader.readPage(fs.readFileSync('tests/sample.html','utf8'));
const change=reader.compare([input],db);
assert.equal(change.fresh.length,1);
assert.equal(change.repeat,1);
assert.equal(change.skip,1);
const fresh=change.fresh[0];
assert.equal(fresh.id,501);
assert.equal(reader.compare([input],{...db,cards:[...db.cards,fresh]}).fresh.length,0);
for(const value of [0,-1,NaN,Infinity,0.5,5,16,35,120]){
 const r=reader.selection({...input[0],land:{...input[0].land,area:value}},db.center);
 assert.equal(!!r,Number.isFinite(value)&&value>0);
 if(r)assert.equal(reader.restore([r],db).length,1);
}
assert.equal(reader.selection(input[0],db.center,1),null);
assert.throws(()=>reader.readPage('<title>captcha</title>'));
// A second save must not silently overwrite the tail of a large import.
const many=Array.from({length:401},(_,i)=>({...input[0],id:i+7000}));
const batch=reader.readPage(JSON.stringify({offers:many}));
assert.equal(batch.length,many.length);
const added=reader.compare([batch],db).fresh;
const reload=reader.restore(JSON.parse(JSON.stringify(added)),db);
assert.deepEqual(Array.from(reload,r=>r.id),many.map(r=>r.id));
const extra=reader.selection({...input[0],id:8000},db.center);
assert.equal(reader.restore([...reload,extra],db).length,402);
console.log('OK · 14 demo points, synthetic summary, map extent, DEM, 3D tiles, area validation and duplicates');
