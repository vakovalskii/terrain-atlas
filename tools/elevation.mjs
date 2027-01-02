/* Цифровая модель поверхности. Храним отметки GLO-30 с шагом около 32 м. */
import {PNG} from 'pngjs';
import {contours} from 'd3-contour';
import fs from 'node:fs';
const out='web/dem/';
const {x0,y0,cols,rows,z,bounds}=JSON.parse(fs.readFileSync('work/grid.json'));
const tile=256,N=2**z;
const sw=cols*tile,sh=rows*tile,step=3,w=Math.floor(sw/step),h=Math.floor(sh/step);
const all=new Float32Array(sw*sh);
for(let x=0;x<cols;x++)for(let y=0;y<rows;y++){
 const arr=PNG.sync.read(fs.readFileSync(out+z+'/'+(x+x0)+'/'+(y+y0)+'.png')).data;
 for(let j=0;j<tile;j++)for(let i=0;i<tile;i++){
   const k=4*(j*tile+i);
   all[(y*tile+j)*sw+x*tile+i]=((arr[k]<<16)+(arr[k+1]<<8)+arr[k+2])*.1-10000;
 }
}
const lon=x=>+(((x0+x/tile)/N)*360-180).toFixed(6);
const lat=y=>+(Math.atan(Math.sinh(Math.PI*(1-2*(y0+y/tile)/N)))*180/Math.PI).toFixed(6);
function pos(p){
 let [a,b]=p;
 return [((b+180)/360*N-x0)*tile,((1-Math.asinh(Math.tan(a*Math.PI/180))/Math.PI)*N/2-y0)*tile];
}
const field=new Float32Array(w*h),pixels=new PNG({width:w,height:h});
const colorStops=['2a46a3','098ad5','19cdb9','a5e67d','ffde59','ff9936','f34c37','ad1b54'].map(hex=>[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)));
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
for(let j=0;j<h;j++)for(let i=0;i<w;i++){
 let sum=0;for(let dj=0;dj<3;dj++)for(let di=0;di<3;di++)sum+=all[(j*3+dj)*sw+i*3+di];
 field[j*w+i]=sum/9;
}
const get=(x,y)=>field[clamp(y,0,h-1)*w+clamp(x,0,w-1)];
for(let j=0;j<h;j++)for(let i=0;i<w;i++){
 const p=(j*w+i)*4;
 const d=clamp((get(i,j)-120)/10,0,6.999),ix=Math.floor(d),u=d-ix;
 const shade=clamp((get(i+1,j)-get(i-1,j)+get(i,j+1)-get(i,j-1))*3.4,-46,30);
 for(let k=0;k<3;k++)pixels.data[p+k]=clamp(Math.round(colorStops[ix][k]*(1-u)+colorStops[ix+1][k]*u+shade),0,255);
 pixels.data[p+3]=255;
}
fs.writeFileSync(out+'elevation.png',PNG.sync.write(pixels,{colorType:2}));
if(field.some(n=>n<-32768||n>32767))throw Error('Для этой территории нужен другой диапазон высот');
fs.writeFileSync(out+'heights.bin',Buffer.from(Int16Array.from(field,n=>Math.round(n)).buffer));
const bands=contours().size([w,h]).smooth(true).thresholds([120,130,140,150,160,170,180,190,200,210,220])(field);
let fc={type:'FeatureCollection',features:[]};
for(const b of bands){
   for(const poly of b.coordinates)for(const ring of poly){
     if(ring.length<32)continue;
     // На рамке сетки контур разрывается, чтобы не рисовать прямоугольники.
     let line=[];
     function emit(){
       if(line.length>=6)fc.features.push({type:'Feature',geometry:{type:'LineString',coordinates:line},properties:{n:b.value+' м',m:b.value}});
       line=[];
     }
     for(let i=0;i<ring.length;i++){
       const [x,y]=ring[i];
       if(x<=.01||x>=w-.01||y<=.01||y>=h-.01){emit();continue}
       if(i%2===0||i===ring.length-1)line.push([lon(x*step),lat(y*step)]);
     }
     emit();
   }
}
fs.writeFileSync(out+'contours.json',JSON.stringify(fc));
const grid={x0,y0,width:w,height:h,step,extent:[lon(0),lat(h*step),lon(w*step),lat(0)],bounds};
fs.writeFileSync('work/grid-complete.json',JSON.stringify(grid));
console.log('Линий высоты',fc.features.length,grid);
