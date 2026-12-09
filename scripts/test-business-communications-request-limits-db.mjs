// True PostgreSQL counter, independent server instances, no network sends or user identifiers.
import assert from 'node:assert/strict';
import {createCommunicationsRequestLimiter} from '../docs/business-communications/recette-autorisations/server/requestLimits.mjs';
export async function runCommunicationsRequestLimits({brand,sql}){
 const schema=(brand==='Dalil Tounes'?'dalil':'lienora')+'_communications_internal';
 const lit=v=>"'"+String(v).replaceAll("'","''")+"'";
 const raw=q=>sql('set role service_role; '+q).split('\n').at(-1);
 const invoke=(name,bucket)=>raw('select '+schema+'.'+name+'('+lit(bucket)+');')==='t';
 let n=0,calls=0;const ok=(v,label)=>{assert.ok(v,label);n++;console.log('PASS '+label)};
 const queryPrivate=async(name,args)=>{calls++;assert.equal(name,'take_request_slot');assert.equal(args.length,1);return invoke(name,args[0])};
 const a=createCommunicationsRequestLimiter({brand,enabled:true,queryPrivate}),b=createCommunicationsRequestLimiter({brand,enabled:true,queryPrivate});
 const disabled=createCommunicationsRequestLimiter({brand,queryPrivate});
 ok(!await disabled({kind:'resolve'})&&!await a({kind:'unknown'})&&calls===0,'limiter is disabled by default and rejects unknown operations');
 ok(!await createCommunicationsRequestLimiter({brand,enabled:true,queryPrivate:async()=>{throw Error('fixture unavailable')}})({kind:'resolve'}),'limiter fails closed on storage error');
 ok(await a({kind:'manage',authContext:{authorization:'must-not-persist'}})&&await b({kind:'reminder-optin'})&&await a({kind:'boutique-results'}),'private gateways share the professional bucket');
 ok(await b({kind:'resolve',networkContext:{ip:'must-not-persist'}})&&calls===4,'public links use separate bucket, no network or auth context passed to SQL');
 // Reset only the disposable fixture, then prove exact bounds within one statement/window.
 sql('truncate '+schema+'.request_limits;');
 const exhaust=(bucket,count)=>Number(raw('select count(*) filter (where '+schema+'.take_request_slot('+lit(bucket)+')) from generate_series(1,'+count+');'));
 ok(exhaust('public-links',125)===120,'public bucket enforces 120 per server minute');
 ok(exhaust('professional',65)===60,'professional bucket independently enforces 60 per server minute');
 ok(!invoke('take_request_slot','unknown')&&Number(raw('select count(*) from '+schema+'.request_limits;'))===2,'bounded storage, no arbitrary bucket keys');
 sql("update "+schema+".request_limits set window_start=date_trunc('minute',now())-interval '2 minutes' where bucket='public-links';");
 ok(await a({kind:'resolve'})&&raw("select used from "+schema+".request_limits where bucket='public-links';")==='1','new window replenishes using database clock');
 const deny=(role,q)=>{try{sql('set role '+role+'; '+q);return false}catch{return true}};
 ok(deny('authenticated','select '+schema+'.take_request_slot('+lit('professional')+');')&&deny('anon','select * from '+schema+'.request_limits;')&&deny('service_role','delete from '+schema+'.request_limits;'),'no browser access or server deletion');
 console.log(n+' request limiter database assertions passed');
}
