// Only callers with a public projection may request a map. No geocoder, location API or tile prefetch.
export function mapProjection(value){
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const {name,address,latitude,longitude}=value;
 if(typeof name!=='string'||!name.trim()||name.length>160||typeof address!=='string'||!address.trim()||address.length>300)return null;
 // Web Mercator map extent; avoid invalid polar bounds.
 if(typeof latitude!=='number'||typeof longitude!=='number'||!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>85||Math.abs(longitude)>180)return null;
 return {name,address,latitude,longitude};
}
export function matchesPublicPoint(before,after){
 const a=mapProjection(before),b=mapProjection(after);
 return !!a&&!!b&&a.name===b.name&&a.address===b.address&&a.latitude===b.latitude&&a.longitude===b.longitude;
}
export function publicMapUrls(value){
 const p=mapProjection(value);if(!p)return null;
 const {latitude:lat,longitude:lon}=p;
 const fixed=n=>String(Number(n.toFixed(6)));
 // At the dateline use the in-range portion of the bounding box, not a wrapped coordinate.
 const dx=0.012,dy=0.009;
 const bbox=[Math.max(-180,lon-dx),Math.max(-85.051128,lat-dy),Math.min(180,lon+dx),Math.min(85.051128,lat+dy)].map(fixed).join(',');
 const marker=[fixed(lat),fixed(lon)].join(',');
 const frame=new URL('https://www.openstreetmap.org/export/embed.html');frame.searchParams.set('bbox',bbox);frame.searchParams.set('layer','mapnik');frame.searchParams.set('marker',marker);
 const link=new URL('https://www.openstreetmap.org/');link.searchParams.set('mlat',fixed(lat));link.searchParams.set('mlon',fixed(lon));link.hash='map=16/'+fixed(lat)+'/'+fixed(lon);
 return {frame:frame.href,link:link.href};
}
export async function freshPublicMap({point,load,eligible=()=>true}){
 const p=mapProjection(point);if(!p||typeof load!=='function'||typeof eligible!=='function')return null;
 try{
  if(!eligible())return null;
  const rows=await load();
  if(!eligible()||!Array.isArray(rows)||rows.length>200||!rows.some(r=>matchesPublicPoint(p,r)))return null;
  return publicMapUrls(p);
 }catch{return null;}
}
