import {test} from 'node:test';
import assert from 'node:assert/strict';
import {billingPilotHostAllowed,createPilotConnection} from './pilot-connection.mjs';
const markets={tn:{host:'app.dalil-tounes.com',profile:'36f84b99-2c37-47d1-91ba-4c35cda8c1af'},fr:{host:'app.lienora.fr',profile:'4e86d9c2-b44a-4d94-867e-e491c2f67a1a'}};
const rejected=['appli.dalil-tounes.com','dalil-tounes.com','www.dalil-tounes.com','lienora.fr','www.lienora.fr','aux-saveurs-danis.lienora.fr','world.lienora.fr','localhost','127.0.0.1','preview.vercel.app','app.dalil-tounes.com.example.org','app.lienora.fr.example.org','APP.LIENORA.FR','app.lienora.fr.','',null,undefined];
for(const [market,m] of Object.entries(markets)){
 test(`${market}: exact individual host only`,()=>{assert.equal(billingPilotHostAllowed(market,m.host),true);for(const host of [...rejected,markets[market==='tn'?'fr':'tn'].host])assert.equal(billingPilotHostAllowed(market,host),false);});
 test(`${market}: rejected host never obtains authentication client`,async()=>{let calls=0;for(const host of [...rejected,markets[market==='tn'?'fr':'tn'].host]){const conn=createPilotConnection({market,profileId:m.profile,ownerId:'11111111-1111-4111-8111-111111111111',host,enabled:true,getClient:()=>{calls++;throw Error('unexpected');}});assert.equal(await conn.open(),null);}assert.equal(calls,0);});
}
test('unknown markets rejected including prototype keys',()=>{for(const market of ['ae','world','__proto__','constructor',null,undefined])for(const host of Object.values(markets).map(m=>m.host))assert.equal(billingPilotHostAllowed(market,host),false);});
