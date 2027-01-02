import {GeoJSONVT} from '@maplibre/geojson-vt';
import {fromGeojsonVt} from '@maplibre/vt-pbf';
import fs from 'node:fs';
const data=JSON.parse(fs.readFileSync('work/context.fc.json'));
const store='web/base';
const ext=[37.34,55.355,37.645,55.527];
const fx=(lon,z)=>Math.floor((lon+180)/360*2**z);
const fy=(lat,z)=>Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*2**(z-1));
for(let z=9;z<=13;z++) {
 const vis=(f)=>z===13||!['path','alley'].includes(f.properties.k);
 const index=new GeoJSONVT({...data,features:data.features.filter(vis)},{maxZoom:14,tolerance:z===13?2:5,extent:8192,buffer:160,indexMaxZoom:3,generateId:true});
 let count=0,bytes=0,max=0;
 for(let x=fx(ext[0],z);x<=fx(ext[2],z);x++){
   const base=store+'/'+z+'/'+x;
   fs.mkdirSync(base,{recursive:true});
   for(let y=fy(ext[3],z);y<=fy(ext[1],z);y++){
      const t=index.getTile(z,x,y);
      const buf=fromGeojsonVt({local:t||{features:[]}},{version:2,extent:8192});
      fs.writeFileSync(base+'/'+y+'.pbf',buf);
      count++;bytes+=buf.length;max=Math.max(max,buf.length);
   }
 }
 console.log(z,count,bytes,max);
}
