import {useState,useId} from 'react';
import type {PrivatePoint} from './network-pilot-port.mjs';
import {coverage,project,regionalPaths} from './regional-map-tn.mjs';
const regions=regionalPaths();
const center=project(9.7,34),width=4.8,height=8.2;
const cap=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
type Camera={x:number;y:number;zoom:number};
export default function PrivateRegionalMap({point,locale}:{point:PrivatePoint;locale:'fr'|'ar'}){
 const ar=locale==='ar';
 const id=useId(),p=project(point.longitude,point.latitude);
 const [camera,setCamera]=useState<Camera>({...center,zoom:1});
 const w=width/camera.zoom,h=height/camera.zoom;
 const zoom=(factor:number)=>setCamera(c=>({...c,zoom:cap(c.zoom*factor,1,6)}));
 const pan=(x:number,y:number)=>setCamera(c=>({...c,x:cap(c.x+x*width/c.zoom,7*.82,12*.82),y:cap(c.y+y*height/c.zoom,-38,-30)}));
 const outside=Math.abs(p.x-camera.x)>w/2||Math.abs(p.y-camera.y)>h/2;
 if(!coverage(point.longitude,point.latitude))return <p>{ar?'خارج حدود الخريطة المبسطة. الإحداثيات فقط.':'Hors couverture du fond tunisien simplifié. Coordonnées vérifiées uniquement.'}</p>;
 return <div dir={ar?'rtl':'ltr'} style={{display:'grid',gap:8,minWidth:0}}>
  <svg role="img" aria-labelledby={id} viewBox={[camera.x-w/2,camera.y-h/2,w,h].join(' ')} style={{display:'block',width:'100%',height:260,background:'#e9f1f3',border:'1px solid #dfcda8',borderRadius:8}}>
   <title id={id}>{ar?'خريطة خاصة للولايات':'Carte privée des gouvernorats'} — {point.name}</title>
   {regions.map(r=><path key={r.code} d={r.path} fill="#f3e8cd" fillRule="evenodd" stroke="#97815d" strokeWidth={0.65} vectorEffect="non-scaling-stroke"><title>{ar?r.ar:r.fr}</title></path>)}
   {!outside&&<g data-private-marker="true"><circle cx={p.x} cy={p.y} r={w*.019} fill="#ae282e" stroke="#fff" strokeWidth={2} vectorEffect="non-scaling-stroke"/><title>{point.name} · {ar?'موقع تم التحقق منه':'position vérifiée'}</title></g>}
  </svg>
  <div className="bc-row" role="group" aria-label={ar?"تكبير الخريطة":"Zoom de la carte régionale"}>
   <button type="button" aria-label={ar?"تصغير":"Zoom arrière"} disabled={camera.zoom<=1} onClick={()=>zoom(1/1.5)}>−</button>
   <button type="button" aria-label={ar?"تكبير":"Zoom avant"} disabled={camera.zoom>=6} onClick={()=>zoom(1.5)}>+</button>
   <button type="button" onClick={()=>setCamera({...p,zoom:4})}>{ar?'توسيط على النقطة':'Centrer sur le point'}</button>
   <button type="button" onClick={()=>setCamera({...center,zoom:1})}>{ar?'نظرة عامة':'Vue générale'}</button>
  </div>
  <div className="bc-row" role="group" aria-label={ar?"تحريك الخريطة":"Déplacer la carte"}>
   <button type="button" aria-label={ar?"تحريك شمالاً":"Déplacer vers le nord"} onClick={()=>pan(0,-.2)}>↑</button><button type="button" aria-label={ar?"تحريك غرباً":"Déplacer vers l’ouest"} onClick={()=>pan(-.2,0)}>←</button><button type="button" aria-label={ar?"تحريك شرقاً":"Déplacer vers l’est"} onClick={()=>pan(.2,0)}>→</button><button type="button" aria-label={ar?"تحريك جنوباً":"Déplacer vers le sud"} onClick={()=>pan(0,.2)}>↓</button>
  </div>
  {outside&&<p role="status">{ar?'النقطة خارج الإطار. استخدم زر التوسيط.':'Le point est hors du cadre. Utilisez « Centrer sur le point ».'}</p>}
  <p style={{fontSize:12,margin:0}}>{ar?'حدود الولايات مبسطة، دون شوارع أو مسارات.':'Fond simplifié des gouvernorats, sans rues ni itinéraires. Repérage uniquement.'} © OpenStreetMap contributors · Map Tunisia — Alaa Taieb · ODbL 1.0. <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">{ar?'الترخيص':'Licence'}</a> · <a href="https://github.com/Alaa-Taieb/map-tunisia" target="_blank" rel="noopener noreferrer">{ar?'مصدر البيانات المفتوحة':'Source des données ouvertes'}</a> · <a href="/open-data/distribution/tn-governorates.geojson" download>{ar?'تنزيل حدود الولايات':'Télécharger les limites des gouvernorats'}</a></p>
 </div>;
}
