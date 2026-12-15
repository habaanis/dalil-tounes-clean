import {Buffer} from 'node:buffer';
// Candidate same-origin recipient screen. Not registered in any production router.
// Host must supply trusted private descriptor reader and distributed rate limiter.
import {readFileSync} from 'node:fs';
import {createHmac,timingSafeEqual} from 'node:crypto';
import {consentTokenHash} from './consentLifecycle.mjs';
const css=readFileSync(new URL('../recipient/consent.css',import.meta.url),'utf8');
const js=readFileSync(new URL('../recipient/consent.js',import.meta.url),'utf8');
const copy={
 fr:{heading:'Vos préférences de communication',intro:'Choisissez si vous souhaitez recevoir les actualités et offres de ce professionnel. Aucun compte ni application nécessaire.',confirm:'Confirmer mon autorisation',withdraw:'Me désabonner',accept:'Je souhaite recevoir les actualités et offres par ce canal. Je peux retirer mon autorisation à tout moment.',loading:'Vérification du lien…',invalid:'Ce lien ne permet pas de confirmer votre choix. Vérifiez le lien reçu ou demandez un nouveau lien au professionnel.',confirmed:'Votre autorisation est enregistrée.',withdrawn:'Votre désabonnement est enregistré.',uncertain:'Votre choix n’a pas pu être confirmé. Réessayez avec le lien reçu.',pending:'Enregistrement de votre choix…',email:'E-mail',whatsapp:'WhatsApp',notice:'Version de la notice',legal:'Votre choix concerne uniquement le professionnel et le canal indiqués. Le retrait reste possible grâce au lien de désabonnement.'},
 en:{heading:'Your communication preferences',intro:'Choose whether to receive updates and offers from this business. No account or app required.',confirm:'Confirm my permission',withdraw:'Unsubscribe',accept:'I want to receive updates and offers through this channel. I can withdraw my permission at any time.',loading:'Checking your link…',invalid:'This link cannot confirm your choice. Check the original link or ask the business for a new one.',confirmed:'Your permission has been recorded.',withdrawn:'Your unsubscribe request has been recorded.',uncertain:'Your choice could not be confirmed. Try again using the original link.',pending:'Recording your choice…',email:'Email',whatsapp:'WhatsApp',notice:'Notice version',legal:'Your choice applies only to the business and channel shown. You can withdraw using the unsubscribe link.'},
 ar:{heading:'تفضيلات التواصل',intro:'اختر ما إذا كنت ترغب في تلقي أخبار وعروض هذا المحترف. لا حاجة إلى حساب أو تطبيق.',confirm:'تأكيد موافقتي',withdraw:'إلغاء الاشتراك',accept:'أرغب في تلقي الأخبار والعروض عبر هذه القناة. يمكنني سحب موافقتي في أي وقت.',loading:'جارٍ التحقق من الرابط…',invalid:'لا يمكن تأكيد اختيارك بهذا الرابط. تحقق من الرابط الذي تلقيته أو اطلب رابطًا جديدًا.',confirmed:'تم تسجيل موافقتك.',withdrawn:'تم تسجيل إلغاء اشتراكك.',uncertain:'لم يتم تأكيد اختيارك. أعد المحاولة باستخدام الرابط الأصلي.',pending:'جارٍ تسجيل اختيارك…',email:'البريد الإلكتروني',whatsapp:'واتساب',notice:'إصدار الإشعار',legal:'يقتصر اختيارك على المحترف والقناة الموضحين. يمكنك سحب موافقتك عبر رابط إلغاء الاشتراك.'}
};
const headers={'Cache-Control':'no-store, max-age=0','Pragma':'no-cache','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','X-Robots-Tag':'noindex, nofollow, noarchive','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'"};
const response=(body,type,status=200)=>new Response(body,{status,headers:{...headers,'Content-Type':type}});
const json=(body,status=200)=>response(JSON.stringify(body),'application/json; charset=utf-8',status);
const fail=(status=400)=>json({status:'unconfirmed'},status);
const token=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v);
const actions=['confirm','withdraw'];
const descriptorValid=d=>d&&typeof d.businessName==='string'&&d.businessName.trim().length>0&&d.businessName.length<=120&&['email','whatsapp'].includes(d.channel)&&typeof d.noticeVersion==='string'&&d.noticeVersion.length>0&&d.noticeVersion.length<=100;
const safe=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const emailCopy={
 fr:{requestHeading:'Vérifier mon adresse e-mail',requestHint:'Vous pouvez demander un e-mail de vérification. Cela ne vaut pas consentement.',requestButton:'Demander mon code',requeststatus:'Si la demande est admissible, un e-mail de vérification vous sera adressé. Aucun consentement n’a été enregistré.',codeHeading:'Confirmer mon adresse',codeLabel:'Code à 6 chiffres',codeButton:'Vérifier le code',codeHint:'Saisissez le code reçu par e-mail. Il expire après 15 minutes.',withdrawLabel:'Code de désabonnement',withdrawButton:'Me désabonner',withdrawHint:'Collez ici le code long de retrait reçu par e-mail.'},
 en:{requestHeading:'Verify my email address',requestHint:'You may request a verification email. This does not grant consent.',requestButton:'Request my code',requeststatus:'If the request is eligible, a verification email will be sent. No consent has been recorded.',codeHeading:'Confirm my email address',codeLabel:'6-digit code',codeButton:'Check code',codeHint:'Enter the code received by email. It expires after 15 minutes.',withdrawLabel:'Unsubscribe code',withdrawButton:'Unsubscribe',withdrawHint:'Paste the long withdrawal code received by email here.'},
 ar:{requestHeading:'التحقق من بريدي الإلكتروني',requestHint:'يمكنك طلب رسالة تحقق. هذا لا يعني الموافقة.',requestButton:'طلب الرمز',requeststatus:'إذا كان الطلب مؤهلاً، ستصلك رسالة تحقق. لم يتم تسجيل أي موافقة.',codeHeading:'تأكيد عنوان البريد',codeLabel:'رمز من 6 أرقام',codeButton:'التحقق من الرمز',codeHint:'أدخل الرمز الذي وصلك بالبريد. تنتهي صلاحيته بعد 15 دقيقة.',withdrawLabel:'رمز إلغاء الاشتراك',withdrawButton:'إلغاء الاشتراك',withdrawHint:'ألصق هنا رمز السحب الطويل الذي وصلك بالبريد.'}
};
function emailControls(brand,lang,enabled){
 if(!['Dalil Tounes','Lienora France'].includes(brand))return '';
 const t=emailCopy[lang],e=safe;
 return (enabled?'<section id="email-request" hidden><h2>'+e(t.requestHeading)+'</h2><p>'+e(t.requestHint)+'</p><label for="request-address">'+e(copy[lang].email)+'</label><input id="request-address" type="email" autocomplete="email" maxlength="254" required><button id="request-code" type="button">'+e(t.requestButton)+'</button></section>':'')+
 '<section id="code-entry" hidden><h2>'+e(t.codeHeading)+'</h2><p>'+e(t.codeHint)+'</p><label for="consent-code">'+e(t.codeLabel)+'</label><input id="consent-code" type="text" inputmode="numeric" autocomplete="one-time-code" autocapitalize="none" spellcheck="false" maxlength="6" pattern="[0-9]{6}" aria-describedby="email-code-help"><button id="check-code" type="button">'+e(t.codeButton)+'</button><p id="email-code-help" class="legal">'+e(t.codeHint)+'</p><label for="withdraw-code">'+e(t.withdrawLabel)+'</label><input id="withdraw-code" type="text" inputmode="text" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="60"><p class="legal">'+e(t.withdrawHint)+'</p><button id="check-withdraw" type="button">'+e(t.withdrawButton)+'</button></section>';
}
function page(brand,lang,emailEnabled){
 const t=copy[lang];const attrs=Object.entries({...t,...emailCopy[lang]}).map(([k,v])=>' data-'+k+'="'+safe(v)+'"').join('');
 return '<!doctype html><html lang="'+lang+'" dir="'+(lang==='ar'?'rtl':'ltr')+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>'+safe(t.heading)+' · '+safe(brand)+'</title><link rel="stylesheet" href="/consentement/style.css"><script defer src="/consentement/client.js"></script></head><body data-brand="'+safe(brand)+'"'+attrs+'><main><header><span class="brand">'+safe(brand)+'</span></header><h1>'+safe(t.heading)+'</h1><p>'+safe(t.intro)+'</p><p id="status" role="status" aria-live="polite">'+safe(t.loading)+'</p><section id="choice" hidden aria-labelledby="business"><h2 id="business"></h2><p id="channel"></p><p id="notice"></p><label id="accept-row" hidden><input id="accept" type="checkbox"> <span>'+safe(t.accept)+'</span></label><p class="legal">'+safe(t.legal)+'</p><button id="submit" type="button" disabled></button></section>'+emailControls(brand,lang,emailEnabled)+'<nav aria-label="Languages"><a href="?lang=fr" data-lang="fr">FR</a><a href="?lang=en" data-lang="en">EN</a><a href="?lang=ar" data-lang="ar">العربية</a></nav></main></body></html>';
}
async function smallBody(request){
 if(!request.body)return null;
 const reader=request.body.getReader(),chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>2048){await reader.cancel();return null;}chunks.push(Buffer.from(value));}
 return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{return null;}finally{reader.releaseLock();}
}
export function createRecipientConsentHandler({origin,brand,secret,lifecycle,describe,allowRequest,manualWithdrawal,requestEmail,emailOtp,clock=()=>Date.now()}){
 const url=new URL(origin);
 if(url.origin!==origin||!['https:','http:'].includes(url.protocol)||url.protocol==='http:'&&url.hostname!=='127.0.0.1'||!['Dalil Tounes','Lienora France'].includes(brand)||!Buffer.isBuffer(secret)||secret.length<32||typeof describe!=='function'||typeof allowRequest!=='function'||typeof lifecycle?.act!=='function')throw Error('invalid-context');
 const seal=(action,digest,d,bucket)=>createHmac('sha256',secret).update(JSON.stringify(['recipient-view-v1',brand,origin,action,digest,d.businessName,d.channel,d.noticeVersion,bucket])).digest('hex');
 const compare=(a,b)=>typeof a==='string'&&/^[a-f0-9]{64}$/.test(a)&&timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));
 return async function handle(request,networkContext){
  try{
   const u=new URL(request.url);if(u.origin!==origin)return fail(403);
   if(request.method==='GET'){
    if(u.pathname==='/consentement'){const q=u.searchParams.get('lang');return response(page(brand,Object.hasOwn(copy,q)?q:'fr',typeof requestEmail==='function'),'text/html; charset=utf-8');}
    if(u.pathname==='/consentement/style.css')return response(css,'text/css; charset=utf-8');
    if(u.pathname==='/consentement/client.js')return response(js,'application/javascript; charset=utf-8');
    return fail(404);
   }
   if(request.method!=='POST'||u.pathname!=='/consentement/action')return fail(405);
   if(u.search||request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')==='cross-site'||request.headers.get('content-type')?.split(';')[0]!=='application/json')return fail(403);
   const p=await smallBody(request);
   if(p?.operation==='request-email'){
    if(typeof requestEmail!=='function')return fail(503);
    if(!p||Array.isArray(p)||typeof p!=='object'||Object.keys(p).length!==4||!['operation','email','invitation','language'].every(k=>Object.hasOwn(p,k)))return fail();
    const result=await requestEmail({email:p.email,invitation:p.invitation,language:p.language});
    return result?.status==='received'&&typeof result.challengeRef==='string'&&/^[0-9a-f-]{36}$/i.test(result.challengeRef)?json({status:'received',challengeRef:result.challengeRef}):fail(503);
   }
   if(p?.operation==='inspect-email-code'||p?.operation==='apply-email-code'){
    if(!emailOtp||typeof emailOtp.inspect!=='function'||typeof emailOtp.confirm!=='function')return fail(503);
    if(await allowRequest(networkContext)!==true)return fail(429);
    const inspect=p.operation==='inspect-email-code',keys=inspect?['operation','challengeRef','code']:['operation','challengeRef','code','explicit','receipt'];
    if(!p||Array.isArray(p)||typeof p!=='object'||Object.keys(p).length!==keys.length||keys.some(k=>!Object.hasOwn(p,k))||typeof p.challengeRef!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(p.challengeRef)||typeof p.code!=='string'||! /^[0-9]{6}$/.test(p.code)||!inspect&&(p.explicit!==true||typeof p.receipt!=='string'))return fail();
    const d=await emailOtp.inspect({challengeRef:p.challengeRef,code:p.code});
    if(!descriptorValid(d)||d.available!==true||typeof d.digest!=='string'||!/^[a-f0-9]{64}$/.test(d.digest))return fail();
    const bucket=Math.floor(clock()/300000);
    if(inspect)return json({status:'ready',businessName:d.businessName,channel:d.channel,noticeVersion:d.noticeVersion,receipt:seal('confirm',d.digest,d,bucket)});
    if(![bucket,bucket-1].some(v=>compare(p.receipt,seal('confirm',d.digest,d,v))))return fail();
    const result=await emailOtp.confirm({challengeRef:p.challengeRef,code:p.code,explicit:true});
    return result?.status==='confirmed'?json({status:'confirmed'}):fail();
   }
   // Existing distributed limiter remains mandatory for inspect/apply; intake has its own check.
   if(await allowRequest(networkContext)!==true)return fail(429);
   if(!p||Array.isArray(p)||typeof p!=='object'||!['inspect','apply'].includes(p.operation)||!actions.includes(p.action)||!token(p.value))return fail();
   const allowed=p.operation==='inspect'?['operation','action','value']:['operation','action','value','explicit','receipt'];
   if(Object.keys(p).some(k=>!allowed.includes(k)))return fail();
   if(p.operation==='apply'&&(p.explicit!==true||typeof p.receipt!=='string'))return fail();
   const originalDigest=consentTokenHash(secret,brand,p.action,p.value);
   const manualDigest=p.action==='withdraw'&&manualWithdrawal?await manualWithdrawal.resolve(p.value):null;
   const digest=manualDigest||originalDigest;
   const d=await describe({action:p.action,digest});
   if(!descriptorValid(d)||d.available!==true)return fail();
   const bucket=Math.floor(clock()/300000);
   if(p.operation==='inspect')return json({status:'ready',businessName:d.businessName,channel:d.channel,noticeVersion:d.noticeVersion,receipt:seal(p.action,digest,d,bucket)});
   if(![bucket,bucket-1].some(v=>compare(p.receipt,seal(p.action,digest,d,v))))return fail();
   const result=manualDigest?await manualWithdrawal.apply(p.value):await lifecycle.act({method:'POST',action:p.action,value:p.value,explicit:true});
   const expected=p.action==='confirm'?'confirmed':'withdrawn';
   return result?.status===expected?json({status:expected}):fail();
  }catch{return fail(503);}
 };
}
