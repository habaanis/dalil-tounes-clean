import {governorates} from './regionalGeometry.tn.mjs';
export function project(lon,lat){return {x:lon*.82,y:-lat};}
function inRing(lon,lat,ring){
 let inside=false;
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const [xi,yi]=ring[i],[xj,yj]=ring[j];
  if((yi>lat)!==(yj>lat)&&lon<(xj-xi)*(lat-yi)/(yj-yi)+xi)inside=!inside;
 }
 return inside;
}
export function coverage(lon,lat){
 if(!Number.isFinite(lon)||!Number.isFinite(lat)||lon<7||lon>12||lat<30||lat>38)return false;
 return governorates.some(g=>g.polygons.some(p=>inRing(lon,lat,p[0])&&!p.slice(1).some(r=>inRing(lon,lat,r))));
}
export function regionalPaths(){
 return governorates.map(g=>({code:g.code,fr:g.fr,ar:g.ar,path:g.polygons.map(p=>p.map(r=>r.map(([lon,lat],i)=>{const a=project(lon,lat);return (i===0?'M':'L')+a.x.toFixed(5)+' '+a.y.toFixed(5);}).join(' ')+'Z').join(' ')).join(' ')}));
}
