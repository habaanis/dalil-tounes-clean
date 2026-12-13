// Candidate server only: own-domain links, aggregate authorized redirects, no individual tracking.
import {randomBytes} from 'node:crypto';
import {publishedShareOptions} from '../../../../src/lib/businessCommunicationsSharing.mjs';
const domains={'Dalil Tounes':'https://dalil-tounes.com','Lienora France':'https://lienora.fr'};
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const codeOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{12}$/.test(v);
const targetOk=v=>typeof v==='string'&&(/^(showcase|catalogue)$/.test(v)||/^(product|service):[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v));
const labelOk=v=>typeof v==='string'&&v.trim().length>0&&v.length<=80&&!Array.from(v).some(c=>{const n=c.charCodeAt(0);return n<32||n===127});
const reserved=new Set('administration-demandes espace-client suivi-client preview preview-ouverture-adelaide demo demo-technique atelier-martin qr c api consentement contact tarifs notre-concept diagnostic choisir-ma-vitrine creer-ma-vitrine demande-informations paiement preparer-ma-vitrine regler-mon-solde merci confidentialite politique-confidentialite cookies mentions-legales conditions-generales conditions-generales-de-vente devenir-partenaire donner-mon-avis partager-lienora decouvrir-la-vitrine-business aux-saveurs-danis-portfolio-demo'.split(' '));
const blocked=()=>({status:'blocked'});
const own=(r,c)=>r&&r.brand===c.brand&&r.ownerId===c.ownerId&&r.scopeId===c.scopeId&&codeOk(r.code)&&targetOk(r.targetId)&&labelOk(r.label)&&typeof r.active==='boolean'&&Number.isSafeInteger(r.redirectCount)&&r.redirectCount>=0&&r.redirectCount<=1000000000000;
const headers={'Cache-Control':'no-store, max-age=0','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"};
const missing=()=>new Response('Lien indisponible / Link unavailable',{status:404,headers:{...headers,'Content-Type':'text/plain; charset=utf-8'}});
export function createCampaignLinks({brand,verifySession,repository,readPublication,allowRequest,clock=()=>Date.now()}){
 if(!Object.hasOwn(domains,brand)||typeof verifySession!=='function'||!repository||typeof repository.recordRedirect!=='function'||typeof readPublication!=='function'||typeof allowRequest!=='function')throw Error('invalid-context');
 const origin=domains[brand];
 const verified=c=>c&&c.brand===brand&&uuid(c.ownerId)&&uuid(c.scopeId)&&c.sessionVerified===true&&c.anonymous===false&&c.enabled===true&&c.connectEnabled===true;
 async function destination(row){
  // Trusted reader MUST check live owner rights, enabled pilots and published content.
  const snapshot=await readPublication({brand,scopeId:row.scopeId,ownerId:row.ownerId});
  if(!snapshot||snapshot.eligible!==true||snapshot.profile?.brand!==brand||snapshot.profile.scopeId!==row.scopeId||snapshot.profile.published!==true)return null;
  if(brand==='Lienora France'&&reserved.has(String(snapshot.profile.identifier).toLowerCase()))return null;
  const url=publishedShareOptions({brand,scopeId:row.scopeId,profile:snapshot.profile,catalogue:snapshot.catalogue,instant:new Date(clock()).toISOString()}).find(o=>o.id===row.targetId)?.url;
  return url?{url,snapshot}:null;
 }
 const safeRow=r=>({code:r.code,label:r.label,targetId:r.targetId,active:r.active,url:r.active?origin+'/c/'+r.code:null,redirectCount:r.redirectCount});
 return Object.freeze({
  async manage(request,authContext){
   try{
    if(!request||typeof request!=='object'||Array.isArray(request)||!uuid(request.scopeId)||!['list','create','revoke'].includes(request.operation))return blocked();
    const fields=request.operation==='create'?['operation','scopeId','targetId','label']:request.operation==='revoke'?['operation','scopeId','code']:['operation','scopeId'];
    if(Object.keys(request).some(k=>!fields.includes(k))||await allowRequest({kind:'manage',authContext})!==true)return blocked();
    const c=await verifySession({authorization:authContext?.authorization,scopeId:request.scopeId});
    if(!verified(c)||c.scopeId!==request.scopeId)return blocked();
    if(request.operation==='list'){
     const rows=await repository.list(c);
     if(!Array.isArray(rows)||rows.length>200||rows.some(r=>!own(r,c))||new Set(rows.map(r=>r.code)).size!==rows.length)return blocked();
     return {status:'ready',links:rows.map(safeRow)};
    }
    if(request.operation==='revoke'){
     if(!codeOk(request.code))return blocked();
     const row=await repository.revoke(c,request.code);
     return own(row,c)&&row.active===false&&row.code===request.code?{status:'revoked',link:safeRow(row)}:blocked();
    }
    if(!targetOk(request.targetId)||!labelOk(request.label))return blocked();
    const input={brand,ownerId:c.ownerId,scopeId:c.scopeId,targetId:request.targetId,label:request.label.trim()};
    if(!await destination(input))return blocked();
    const code=randomBytes(9).toString('base64url');
    const row=await repository.create(c,{...input,code});
    return own(row,c)&&row.active===true&&row.code===code&&row.targetId===input.targetId&&row.label===input.label?{status:'created',link:safeRow(row)}:blocked();
   }catch{return blocked();}
  },
  async resolve(request,networkContext){
   try{
    const url=new URL(request.url),match=/^\/c\/([A-Za-z0-9_-]{12})$/.exec(url.pathname);
    if(request.method!=='GET'||url.origin!==origin||url.search||!match||await allowRequest({kind:'resolve',networkContext})!==true)return missing();
    const row=await repository.find(match[1]);
    if(!row||row.brand!==brand||row.code!==match[1]||row.active!==true||!uuid(row.scopeId)||!uuid(row.ownerId)||!targetOk(row.targetId))return missing();
    const location=await destination(row);if(!location)return missing();
    const current=await repository.find(match[1]);
    if(!current||current.active!==true||current.code!==row.code||current.brand!==brand||current.scopeId!==row.scopeId||current.ownerId!==row.ownerId||current.targetId!==row.targetId)return missing();
    // Atomic increment checks the active link and business rights again.
    // Count generated redirects, never unique visitors, arrivals or sales.
    if(await repository.recordRedirect({brand,code:row.code,scopeId:row.scopeId,ownerId:row.ownerId,targetId:row.targetId,publication:location.snapshot})!==true)return missing();
    return new Response(null,{status:302,headers:{...headers,Location:location.url}});
   }catch{return missing();}
  }
 });
}
