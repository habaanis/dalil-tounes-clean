import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {Buffer} from 'node:buffer';
import {selectDalilPilotMode} from '../supabase/functions/dalil-business-communications-links/pilotReleaseMode.mjs';
const recipientFlags=['ASA_RECIPIENT_PILOT_ENABLED','LINKS_HTTP_ENABLED','RECIPIENT_HTTP_ENABLED','RECIPIENT_ROUTE_VERIFIED'];
const emailFlags=['ASA_EMAIL_PILOT_ENABLED','EMAIL_INTAKE_ENABLED','EMAIL_SENDER_VERIFIED','EMAIL_FREE_QUOTA_VERIFIED'];
const allFlags=[...recipientFlags,...emailFlags,'RECIPIENT_ROUTE_PROOF_ENABLED'];
let matrix=0,checks=0;
for(let mask=0;mask<2**allFlags.length;mask++){
 const on=new Set(allFlags.filter((_,i)=>mask&(1<<i)));
 const recipient=recipientFlags.every(n=>on.has(n)),email=recipient&&emailFlags.every(n=>on.has(n));
 assert.deepEqual(selectDalilPilotMode(n=>on.has(n)),{recipient,email,proof:!recipient&&on.has('RECIPIENT_ROUTE_PROOF_ENABLED')});matrix++;
}
assert.deepEqual(selectDalilPilotMode(()=> 'true'),{recipient:false,email:false,proof:false});checks++;
const source=readFileSync(new URL('../supabase/functions/dalil-business-communications-links/index.ts',import.meta.url),'utf8');
const deps={Buffer,randomBytes:()=>Buffer.alloc(32,9),selectDalilPilotMode};
const expectedImports=['Buffer','randomBytes','createRecipientConsentHandler','createDalilRecipientRouteProof','createRestrictedEmailPilot','selectDalilPilotMode','createBrevoConsentDelivery','createClient','createHostedCampaignManualRuntime','createCommunicationsEdgeBridge'];
const imported=[...source.matchAll(/^import \{(\w+)\} from '[^']+';$/gm)].map(x=>x[1]);
assert.deepEqual(imported,expectedImports);checks++;
const code=stripTypeScriptTypes(source.replace(/^import .+;$/gm,''),{mode:'strip'});
const base=Object.fromEntries(allFlags.map(n=>['DALIL_COMMUNICATIONS_'+n,'true']));
Object.assign(base,{SUPABASE_URL:'https://kmvjegbtroksjqaqliyv.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'fixture-only',SUPABASE_ANON_KEY:'fixture-only'});
for(const [n,v] of Object.entries({CONSENT_SECRET:'11'.repeat(32),WITHDRAWAL_SECRET:'22'.repeat(32),INVITATION_SECRET:'33'.repeat(32),EMAIL_PILOT_CONTACT_ID:'12b6684b-791d-46fa-aabb-cd4fc7ff6250',EMAIL_PILOT_ADDRESS:'pilot@example.invalid',BREVO_API_KEY:'fictional-key-only',BREVO_SENDER:'fixture@example.invalid'}))base['DALIL_COMMUNICATIONS_'+n]=v;
function boot(env={},provider='ready'){
 const reads=[],calls=[];let handler,config;
 const stub={...deps,Deno:{env:{get:n=>{reads.push(n);return env[n];}},serve:h=>{handler=h;}},
 createRecipientConsentHandler:o=>{calls.push('proof-recipient');assert.equal(typeof o.allowRequest,'function');return ()=>new Response('proof');},
 createDalilRecipientRouteProof:({recipient})=>recipient,
 createClient:()=>{calls.push('client');return {auth:{getUser:()=>{throw Error('no auth network');}},rpc:()=>{throw Error('no database network');}};},
 createBrevoConsentDelivery:()=>{calls.push('provider');if(provider==='throw')throw Error('fixture');return {ready:provider==='ready',mode:'pilot',send:()=>{throw Error('no delivery');}};},
 createRestrictedEmailPilot:o=>{calls.push('restricted');assert.equal(o.contactId,'12b6684b-791d-46fa-aabb-cd4fc7ff6250');return {rpc:o.rpc,delivery:o.delivery};},
 createHostedCampaignManualRuntime:o=>{calls.push('runtime');config=o;return ()=>new Response('runtime');},
 createCommunicationsEdgeBridge:o=>o.handle};
 new Function(...Object.keys(stub),code)(...Object.values(stub));
 assert.equal(typeof handler,'function');
 return {reads,calls,config,handler};
}
const withOff=(...names)=>({...base,...Object.fromEntries(names.map(n=>['DALIL_COMMUNICATIONS_'+n,'false']))});
const safe=x=>{assert.equal(x.config.campaignsEnabled,false);assert.equal(x.config.manualEnabled,false);assert.equal(x.config.recipientIntakeVerified,false);assert.equal(x.config.recipientEnabled,true);assert.equal(x.config.recipientRouteVerified,true);assert.ok(!x.reads.includes('DALIL_COMMUNICATIONS_CAMPAIGNS_HTTP_ENABLED'));checks++;};
const noProvider=x=>{assert.ok(!x.calls.includes('provider'));assert.ok(!x.reads.some(n=>n.includes('BREVO_')));checks++;};
const closed=boot();assert.equal((await closed.handler()).status,503);assert.deepEqual(closed.calls,[]);noProvider(closed);checks++;
for(const f of recipientFlags){const x=boot(withOff(f));assert.deepEqual(x.calls,['proof-recipient']);noProvider(x);checks++;}
for(const f of emailFlags){const x=boot(withOff(f));safe(x);noProvider(x);assert.equal(x.config.emailConfig,undefined);checks++;}
const opened=boot(base);safe(opened);assert.equal(opened.config.emailConfig.enabled,true);assert.ok(opened.calls.includes('restricted'));checks++;
for(const [n,v] of [['INVITATION_SECRET','11'.repeat(32)],['INVITATION_SECRET','22'.repeat(32)],['INVITATION_SECRET','invalid'],['EMAIL_PILOT_CONTACT_ID','00000000-0000-4000-8000-000000000000']]){const x=boot({...base,['DALIL_COMMUNICATIONS_'+n]:v});safe(x);noProvider(x);assert.equal(x.config.emailConfig,undefined);checks++;}
for(const provider of ['throw','not-ready']){const x=boot(base,provider);safe(x);assert.equal(x.config.emailConfig,undefined);checks++;}
for(const env of [{...base,SUPABASE_URL:'https://fixture.invalid'},{...base,DALIL_COMMUNICATIONS_WITHDRAWAL_SECRET:'11'.repeat(32)},{...base,DALIL_COMMUNICATIONS_CONSENT_SECRET:''}]){const x=boot(env);assert.equal((await x.handler()).status,503);noProvider(x);assert.equal(x.config,undefined);checks++;}
console.log(`ASA release startup: ${matrix} flag combinations + ${checks} targeted checks passed. Synthetic dependencies, no network or delivery.`);
