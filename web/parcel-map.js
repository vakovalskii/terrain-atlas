'use strict';
// Only coordinates and drawing classes are passed to MapLibre. Labels stay in the tab.
window.parcelMap=function({map,flat,project,bounds}){
 const definitions={
    lot:{fill:'#2174f6',opacity:.12,stroke:'#124ec1',width:2},
    zone:{fill:'#ff7231',opacity:.29,stroke:'#b63c0c',width:2,dashed:true},
    selected:{fill:'#095eff',opacity:.17,stroke:'#072c83',width:3},
    overlap:{fill:'#e33b15',opacity:.61,stroke:'#9d2213',width:1}
 };
 const source='file-polygons';
 let svg;
 function position(){
    if(!svg)return;
    const [w,s,e,n]=bounds,a=project([w,n]),b=project([e,s]);
    Object.assign(svg.style,{left:a.x+'px',top:a.y+'px',width:(b.x-a.x)+'px',height:(b.y-a.y)+'px'});
 }
 function drawFlat(rows){
    svg?.remove();svg=null;
    if(!rows.length)return;
    const ns='http://www.w3.org/2000/svg',unit=1e6;
    const [w,s,e,n]=bounds;
    svg=document.createElementNS(ns,'svg');
    svg.setAttribute('id','flatPolygons');
    svg.setAttribute('viewBox',`0 0 ${(e-w)*unit} ${(n-s)*unit}`);
    svg.setAttribute('preserveAspectRatio','none');
    svg.setAttribute('aria-hidden','true');
    for(const {geometry,properties:{kind}} of rows){
       const d=definitions[kind];
       const path=document.createElementNS(ns,'path');
       path.setAttribute('d',geometry.coordinates.flatMap(p=>p.map(ring=>'M'+ring.map(([x,y])=>[(x-w)*unit,(n-y)*unit].join(',')).join('L')+'Z')).join(''));
       path.setAttribute('fill-rule','evenodd');path.setAttribute('vector-effect','non-scaling-stroke');
       path.setAttribute('fill',d.fill);path.setAttribute('fill-opacity',d.opacity);
       path.setAttribute('stroke',d.stroke);path.setAttribute('stroke-width',d.width);
       if(d.dashed)path.setAttribute('stroke-dasharray','7 4');
       svg.append(path);
    }
    flat.append(svg);position();
 }
 function draw(rows){
    if(flat){drawFlat(rows);return}
    const data={type:'FeatureCollection',features:rows};
    if(map.getSource(source)){map.getSource(source).setData(data);return}
    if(!rows.length)return;
    map.addSource(source,{type:'geojson',data,tolerance:0,maxzoom:18});
    for(const [kind,style] of Object.entries(definitions)){
       const filter=['==',['get','kind'],kind];
       const add=(id,type,paint)=>map.addLayer({id:'file-'+kind+'-'+id,source,type,filter,paint},'boundary-halo');
       add('fill','fill',{'fill-color':style.fill,'fill-opacity':style.opacity});
       if(!style.dashed&&kind!=='overlap')add('halo','line',{'line-color':'#fff','line-width':style.width+2,'line-opacity':.83});
       const paint={'line-color':style.stroke,'line-width':style.width};
       if(style.dashed)paint['line-dasharray']=[3,2];
       add('edge','line',paint);
    }
 }
 return {draw,position};
};
