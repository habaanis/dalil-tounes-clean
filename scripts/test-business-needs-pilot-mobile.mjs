import test from 'node:test';
import assert from 'node:assert/strict';
import { handleRecipe } from '../api/recette-opportunites.mjs';
const env={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'preview/opportunites-commerciales-app',DALIL_OPPORTUNITIES_RECIPE_PASSWORD:'fixture-password-not-real',DALIL_OPPORTUNITIES_RECIPE_KEY:'fixture-session-key-not-a-real-secret-123456789'};
const now=Date.parse('2026-12-03T19:00:00Z');
const origin='https://recipe.example.invalid';
const get=(cookie='',at=now,e=env)=>handleRecipe({method:'GET',headers:{cookie}},e,at);
const post=(body,cookie='',at=now,override={})=>handleRecipe({method:'POST',headers:{host:'recipe.example.invalid',origin,'content-type':'application/x-www-form-urlencoded',cookie,...override},body:new URLSearchParams(body).toString()},env,at);
const login=()=>post({action:'login',email:'pro-recette@example.invalid',password:env.DALIL_OPPORTUNITIES_RECIPE_PASSWORD});
const jar=r=>r.headers['Set-Cookie'].split(';')[0];
test('production and unapproved branch fail closed',()=>{assert.equal(get('',now,{...env,VERCEL_ENV:'production'}).status,404);assert.equal(get('',now,{...env,VERCEL_GIT_COMMIT_REF:'main'}).status,404);assert.equal(get('',now,{...env,DALIL_OPPORTUNITIES_RECIPE_KEY:''}).status,404);});
test('login validates actual credentials and sets a protected session',()=>{assert.match(get().body,/Connexion professionnelle de test/);assert.equal(post({action:'login',email:'pro-recette@example.invalid',password:'incorrect'}).status,401);const r=login();assert.equal(r.status,200);assert.match(r.body,/Compte professionnel connecté/);assert.match(r.headers['Set-Cookie'],/HttpOnly; Secure; SameSite=Strict/);assert.match(r.headers['Cache-Control'],/no-store/);});
test('locked coordinates are not rendered and unlock survives refresh',()=>{const r=login();assert.doesNotMatch(r.body,/contact@example.invalid/);assert.match(r.body,/Mes contacts \(0\)/);const u=post({action:'unlock',id:'mariage'},jar(r));assert.equal(u.status,200);assert.match(u.body,/Mes contacts \(1\)/);assert.match(u.body,/contact@example.invalid/);assert.match(u.body,/class="balance">4</);const f=get(jar(u));assert.match(f.body,/Mes contacts \(1\)/);assert.match(f.body,/class="balance">4</);});
test('repeat unlock, refused quote and unauthorized actions do not alter balance',()=>{const u=post({action:'unlock',id:'mariage'},jar(login()));const d=post({action:'unlock',id:'mariage'},jar(u));assert.match(d.body,/class="balance">4</);assert.match(d.body,/aucun deuxième débit/);const q=post({action:'report',id:'mariage',reason:'quote_refused'},jar(d));assert.match(q.body,/class="balance">4</);assert.match(q.body,/Aucun crédit restitué automatiquement/);assert.equal(post({action:'refund',id:'mariage'},jar(q)).status,400);assert.equal(post({action:'unlock',id:'mariage'}).status,401);});
test('tampering, cross-origin action and expired cookie are rejected',()=>{const c=jar(login());assert.match(get(c.slice(0,-5)+'xxxxx').body,/Connexion professionnelle de test/);assert.equal(post({action:'unlock',id:'mariage'},c,now,{origin:'https://other.invalid'}).status,403);assert.match(get(c,now+8*3600000).body,/Connexion professionnelle de test/);});
test('logout and reset are clearly separate from the real account',()=>{const u=post({action:'unlock',id:'mariage'},jar(login()));const reset=post({action:'reset'},jar(u));assert.match(reset.body,/Mes contacts \(0\)/);assert.match(reset.body,/class="balance">5</);const out=post({action:'logout'},jar(reset));assert.match(out.headers['Set-Cookie'],/Max-Age=0/);assert.match(out.body,/Connexion professionnelle de test/);});

test('reading an alert is free, private and persists on the same browser',()=>{
 const r=login();assert.match(r.body,/Notifications \(3 nouvelles\)/);assert.doesNotMatch(r.body,/contact@example.invalid/);
 const read=post({action:'mark_read',id:'mariage'},jar(r));assert.equal(read.status,200);assert.match(read.body,/Notifications \(2 nouvelles\)/);assert.match(read.body,/class="balance">5</);assert.match(read.body,/Mes contacts \(0\)/);assert.doesNotMatch(read.body,/contact@example.invalid/);
 const again=post({action:'mark_read',id:'mariage'},jar(read));assert.match(again.body,/Notifications \(2 nouvelles\)/);assert.match(get(jar(again)).body,/Notifications \(2 nouvelles\)/);
 const u=post({action:'unlock',id:'mariage'},jar(again));assert.match(u.body,/class="balance">4</);assert.match(u.body,/Mes contacts \(1\)/);
 assert.equal(post({action:'mark_read',id:'unknown'},jar(u)).status,400);
});
