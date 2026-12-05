// Public links only. Inputs must come from the verified publication reader.
// No arbitrary URLs, private agenda capabilities, sending or persistence.
const brands=['Dalil Tounes','Lienora France'];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const identifierPattern=/^[a-z0-9][a-z0-9-]{0,159}$/i;
const validInstant=v=>typeof v==='string'&&/(Z|[+-]\d{2}:\d{2})$/.test(v)&&Number.isFinite(Date.parse(v));
export function publishedShareOptions({brand,scopeId,profile,catalogue,instant}){
 if(!brands.includes(brand)||typeof scopeId!=='string'||!scopeId.trim()||!validInstant(instant))throw Error('invalid-context');
 if(!profile||profile.scopeId!==scopeId||profile.brand!==brand||profile.published!==true||typeof profile.identifier!=='string'||!identifierPattern.test(profile.identifier))return [];
 const fr=brand==='Lienora France';
 const base=fr?'https://lienora.fr/'+encodeURIComponent(profile.identifier):'https://app.dalil-tounes.com/'+encodeURIComponent(profile.identifier)+'/cv?skip-opening=1';
 const options=[{id:'showcase',kind:'showcase',title:'',target:'showcase',url:base}];
 if(!catalogue||!Array.isArray(catalogue.products)||!Array.isArray(catalogue.services))return options;
 const all=[...catalogue.products.map(x=>({x,kind:'product'})),...catalogue.services.map(x=>({x,kind:'service'}))];
 const counts=new Map();
 for(const {x} of all)if(x&&typeof x.id==='string'&&uuid.test(x.id)){const k=x.id.toLowerCase();counts.set(k,(counts.get(k)||0)+1);}
 const rows=[];
 for(const {x,kind} of all){
  if(!x||typeof x.id!=='string'||!uuid.test(x.id)||counts.get(x.id.toLowerCase())!==1||typeof x.title!=='string'||!x.title.trim()||x.title.length>200||x.currency!==(fr?'EUR':'TND')||!validInstant(x.approvedAt)||Date.parse(x.approvedAt)>Date.parse(instant))continue;
  const direct=fr&&kind==='product';
  rows.push({id:kind+':'+x.id.toLowerCase(),kind,title:x.title.trim(),target:direct?'product':'showcase',url:direct?base+'?boutiqueProduct='+encodeURIComponent(x.id):base});
 }
 if(rows.some(x=>x.kind==='product'))options.push({id:'catalogue',kind:'catalogue',title:'',target:fr?'catalogue':'showcase',url:fr?base+'?boutique=1':base});
 return [...options,...rows];
}
export async function readPublishedShareOptions({brand,scopeId,instant,verifyAccess,readProfile,readCatalogue}){
 if(!brands.includes(brand)||typeof scopeId!=='string'||!scopeId.trim()||!validInstant(instant))throw Error('invalid-context');
 await verifyAccess();
 const profile=await readProfile();
 if(!publishedShareOptions({brand,scopeId,profile,catalogue:null,instant}).length)return [];
 const catalogue=await readCatalogue();
 await verifyAccess();
 const latest=await readProfile();
 if(!latest||latest.identifier!==profile.identifier)return [];
 return publishedShareOptions({brand,scopeId,profile:latest,catalogue,instant});
}
export function revalidatedShareOption(previous,options){
 if(!previous||!Array.isArray(options))return null;
 const matches=options.filter(x=>x.id===previous.id&&x.kind===previous.kind&&x.title===previous.title&&x.url===previous.url&&x.target===previous.target);
 return matches.length===1?matches[0]:null;
}
