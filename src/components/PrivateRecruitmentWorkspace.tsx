import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import JobPostForm from './forms/JobPostForm';
import CandidateList from '../pages/CandidateList';

type Offer = {id:string;title:string|null;status:string|null;created_at:string};
type Contact = {id:string;candidate_id:string;status:string;created_at:string};
type Workspace = {eligible:true;companyName:string;offers:Offer[];contacts:Contact[]};
type WorkspaceResult={revision:number;data:Workspace|null};
function isWorkspace(value:unknown):value is Workspace {
  if(!value||typeof value!=='object')return false;
  const row=value as Record<string,unknown>;
  return row.eligible===true&&typeof row.companyName==='string'&&Array.isArray(row.offers)&&Array.isArray(row.contacts);
}
export default function PrivateRecruitmentWorkspace({userId,scopeId,language}:{userId:string;scopeId:string;language:string}){
  const [result,setResult]=useState<WorkspaceResult|null>(null);
  const [tab,setTab]=useState<'offers'|'contacts'|null>(null);
  const [revision,setRevision]=useState(0);
  const refresh=useCallback(()=>setRevision(v=>v+1),[]);
  const workspace=result?.revision===revision?result.data:null;
  const tr=(fr:string,ar:string)=>language==='ar'?ar:fr;
  useEffect(()=>{
    let active=true;
    if(import.meta.env.VITE_DALIL_RECRUITMENT_SCOPE_PILOT!=='true')return;
    void (async()=>{
      const identity=await supabase.auth.getUser();
      if(identity.error||identity.data.user?.id!==userId)throw new Error('Identity denied');
      const result=await supabase.rpc('dalil_recruitment_workspace',{p_entreprise_id:scopeId});
      if(active)setResult({revision,data:!result.error&&isWorkspace(result.data)?result.data:null});
    })().catch(()=>{if(active)setResult({revision,data:null});});
    return()=>{active=false;};
  },[userId,scopeId,revision]);
  useEffect(()=>{
    const onVisible=()=>{if(document.visibilityState==='visible')refresh();};
    window.addEventListener('focus',refresh);
    document.addEventListener('visibilitychange',onVisible);
    return()=>{window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',onVisible);};
  },[refresh]);
  if(!workspace)return null;
  const scope={id:scopeId,companyName:workspace.companyName};
  const date=(v:string)=>new Date(v).toLocaleDateString(language==='ar'?'ar-TN':'fr-TN');
  const statuses:Record<string,string>={pending:tr('En attente','قيد الانتظار'),approved:tr('Transmise','تم الإرسال'),accepted:tr('Acceptée','مقبولة'),declined:tr('Refusée','مرفوضة'),rejected:tr('Refusée','مرفوضة')};
  const contactStatus=(v:string)=>statuses[v]??v;
  return <section className="mt-3 rounded-xl border border-[#e8d9bd] bg-white p-3" aria-label={tr('Mes recrutements','انتداباتي')}>
    <h3 className="font-semibold text-[#62212a]">{tr('Mes recrutements','انتداباتي')}</h3>
    <p className="mt-1 break-words text-xs">{workspace.companyName}</p>
    <div className="my-3 grid grid-cols-2 gap-2">
      <button type="button" className="min-h-11 rounded-xl border border-[#e8d9bd] p-2 text-sm" aria-pressed={tab==='offers'} onClick={()=>setTab(tab==='offers'?null:'offers')}>{tr('Mes offres','عروض العمل')}</button>
      <button type="button" className="min-h-11 rounded-xl border border-[#e8d9bd] p-2 text-sm" aria-pressed={tab==='contacts'} onClick={()=>setTab(tab==='contacts'?null:'contacts')}>{tr('Candidats','المترشحون')}</button>
    </div>
    {tab==='offers'&&<>
      <h4 className="mb-2 font-semibold">{tr('Mes demandes de publication','طلبات نشر عروض العمل')}</h4>
      <p className="mb-2 text-xs">{tr('Demandes rattachées à cet établissement (100 dernières). Une demande enregistrée n’est pas une annonce publiée.','الطلبات المرتبطة بهذه المؤسسة (آخر 100). التسجيل لا يعني النشر.')}</p>
      {workspace.offers.length===0?<p className="mb-3 text-sm">{tr('Aucune demande rattachée.','لا توجد طلبات مرتبطة.')}</p>:<ul className="mb-3 space-y-2">{workspace.offers.map(o=><li key={o.id} className="rounded border border-[#e8d9bd] p-2 text-sm"><strong>{o.title}</strong><p>{date(o.created_at)} · {o.status??'—'}</p></li>)}</ul>}
      <JobPostForm mode="employer" recruitmentScope={scopeId} onSuccess={refresh}/>
    </>}
    {tab==='contacts'&&<>
      <h4 className="mb-2 font-semibold">{tr('Mes demandes de mise en relation','طلبات التواصل')}</h4>
      {workspace.contacts.length===0?<p className="mb-3 text-sm">{tr('Aucune demande rattachée.','لا توجد طلبات مرتبطة.')}</p>:<ul className="mb-3 space-y-2">{workspace.contacts.map(c=><li key={c.id} className="rounded border border-[#e8d9bd] p-2 text-sm"><span className="break-all">{c.candidate_id}</span><p>{date(c.created_at)} · {contactStatus(c.status)}</p></li>)}</ul>}
      <CandidateList recruitmentScope={scope} onContactSuccess={refresh}/>
    </>}
    <button className="mt-2 text-sm underline" type="button" onClick={refresh}>{tr('Actualiser','تحديث')}</button>
  </section>;
}
