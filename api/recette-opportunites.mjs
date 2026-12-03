// Mobile test-only harness, reusing the existing opportunity workflow.
// No Supabase, no production account, no network calls, no real data or money.
// Dedicated preview login, signed short-lived browser cookie (not a database).
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { createPilotWorkflow, submitPilotRequest, approvePilotRequest, unlockPilotRequest, readPilotContact, reportPilotRequest } from '../src/lib/businessNeedsPilotWorkflow.mjs';

const COOKIE='__Host-dalil-opportunities-recipe';
const USER='pro-recette@example.invalid';
const BRANCHES=['preview/opportunites-commerciales-site','preview/opportunites-commerciales-app'];
const HOURS=8;
const PROFILE='demo-pro';
const FIXTURES=[
 {id:'mariage',title:'Buffet pour un mariage fictif',description:'120 invités à Sousse. Recherche d’un traiteur.',phone:'+21600000000',budget_min:'2500',budget_max:'3500'},
 {id:'entreprise',title:'Repas pour une entreprise fictive',description:'30 repas pour une réunion professionnelle à Sousse.',phone:'+21600000001',budget_min:'300',budget_max:'600'},
 {id:'anniversaire',title:'Buffet pour un anniversaire fictif',description:'20 personnes à Sousse.',phone:'+21600000002',budget_min:'200',budget_max:'400'},
];
const reasons=['invalid_contact','quote_refused','no_reply','other'];
const safe=(a,b)=>timingSafeEqual(createHash('sha256').update(String(a)).digest(),createHash('sha256').update(String(b)).digest());
const mac=(value,key)=>createHmac('sha256',key).update(value).digest('base64url');
function config(env) {
  if(env.VERCEL_ENV!=='preview'||!BRANCHES.includes(env.VERCEL_GIT_COMMIT_REF||''))return null;
  const password=env.DALIL_OPPORTUNITIES_RECIPE_PASSWORD;
  const key=env.DALIL_OPPORTUNITIES_RECIPE_KEY;
  if(typeof password!=='string'||password.length<20||typeof key!=='string'||key.length<40)return null;
  return {password,key};
}
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function sessionKey(payload,key) {
  const value=Buffer.from(JSON.stringify(payload)).toString('base64url');
  return value+'.'+mac(value,key);
}
function decodeSession(token,key,now) {
  try {
    if(typeof token!=='string'||token.length>3000)return null;
    const [value,sig,...extra]=token.split('.');
    if(extra.length||!value||!sig||!safe(mac(value,key),sig))return null;
    const p=JSON.parse(Buffer.from(value,'base64url').toString('utf8'));
    if(p.user!==USER||!Number.isFinite(p.started)||p.started>now||p.started+HOURS*3600000<=now||!Array.isArray(p.events)||p.events.length>12)return null;
    if(p.events.some(e=>!FIXTURES.some(f=>f.id===e.id)||!['unlock','report','mark_read'].includes(e.action)||(e.action==='report'&&!reasons.includes(e.reason))))return null;
    return p;
  }catch{return null;}
}
function workflow(p,now) {
  let state=createPilotWorkflow([{id:PROFILE,name:'Traiteur de recette',categories:['Traiteur'],city:'Sousse',governorate:'Sousse',verified:true,optIn:true,active:true}]);
  const start=new Date(p.started).toISOString();
  const deadline=new Date(p.started+7*86400000).toISOString().slice(0,10);
  for(const f of FIXTURES){
    const input={requesterKind:'individual',type:'service_provider_search',urgency:'normal',title:f.title,description:f.description,contact_name:'Client DEMO '+f.id,city:'Sousse',governorate:'Sousse',category:'Traiteur',deadline,company_name:'',contact_phone:f.phone,contact_email:'contact@example.invalid',sameWhatsApp:true,whatsapp:'',budget_min:f.budget_min,budget_max:f.budget_max,consent:true};
    const submitted=submitPilotRequest(state,input,'phone',f.id,start);
    if(submitted.result!=='submitted')throw new Error('recipe_fixture_submission_failed');
    const approved=approvePilotRequest(submitted.state,f.id,start);
    if(approved.result!=='approved')throw new Error('recipe_fixture_approval_failed');
    state=approved.state;
  }
  for(const e of p.events) {
    if(e.action==='mark_read')continue;
    const date=new Date(p.started).toISOString();
    state=(e.action==='unlock'?unlockPilotRequest(state,e.id,PROFILE,date):reportPilotRequest(state,e.id,PROFILE,e.reason,date)).state;
  }
  return state;
}
const headers={'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store, max-age=0','X-Robots-Tag':'noindex, nofollow, noarchive','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
const page=(body)=>'<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Dalil Tounes · Recette professionnelle</title><style>*,*::before,*::after{box-sizing:border-box}body{margin:0;background:#f8f6f2;color:#292725;font:15px/1.5 system-ui,sans-serif}main{max-width:620px;margin:auto;padding:20px 16px 36px}header{border-bottom:1px solid #d5bd79;padding-bottom:14px;margin-bottom:16px}h1{font:600 26px/1.2 Georgia,serif;margin:3px 0 8px}h2{font:600 21px Georgia,serif;margin:18px 0 10px}h3{font-size:16px;margin:0 0 8px}p{margin:5px 0 9px}.notice{font-size:13px;color:#625b4f;background:#fff9e7;border:1px solid #d5bd79;padding:10px;border-radius:8px}.box{background:#fff;border:1px solid #e4d6aa;border-radius:11px;padding:14px;margin:10px 0;overflow-wrap:anywhere}button,input,select{font:inherit;width:100%;padding:11px;border-radius:8px}button{background:#292725;color:white;border:1px solid #292725;min-height:44px;font-weight:600;cursor:pointer;margin-top:8px}button.alt{background:white;color:#292725;border-color:#b69b54}input,select{border:1px solid #bbb;background:white;color:#292725}label{display:block;margin:10px 0 4px}small,.muted{color:#625b4f}.balance{font:600 34px Georgia,serif;color:#285642}.green{color:#285642}.err{color:#9e2525}.flex{display:flex;justify-content:space-between;align-items:center;gap:12px}.flex form{margin:0}form{margin:8px 0}.tiny{font-size:12px}</style></head><body><main><header><small>DALIL TOUNES · ESPACE DE RECETTE</small><h1>Opportunités professionnelles</h1></header><p class="notice">Démonstration isolée · données entièrement fictives · aucun paiement. Ne saisissez ni identifiants réels ni coordonnées de clients.</p>'+body+'</main></body></html>';
const form=(action,body,extra='')=>'<form method="post"><input type="hidden" name="action" value="'+escape(action)+'">'+extra+body+'</form>';
const hidden=(key,value)=>'<input type="hidden" name="'+escape(key)+'" value="'+escape(value)+'">';
const login=(message='')=>page('<section class="box"><h2>Connexion professionnelle de test</h2>'+(message?'<p role="alert" class="err">'+escape(message)+'</p>':'')+form('login','<label for="email">Identifiant de recette</label><input id="email" name="email" type="email" autocomplete="off" required maxlength="120" value="'+USER+'"><label for="password">Mot de passe de recette</label><input id="password" name="password" type="password" autocomplete="off" required maxlength="120"><button>Se connecter</button>')+'<p class="tiny">Compte fictif distinct de votre compte Dalil Tounes. Aucun accès Supabase.</p></section>');
const msg={unlocked:'Opportunité débloquée. Le prospect est dans Mes contacts.',already_unlocked:'Déjà débloquée : aucun deuxième débit.',reported:'Signalement reçu. Aucun crédit restitué automatiquement.',duplicate:'Signalement déjà enregistré.',unavailable:'Action indisponible.',ineligible:'Compte non éligible.',insufficient:'Crédits insuffisants.',full:'Limite de trois professionnels atteinte.'};
function dashboard(p,state,now,feedback=''){
 const readIds=new Set(p.events.filter(e=>e.action==='mark_read').map(e=>e.id));
 const alerts=state.alerts.filter(a=>a.professionalId===PROFILE&&state.requests.some(r=>r.id===a.requestId&&r.status==='published'&&r.consent&&Date.parse(r.expiresAt)>now));
 const unread=alerts.filter(a=>!readIds.has(a.requestId)).length;
 const notifications='<details class="box"><summary><strong>Notifications ('+unread+' nouvelles)</strong></summary><p class="tiny">Lire une alerte ne coûte aucun crédit. Aucune notification réelle n’est envoyée.</p>'+alerts.map(a=>{
   const read=readIds.has(a.requestId);
   return '<div style="border-top:1px solid #e4d6aa;padding:8px 0"><p><strong>'+escape(a.category)+'</strong> · '+escape(a.governorate)+'</p><p class="tiny">'+(read?'Lue':'Nouvelle demande validée')+'</p>'+(!read?form('mark_read','<button class="alt">Marquer comme lue</button>',hidden('id',a.requestId)):'')+'</div>';
 }).join('')+'</details>';
 const requests=state.requests.map(row=>{
   const contact=readPilotContact(state,row.id,PROFILE,new Date(now).toISOString());
   const report=state.reports.find(r=>r.requestId===row.id&&r.professionalId===PROFILE);
   return '<article class="box"><h3>'+escape(row.title)+'</h3><p class="muted">'+escape(row.city)+' · '+escape(row.category)+'</p><p>'+escape(row.description)+'</p><p>Budget indicatif : '+escape(row.budgetMin)+' à '+escape(row.budgetMax)+' DT</p><p class="tiny">Démonstration · demande validée</p>'+
   (contact?'<p class="green"><strong>Contact débloqué</strong> · disponible dans Mes contacts</p>': '<p class="muted">Coordonnées protégées</p>')+
   form('unlock','<button '+(contact?'class="alt"':'')+'>'+(contact?'Vérifier le double clic':'Débloquer — 1 crédit fictif')+'</button>',hidden('id',row.id))+
   (contact?(report?'<p class="tiny">Signalement en attente de vérification.</p>':form('report','<label>Signaler un problème<select name="reason"><option value="invalid_contact">Coordonnées invalides</option><option value="quote_refused">Devis refusé</option><option value="no_reply">Aucune réponse</option><option value="other">Autre motif</option></select></label><button class="alt">Envoyer le signalement</button>',hidden('id',row.id))):'')+'</article>';
 }).join('');
 const contacts=state.contacts.filter(c=>c.professionalId===PROFILE).map(c=>{
   const info=readPilotContact(state,c.requestId,PROFILE,new Date(now).toISOString());
   if(!info)return '';
   const row=state.requests.find(r=>r.id===c.requestId);
   return '<div class="box"><strong>'+escape(info.name)+'</strong><p>'+escape(row?.title)+'</p><p>Numéro de démonstration (ne pas appeler) : '+escape(info.phone)+'</p><p>Courriel fictif : '+escape(info.email)+'</p><p class="tiny">Prospect · À contacter</p></div>';
 }).join('');
 return page('<section class="box"><div class="flex"><div><small>Compte professionnel connecté</small><h3>Traiteur de recette · Sousse</h3></div><div><span class="balance">'+escape(state.balances[PROFILE])+'</span><br><small>crédits fictifs</small></div></div><p>5 crédits offerts au début du test.</p>'+form('logout','<button class="alt">Se déconnecter</button>')+'</section>'+(feedback?'<p role="status" class="box green">'+escape(feedback)+'</p>':'')+notifications+'<h2>Opportunités reçues</h2>'+requests+'<h2>Mes contacts ('+state.contacts.filter(c=>c.professionalId===PROFILE).length+')</h2>'+(contacts||'<p class="box muted">Aucun prospect pour le moment.</p>')+'<p class="tiny">La progression est conservée dans un cookie signé sur ce navigateur pendant 8 heures. Elle ne constitue pas un solde bancaire ni une base partagée.</p>'+form('reset','<button class="alt">Recommencer la démonstration</button>'));
}
const response=(status,body,extra={})=>({status,body,headers:{...headers,...extra}});
function cookie(p,key){return COOKIE+'='+sessionKey(p,key)+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+HOURS*3600;}
const clearCookie=COOKIE+'=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0';
function bodyFields(body){
 if(typeof body==='string'){
   if(body.length>2048)return null;
   const fields=new URLSearchParams(body);
   const out={};for(const [k,v] of fields){if(Object.hasOwn(out,k))return null;out[k]=v;}return out;
 }
 if(body&&typeof body==='object'&&!Array.isArray(body)&&JSON.stringify(body).length<=2048)return body;
 return null;
}
export function handleRecipe(request,env,now=Date.now()){
 const cfg=config(env);
 if(!cfg)return response(404,'Not found');
 const method=request.method;
 const h=request.headers||{};
 const raw=typeof h.cookie==='string'?h.cookie.split(';').map(s=>s.trim()).find(s=>s.startsWith(COOKIE+'='))?.slice(COOKIE.length+1):null;
 let p=decodeSession(raw,cfg.key,now);
 if(method==='GET')return response(200,p?dashboard(p,workflow(p,now),now):login());
 if(method!=='POST')return response(405,'Method not allowed',{'Allow':'GET, POST'});
 if(typeof h.origin!=='string'||h.origin!=='https://'+h.host||!String(h['content-type']||'').startsWith('application/x-www-form-urlencoded'))return response(403,'Forbidden');
 const b=bodyFields(request.body);
 if(!b||typeof b.action!=='string')return response(400,'Invalid request');
 if(b.action==='login'){
   if(typeof b.email!=='string'||typeof b.password!=='string'||!safe(b.email.trim(),USER)||!safe(b.password,cfg.password))return response(401,login('Identifiant ou mot de passe de recette incorrect.'));
   p={user:USER,started:now,events:[]};
   return response(200,dashboard(p,workflow(p,now),now,'Connexion de recette réussie.'),{'Set-Cookie':cookie(p,cfg.key)});
 }
 if(!p)return response(401,login('Reconnectez-vous au compte de recette.'));
 if(b.action==='logout')return response(200,login('Déconnexion réussie.'),{'Set-Cookie':clearCookie});
 if(b.action==='reset'){p={user:USER,started:now,events:[]};return response(200,dashboard(p,workflow(p,now),now,'Démonstration réinitialisée.'),{'Set-Cookie':cookie(p,cfg.key)});}
 if(!FIXTURES.some(f=>f.id===b.id))return response(400,'Invalid request');
 if(b.action==='mark_read'){
   if(!p.events.some(e=>e.action==='mark_read'&&e.id===b.id))p={...p,events:[...p.events,{action:'mark_read',id:b.id}]};
   return response(200,dashboard(p,workflow(p,now),now,'Alerte lue. Aucun crédit utilisé.'),{'Set-Cookie':cookie(p,cfg.key)});
 }
 let state=workflow(p,now),transition;
 const date=new Date(now).toISOString();
 if(b.action==='unlock')transition=unlockPilotRequest(state,b.id,PROFILE,date);
 else if(b.action==='report'&&reasons.includes(b.reason))transition=reportPilotRequest(state,b.id,PROFILE,b.reason,date);
 else return response(400,'Invalid request');
 if(['unlocked','reported'].includes(transition.result))p={...p,events:[...p.events,{action:b.action,id:b.id,...(b.action==='report'?{reason:b.reason}:{})}]};
 return response(200,dashboard(p,transition.state,now,msg[transition.result]||'Action indisponible.'),{'Set-Cookie':cookie(p,cfg.key)});
}
export default function handler(req,res) {
 try{
  const result=handleRecipe(req,process.env);
  for(const [k,v] of Object.entries(result.headers))res.setHeader(k,v);
  res.status(result.status).send(result.body);
 }catch(error){
  // Log only a fixed classification; never log cookies, form contents, credentials or contact details.
  const code=['recipe_fixture_submission_failed','recipe_fixture_approval_failed'].includes(error?.message)?error.message:'recipe_internal_error';
  console.error('[opportunities-recipe]',code);
  for(const [k,v] of Object.entries(headers))res.setHeader(k,v);
  res.setHeader('Set-Cookie',clearCookie);
  res.status(500).send(login('La recette a rencontré une erreur. Votre session fictive a été réinitialisée.'));
 }
}
