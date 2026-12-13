import assert from 'node:assert/strict';
import {createCommunicationsPilotClient} from '../src/lib/businessCommunicationsPilotClient.mjs';
const scopeId='36f84b99-2c37-47d1-91ba-4c35cda8c1af',ownerId='11111111-1111-4111-8111-111111111111',contactId='22222222-2222-4222-8222-222222222222';
const origin='https://dalil-tounes.com',token='test.payload.signature',input={contactId,language:'fr'};
const reply={status:'invitation-ready',url:origin+'/consentement?lang=fr#invite.'+'A'.repeat(43),sent:false,deliveryVerified:false};
let returned=reply,calls=0,identity={id:ownerId,is_anonymous:false,role:'authenticated'};
const config={brand:'Dalil Tounes',scopeId,ownerId,apiOrigin:origin,browserOrigin:origin,enabled:true,
getClient:async()=>({auth:{getSession:async()=>({data:{session:{access_token:token}},error:null}),getUser:async()=>({data:{user:identity},error:null})}}),
fetchImpl:async(url,init)=>{calls++;assert.equal(url,origin+'/api/communications/manual');assert.equal(init.method,'POST');assert.equal(init.headers.Authorization,'Bearer '+token);assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');assert.deepEqual(JSON.parse(init.body),{operation:'invite',scopeId,contactId,language:'fr'});return new Response(JSON.stringify({data:returned}),{headers:{'Content-Type':'application/json'}});}};
const client=createCommunicationsPilotClient(config);
let count=0;
const ok=async(v)=>{assert.deepEqual(await v,reply);count++;};
const no=async(v)=>{await assert.rejects(v);count++;};
await ok(client.issueEmailInvitation(input));
for(const bad of [{contactId:'invalid',language:'fr'},{contactId,language:'de'},{...input,email:'other@example.com'},{...input,scopeId},null])await no(client.issueEmailInvitation(bad));
assert.equal(calls,1);count++;
await no(createCommunicationsPilotClient({...config,enabled:false}).issueEmailInvitation(input));
await no(createCommunicationsPilotClient({...config,brand:'Lienora France',apiOrigin:'https://lienora.fr',browserOrigin:'https://lienora.fr'}).issueEmailInvitation(input));
identity={...identity,id:contactId};await no(client.issueEmailInvitation(input));identity={id:ownerId,is_anonymous:true,role:'authenticated'};await no(client.issueEmailInvitation(input));
assert.equal(calls,1);count++;identity={id:ownerId,is_anonymous:false,role:'authenticated'};
for(const bad of [{...reply,sent:true},{...reply,deliveryVerified:true},{...reply,url:reply.url.replace(origin,'https://evil.example')},{...reply,url:reply.url.replace('lang=fr','lang=en')},{...reply,url:reply.url+'?x=1'},{...reply,url:reply.url.slice(0,-1)},{...reply,extra:true},null]){returned=bad;await no(client.issueEmailInvitation(input));}
returned=reply;await ok(client.issueEmailInvitation(input));
console.log('PASS '+count+'/'+count+' email invitation client controls; fictional auth and fetch, no network.');
