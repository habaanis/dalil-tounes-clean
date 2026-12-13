// True local Auth and PostgreSQL against a minimal mirror of the observed boutique table.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createOrderResults} from '../docs/business-communications/recette-resultats/server/orderResults.mjs';
import {readOrderResults} from '../src/lib/businessCommunicationsOrderResults.mjs';
export async function runOrderResultsDatabase({brand,scope,otherScope,owner,other,gate,sql}){
 const dt=brand==='Dalil Tounes',prefix=dt?'dalil':'lienora',schema=prefix+'_communications_internal',table=dt?'dalil_boutique_customer_orders':'lienora_boutique_customer_requests',column=dt?'entreprise_id':'profile_id';
 const lit=v=>"'"+String(v).replaceAll("'","''")+"'";
 const raw=(name,...args)=>sql('set role service_role; select '+schema+'.'+name+'('+args.map(lit).join(',')+');').split('\n').at(-1);
 const read=c=>{const value=raw('read_boutique_results',c.scopeId,c.ownerId,c.sessionId);if(!value)throw Error('denied');return JSON.parse(value)};
 let allowed=true,n=0;
 const manage=createOrderResults({brand,verifySession:gate,repository:{read:async c=>read(c)},allowRequest:async()=>allowed});
 const run=(sc=scope,u=owner,extra={})=>manage({operation:'read',scopeId:sc,...extra},{authorization:'Bearer '+u.token});
 const counts=(r,q,o,c)=>r?.status==='ready'&&r.windowDays===30&&r.quotes===q&&r.orders===o&&r.completedOrders===c;
 const ok=(v,label)=>{assert.ok(v,label);n++;console.log('PASS '+label)};
 const insert=(kind,status,sc=scope,when="now()-interval '1 day'",removed=false,deleted=false,archived=false)=>sql('insert into public.'+table+'(id,'+column+',kind,status,created_at,merchant_removed_at,archived_at'+(dt?',deleted_at':'')+') values('+[randomUUID(),sc,kind,status].map(lit).join(',')+','+when+','+(removed?'now()':'null')+','+(archived?'now()':'null')+(dt?','+(deleted?'now()':'null'):'')+');');
 ok(counts(await run(),0,0,0),'confirmed empty store is measured zero');
 insert('quote','received');insert('quote','cancelled',scope,"now()-interval '5 days'",false,false,true);
 insert('order','received');insert('order','completed',scope,"now()-interval '2 days'",false,false,true);insert('order','cancelled');
 insert('order','completed',scope,"now()-interval '31 days'");insert('quote','received',scope,"now()+interval '1 day'");
 insert('order','completed',scope,"now()-interval '1 day'",true,false,true);
 if(dt)insert('quote','cancelled',scope,"now()-interval '1 day'",false,true,true);
 insert('order','completed',otherScope);
 ok(counts(await run(),2,3,1),'rolling 30 day counts include retained archives and exclude removed, old, future and other scopes');
 ok(counts(await run(otherScope,other),0,1,1),'other business can see only its own aggregate');
 ok((await run(scope,other)).status==='blocked','third party cannot read another business results');
 ok((await run(scope,owner,{ownerId:other.id})).status==='blocked','browser cannot choose owner or range');
 allowed=false;ok((await run()).status==='blocked','private rate limiter required');allowed=true;
 const result=await run();ok(Object.keys(result).length===7&&!JSON.stringify(result).includes('customer'),'only aggregate fields returned');
 const readClient=await readOrderResults({brand,scopeId:scope,command:async r=>manage(r,{authorization:'Bearer '+owner.token})});
 ok(readClient.quotes===2&&readClient.orders===3&&readClient.completedOrders===1,'browser strict read reaches real Auth and aggregate fixture');
 await assert.rejects(()=>readOrderResults({brand,scopeId:scope,command:async()=>({...result,scopeId:otherScope})}));ok(true,'browser rejects mismatched scope');
 await assert.rejects(()=>readOrderResults({brand,scopeId:scope,command:async()=>({...result,completedOrders:99})}));ok(true,'browser rejects incoherent counts');
 const session=JSON.parse(Buffer.from(owner.token.split('.')[1],'base64url')).session_id;
 ok(raw('read_boutique_results',scope,owner.id,randomUUID())==='','SQL rejects missing session');
 sql('update public.'+prefix+'_communications_pilots set enabled=false where scope_id='+lit(scope));
 try{ok((await run()).status==='blocked'&&raw('read_boutique_results',scope,owner.id,session)==='','pilot suspension blocks gateway and SQL aggregate')}finally{sql('update public.'+prefix+'_communications_pilots set enabled=true where scope_id='+lit(scope))}
 const deny=(role,q)=>{try{sql('set role '+role+'; '+q);return false}catch{return true}};
 ok(deny('authenticated','select '+schema+'.read_boutique_results('+[scope,owner.id,session].map(lit).join(',')+');')&&deny('anon','select * from public.'+table+';'),'client cannot invoke internal aggregate or inspect table');
 // Exact hosted RPC on the disposable database, fixed to this fixture's scope.
 const candidate=await import('node:fs').then(m=>m.readFileSync(new URL('../docs/business-communications/recette-resultats/55-hosted-results-http.sql',import.meta.url),'utf8'));
 sql(candidate.replaceAll('36f84b99-2c37-47d1-91ba-4c35cda8c1af',scope).replace(',dalil_hosted_reminder_registrar',''));
 const wrapped=(sc,u,s)=>sql('set role service_role; select public.'+prefix+'_communications_boutique_results('+[sc,u,s].map(lit).join(',')+');').split('\n').at(-1);
 ok(JSON.parse(wrapped(scope,owner.id,session)).completedOrders===1,'hosted aggregate RPC matches real SQL counts');
 ok(wrapped(otherScope,other.id,session)===''&&wrapped(scope,owner.id,randomUUID())==='','hosted aggregate RPC denies foreign scope or dead session');
 ok(deny('anon','select public.'+prefix+'_communications_boutique_results('+[scope,owner.id,session].map(lit).join(',')+');')&&deny('authenticated','select public.'+prefix+'_communications_boutique_results('+[scope,owner.id,session].map(lit).join(',')+');'),'hosted aggregate RPC denies both browser roles');
 console.log(n+' boutique results database assertions passed');
}
