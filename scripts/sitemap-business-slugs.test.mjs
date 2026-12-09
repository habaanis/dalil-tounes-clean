// Regression: execute the two actual generators in an isolated synthetic directory.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'dalil-seo-slugs-'));
const cwd=process.cwd();
const realFetch=globalThis.fetch;
const priorUrl=process.env.VITE_SUPABASE_URL,priorKey=process.env.VITE_SUPABASE_ANON_KEY;
const origin='https://dalil-tounes.com';
const inputs=[
  ['Stable Name','already-valid','Sousse','/entreprise/sousse/already-valid'],
  ['Slash Internally','ancien/slug','Sousse','/entreprise/sousse/slash-internally'],
  ['Boundary Slashes','///fiche-pro///','Tunis','/entreprise/tunis/fiche-pro'],
  ['Invalid Dots','a..b','Tunis','/entreprise/tunis/invalid-dots'],
  ['Empty Slug','', 'Sousse','/entreprise/sousse/empty-slug'],
  ['Trimmed Slug','  fiche-padded  ','  Monastir  ','/entreprise/monastir/fiche-padded'],
  ['Accents École',null,'Béja','/entreprise/beja/accents-ecole'],
  ['No City','a/b','','/entreprise/no-city'],
  ['Keep Existing','custom-v2','Gabès','/entreprise/gabes/custom-v2'],
  ['Espace Ville','preserve-1','  Ben   Arous  ','/entreprise/ben-arous/preserve-1']
];
const rows=inputs.map(([nom,slug,ville],i)=>({id:'fixture-'+i,nom,slug,ville,updated_at:'2026-12-01T10:00:00Z',description:'Donnée fictive',categorie:'Test',statut_abonnement:i===0?'premium':'essentiel',is_premium:i===0,slug_court:i===0?'cv-fixture':null}));
rows.push({id:'fixture-noname',nom:'',slug:'invalid-without-name',ville:'Tunis'});
const expected=inputs.map(x=>origin+x[3]).sort();
let reads=0;
try{
  process.chdir(tmp);
  fs.mkdirSync('dist',{recursive:true});fs.mkdirSync('src/lib',{recursive:true});fs.mkdirSync('src/data',{recursive:true});
  fs.writeFileSync('dist/index.html','<!doctype html><html><head><title>Fixture</title><meta name="description" content="fixture" /><meta name="robots" content="index, follow" /></head><body><div id="root"></div></body></html>');
  fs.writeFileSync('src/lib/supabaseClient.ts','const PROD_URL = "https://fixture.invalid";\nconst PROD_KEY = "fixture-key";\n');
  fs.writeFileSync('src/lib/seoLandingData.ts','export const SEO_METIERS = [];\nexport const SEO_VILLES = [];\nexport const SEO_SOUS_CATEGORIES = [];\nexport const SEO_SECTEURS = [];\nconst SECTEUR_LABEL_TO_SLUG = {};\nexport const SEO_GOUVERNORATS = [];\n');
  fs.writeFileSync('src/data/verified-official-websites.json','{}');
  fs.writeFileSync('dist/seo-short-routes.json',JSON.stringify({routes:[{route:'/metier/fixture/sousse',type:'metier-ville',indexable:true},{route:'/metier/hidden/sousse',type:'metier-ville',indexable:false}]}));
  delete process.env.VITE_SUPABASE_URL;delete process.env.VITE_SUPABASE_ANON_KEY;
  globalThis.fetch=async(input,init={})=>{
    const u=new URL(String(input));
    assert.equal(u.origin,'https://fixture.invalid');assert.equal(u.pathname,'/rest/v1/entreprise');
    assert.equal(init.method??'GET','GET');assert.equal(u.searchParams.get('approved'),'eq.true');assert.equal(u.searchParams.get('statut_publication'),'eq.Publié');assert.equal(u.searchParams.get('offset'),'0');assert.equal(u.searchParams.get('limit'),'1000');
    reads++;return new Response(JSON.stringify(rows),{headers:{'content-type':'application/json'}});
  };
  await import('./generate-business-seo-html.mjs');
  await import('./generate-sitemap.mjs');
  const xml=fs.readFileSync('dist/sitemap.xml','utf8');
  const locs=[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(x=>x[1]);
  const actual=locs.filter(x=>x.startsWith(origin+'/entreprise/')).sort();
  assert.deepEqual(actual,expected);
  assert.equal(new Set(locs).size,locs.length);
  assert.ok(locs.includes(origin+'/metier/fixture/sousse'));
  assert.ok(!locs.includes(origin+'/metier/hidden/sousse'));
  for(const u of actual){
    const file=path.join('dist',new URL(u).pathname,'index.html');
    const html=fs.readFileSync(file,'utf8');
    assert.ok(html.includes('<link rel="canonical" href="'+u+'"'));
    const schema=JSON.parse(html.match(/<script type="application\/ld\+json" data-dalil-business-seo>([\s\S]*?)<\/script>/)[1]);
    assert.equal(schema.url,u);assert.equal(schema['@type'],'LocalBusiness');
  }
  const cv=fs.readFileSync('dist/sitemap-client.xml','utf8');
  assert.deepEqual([...cv.matchAll(/<loc>([^<]+)<\/loc>/g)].map(x=>x[1]),['https://app.dalil-tounes.com/cv-fixture/cv']);
  const robots=fs.readFileSync('dist/robots-client.txt','utf8');
  assert.ok(robots.includes('Disallow: /*/compte')&&robots.includes('Disallow: /*/connexion'));
  assert.equal(reads,2);
  console.log('PASS 10/10 routes entreprise : sitemap, fichier HTML, canonical et LocalBusiness identiques ; CV, routes courtes et robots preserves ; 2 lectures fictives.');
}finally{
  globalThis.fetch=realFetch;
  if(priorUrl===undefined)delete process.env.VITE_SUPABASE_URL;else process.env.VITE_SUPABASE_URL=priorUrl;
  if(priorKey===undefined)delete process.env.VITE_SUPABASE_ANON_KEY;else process.env.VITE_SUPABASE_ANON_KEY=priorKey;
  process.chdir(cwd);fs.rmSync(tmp,{recursive:true,force:true});
}
