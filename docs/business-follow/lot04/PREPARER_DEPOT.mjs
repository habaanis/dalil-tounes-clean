import {readFileSync,writeFileSync,mkdirSync,existsSync,cpSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
const here=dirname(fileURLToPath(import.meta.url));
const RULE_HEADING='## Travail en grand lot — règle permanente (2026-12-15)';
export function mergeRules(original,rule){
 if(original.includes(RULE_HEADING))return original;
 const content=rule.replace(/^# [^\n]+\n+/, '').trim();
 return original.trimEnd()+'\n\n'+RULE_HEADING+'\n\n'+content+'\n';
}
const anchor='export default function BusinessConnectPublicShare(';
export function wrapPublic(original,market){
 if(!['dt-site','dt-pwa','lf'].includes(market))throw Error('unknown-market');
 if(original.split(anchor).length!==2||!original.includes('const productionOrigin=')||!original.includes('const pilotScope=')||!original.includes('const privacyUrl='))throw Error('component-drift');
 const brand=market==='lf'?'Lienora France':'Dalil Tounes',prefix=market==='lf'?'lienora':'dalil';
 const next=original.replace(anchor,'function LegacyBusinessConnectPublicShare(');
 return "import BusinessFollowPublic from './BusinessFollowPublic';\n"+next+`\n\n// Candidate disabled by default; the legacy UI stays unchanged until the dedicated route is verified.\nexport default function BusinessConnectPublicShare(props:{brand:Brand;scopeId:string;language?:string;palette?:string|null}) {\n if(import.meta.env.VITE_BUSINESS_FOLLOW_PUBLIC==='true' && props.brand==='${brand}' && props.scopeId===pilotScope) {\n  return <BusinessFollowPublic key={props.scopeId} scopeId={props.scopeId} language={props.language} palette={props.palette} endpoint={productionOrigin+'/functions/v1/${prefix}-business-follow'} privacyUrl={privacyUrl}/>;\n }\n return <LegacyBusinessConnectPublicShare {...props}/>;\n}\n`;
}
export function wrapAccount(original){
 const anchor='   {data&&<BusinessCommunicationsWorkspace';
 if(original.split(anchor).length!==2||!original.includes('function BusinessCommunicationsAccountScoped(')||!original.includes('getClient,language=')||original.includes('BusinessFollowSummaryConnected'))throw Error('account-drift');
 return "import BusinessFollowSummaryConnected from '../business-connect/BusinessFollowSummaryConnected';\n"+original.replace(anchor,"   {data&&import.meta.env.VITE_BUSINESS_FOLLOW_PROFESSIONAL==='true'&&<BusinessFollowSummaryConnected key={key+':followers'} brand={brand} scopeId={scopeId} language={language} getClient={getClient}/>}\n"+anchor);
}
export function renderWithdrawalPage(template,market){
 if(!['dt-site','dt-pwa','lf'].includes(market))throw Error('unknown-market');
 const cfg=market==='lf'?{brand:'Lienora France',origin:'https://pfrihjrfiynbdtdhqzey.supabase.co',prefix:'lienora'}:{brand:'Dalil Tounes',origin:'https://kmvjegbtroksjqaqliyv.supabase.co',prefix:'dalil'};
 const result=template.replaceAll('__BRAND__',cfg.brand).replaceAll('__ORIGIN__',cfg.origin).replaceAll('__PREFIX__',cfg.prefix);
 if(/__(?:BRAND|ORIGIN|PREFIX)__/.test(result))throw Error('template-not-resolved');
 return result;
}
const targets={
 'dt-site':{base:'d13f45676c678060075bba0ebcbafdfbf16261d7',component:'d5cc28ac6c62fcfca667492611746b1f0e1281f9',account:'b4d28b7a37e797fdd4fa9526f51a5c9fd62169be'},
 'dt-pwa':{base:'f55c9597aacb05ed8e6b58a369a8b5882ad080c9',component:'d5cc28ac6c62fcfca667492611746b1f0e1281f9'},
 lf:{base:'8091792b4f38165904c6dbaf2fc89cf8518212dd',component:'ce68e9e91d19c24301a05211f81ad900b96d9e39',account:'7f8fb00fe06d0821c326781b1b40f98bfa23f150'}
};
function main(){
 const [mode,rawRoot,target,...options]=process.argv.slice(2);
 if(!['rules','candidate'].includes(mode)||!rawRoot||(mode==='candidate'&&!targets[target]))throw Error('Usage: node PREPARER_DEPOT.mjs rules /chemin/depot [--apply] OR candidate /chemin/depot dt-site|dt-pwa|lf [--apply]');
 const root=resolve(rawRoot),args=[target,...options],apply=args.includes('--apply');
 const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();
 if(resolve(git('rev-parse','--show-toplevel'))!==root)throw Error('root-must-be-repository');
 if(git('status','--porcelain'))throw Error('working-tree-not-clean');
 const rule=readFileSync(join(here,'regles','REGLE_PERMANENTE_GRANDS_LOTS.md'),'utf8');
 const agents=join(root,'AGENTS.md');
 const original=existsSync(agents)?readFileSync(agents,'utf8'):'# Guide permanent du projet\n';
 const planned=new Map([[agents,mergeRules(original,rule)]]);
 const docs=join(root,'docs','REGLE_PERMANENTE_GRANDS_LOTS.md');
 if(existsSync(docs)&&readFileSync(docs,'utf8')!==rule)throw Error('existing-rule-document-differs');
 planned.set(docs,rule);
 if(mode==='candidate'){
  const config=targets[target];
  // Allow new commits on an isolated local branch only if it descends from the exact audited base.
  execFileSync('git',['-C',root,'merge-base','--is-ancestor',config.base,'HEAD'],{stdio:'ignore'});
  const branch=git('branch','--show-current');
  if(!/^candidate\//.test(branch))throw Error('candidate-branch-required');
  const component=join(root,'src','components','business-connect','BusinessConnectPublicShare.tsx');
  if(git('hash-object',component)!==config.component)throw Error('component-changed-reconcile-first');
  const directory=dirname(component);
  for(const name of ['BusinessFollowPublic.tsx','BusinessFollowSummary.tsx','BusinessFollowWithdrawal.tsx']){
   const path=join(directory,name);if(existsSync(path))throw Error('existing-follow-component');planned.set(path,readFileSync(join(here,'interface',name),'utf8'));
  }
  planned.set(component,wrapPublic(readFileSync(component,'utf8'),target));
  if(config.account){
   const account=join(root,'src','components','business-communications','BusinessCommunicationsAccount.tsx');
   if(git('hash-object',account)!==config.account)throw Error('communications-account-changed-reconcile-first');
   const connected=join(directory,'BusinessFollowSummaryConnected.tsx');
   if(existsSync(connected))throw Error('existing-follow-component');
   planned.set(connected,readFileSync(join(here,'interface','BusinessFollowSummaryConnected.tsx'),'utf8'));
   planned.set(account,wrapAccount(readFileSync(account,'utf8')));
  }
  // The permanent withdrawal page belongs to each brand's canonical site only.
  // The independent DT PWA must not create another management endpoint.
  if(target!=='dt-pwa'){
   const publicDir=join(root,'public','suivre','desabonnement');
   if(existsSync(publicDir))throw Error('withdrawal-route-exists-reconcile-first');
   planned.set(join(publicDir,'index.html'),renderWithdrawalPage(readFileSync(join(here,'withdrawal','index.template.html'),'utf8'),target));
   for(const name of ['client.js','style.css'])planned.set(join(publicDir,name),readFileSync(join(here,'withdrawal',name),'utf8'));
  }
  if(target!=='dt-pwa'){
   const prefix=target==='lf'?'lienora':'dalil',edgeDir=join(root,'supabase','functions',prefix+'-business-follow');
   if(existsSync(edgeDir))throw Error('edge-function-exists-reconcile-first');
   const configPath=join(root,'supabase','config.toml');
   if(!existsSync(configPath))throw Error('supabase-config-missing');
   const originalConfig=readFileSync(configPath,'utf8'),section='[functions.'+prefix+'-business-follow]';
   if(originalConfig.includes(section)||/\[functions\.[^\]]*business-follow[^\]]*\]/.test(originalConfig))throw Error('follow-config-exists-reconcile-first');
   planned.set(configPath,originalConfig.trimEnd()+'\n\n# Public follower route; summary verifies the existing authenticated owner server-side.\n'+section+'\nverify_jwt = false\n');
   planned.set(join(edgeDir,'index.ts'),readFileSync(join(here,'edge',prefix+'-index.ts'),'utf8'));
   // Explicit file allowlist from the current candidate only. No live configuration.
   for(const name of ['follow.mjs','http.mjs','rpc.mjs','runtime.mjs','gates.mjs','professional.mjs','verification.mjs','hostedReaders.mjs','hostedRuntime.mjs','edgeBoot.mjs','rev7Transport.mjs','followProviderMessage.mjs','generated/followBrevoApi.mjs','generated/followBrevoSmtp.mjs'])planned.set(join(edgeDir,'runtime','server',name),readFileSync(join(here,'server',name),'utf8'));
  }
  const candidateDocs=join(root,'docs','business-follow','lot04');
  if(['lot01','lot02','lot03'].some(lot=>existsSync(join(root,'docs','business-follow',lot))))throw Error('earlier-lot-already-applied-reconcile-before-replacement');
  if(existsSync(candidateDocs))throw Error('candidate-docs-already-present');
  console.log('Candidate server, SQL and recipes:',candidateDocs);
  if(apply){mkdirSync(candidateDocs,{recursive:true});for(const dir of ['server','sql','sql-delta','tests','regles','interface','withdrawal','convergence','edge'])cpSync(join(here,dir),join(candidateDocs,dir),{recursive:true,errorOnExist:true,force:false});for(const name of ['README.md','RECETTE_MAC.sh','RECETTE_DELTA_MAC.sh','PREPARER_DEPOT.mjs','PREPARATION_LIVRAISON.md'])cpSync(join(here,name),join(candidateDocs,name),{errorOnExist:true,force:false});}
 }
 for(const [path,content] of planned){console.log(apply?'WRITE':'WOULD WRITE',path);if(apply){mkdirSync(dirname(path),{recursive:true});writeFileSync(path,content);}}
 console.log(apply?'LOCAL_ONLY=OK':'DRY_RUN=OK','No commit, push, deployment, SQL execution or provider configuration.');
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main();
