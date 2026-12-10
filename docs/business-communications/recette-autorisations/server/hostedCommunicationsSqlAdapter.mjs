// Hosted RPC bridge candidate. Server only; never import into the browser.
// This adapter is intentionally separate from the local two-pool reminder registrar.
const configs={
 'Dalil Tounes':{prefix:'dalil',scope:'36f84b99-2c37-47d1-91ba-4c35cda8c1af'},
 'Lienora France':{prefix:'lienora',scope:'4e86d9c2-b44a-4d94-867e-e491c2f67a1a'}
};
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const code=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{12}$/.test(v);
const digest=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const text=(v,n)=>typeof v==='string'&&v.length<=n&&!v.includes('\0');
const target=v=>typeof v==='string'&&(/^(showcase|catalogue)$/.test(v)||/^(product|service):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v));
const label=v=>text(v,80)&&v.trim().length>0&&!/[\x00-\x1f\x7f]/.test(v);
const deny=()=>{throw Error('operation-denied');};
function snapshot(value){
 if(!text(value,65536))return null;
 try{const x=JSON.parse(value);return x&&typeof x==='object'&&!Array.isArray(x)?x:null;}catch{return null;}
}
export function createHostedCommunicationsSqlAdapter({brand,scopeId,rpc,mode,context}){
 if(!Object.hasOwn(configs,brand)||scopeId!==configs[brand].scope||typeof rpc!=='function'||!['professional','campaign-public','recipient'].includes(mode))throw Error('invalid-context');
 const professional=mode==='professional',campaignPublic=mode==='campaign-public',recipient=mode==='recipient';
 if(professional&&(!context||context.brand!==brand||context.scopeId!==scopeId||!uuid(context.ownerId)||!uuid(context.sessionId)||context.sessionVerified!==true||context.anonymous!==false||context.enabled!==true||context.connectEnabled!==true))throw Error('invalid-context');
 const owner=professional?context.ownerId:null,session=professional?context.sessionId:null;
 const scope={p_scope:scopeId},identity={...scope,p_owner:owner,p_session:session};
 const call=async(name,args)=>{
  const r=await rpc(configs[brand].prefix+'_communications_'+name,args);
  if(!r||r.error||!Object.hasOwn(r,'data'))throw Error('rpc-unavailable');
  return r.data;
 };
 return async function queryPrivate(name,a){
  if(!Array.isArray(a))return deny();
  if(name==='take_request_slot'){
   if(a.length!==1)return deny();
   if(professional&&a[0]==='professional')return call('reminder_rate',identity);
   if(campaignPublic&&a[0]==='public-links')return call('campaign_public_rate',scope);
   if(recipient&&a[0]==='recipient-consent')return call('recipient_rate',scope);
   return deny();
  }
  if((professional||campaignPublic)&&name==='pilot_campaign_find'){
   if(a.length!==2||a[0]!==scopeId||!code(a[1]))return deny();
   const row=await call('campaign_find',{...scope,p_code:a[1]});
   return row&&row.brand===brand&&row.scopeId===scopeId&&row.code===a[1]&&(!professional||row.ownerId===owner)?row:null;
  }
  if(professional&&name==='pilot_campaign_list'){
   if(a.length!==3||a[0]!==scopeId||a[1]!==owner||a[2]!==session)return deny();
   return call('campaign_list',identity);
  }
  if(professional&&name==='pilot_campaign_change'){
   if(a.length!==7||a[0]!==scopeId||a[1]!==owner||a[2]!==session||!code(a[4]))return deny();
   if(a[3]==='create'?(!target(a[5])||!label(a[6])):a[3]!=='revoke'||a[5]!==''||a[6]!=='')return deny();
   return call('campaign_change',{...identity,p_operation:a[3],p_code:a[4],p_target:a[5],p_label:a[6]});
  }
  if((professional||campaignPublic)&&name==='read_campaign_publication'){
   if(a.length!==2||a[0]!==scopeId||!uuid(a[1])||(professional&&a[1]!==owner))return deny();
   return call('campaign_publication',{...scope,p_owner:a[1]});
  }
  if(campaignPublic&&name==='record_published_campaign_redirect'){
   if(a.length!==5||!code(a[0])||a[1]!==scopeId||!uuid(a[2])||!target(a[3]))return deny();
   const publication=snapshot(a[4]);
   if(!publication||publication.profile?.brand!==brand||publication.profile?.scopeId!==scopeId)return deny();
   return call('campaign_redirect',{...scope,p_code:a[0],p_owner:a[2],p_target:a[3],p_snapshot:publication});
  }
  if(professional&&(name==='pilot_manual_base'||name==='pilot_manual_snapshot')){
   const isBase=name==='pilot_manual_base';
   if(a.length!==(isBase?4:7)||a[0]!==scopeId||a[1]!==owner||a[2]!==session||!uuid(a[3]))return deny();
   const args={...identity,p_draft:a[3]};
   if(!isBase){if(!digest(a[4])||!text(a[5],254)||!a[5]||!text(a[6],100)||!a[6])return deny();Object.assign(args,{p_key:a[4],p_coordinate:a[5],p_notice:a[6]});}
   return call(isBase?'manual_base':'manual_snapshot',args);
  }
  if(recipient&&name==='pilot_manual_challenge'){
   if(a.length!==2||a[0]!==scopeId||!uuid(a[1]))return deny();
   return call('withdraw_challenge',{...scope,p_id:a[1]});
  }
  if(recipient&&(name==='pilot_withdraw_descriptor'||name==='pilot_withdraw_consent')){
   if(a.length!==2||a[0]!==scopeId||!digest(a[1]))return deny();
   return call(name==='pilot_withdraw_descriptor'?'withdraw_descriptor':'withdraw_consent',{...scope,p_digest:a[1]});
  }
  return deny();
 };
}
