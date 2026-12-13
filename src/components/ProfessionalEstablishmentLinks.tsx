import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { claimMyMiniapps } from '../lib/professionalAccountClaim';

type Entry = { id: string; name: string };
type Result = { key: string; status: 'ready' | 'error'; entries: Entry[] };

/** Read-only navigation, not an access grant. The destination checks ownership again. */
export default function ProfessionalEstablishmentLinks({userId,language,refreshToken=0,claimExisting=false}:{userId?:string;language:string;refreshToken?:number;claimExisting?:boolean}) {
  const [retry,setRetry]=useState(0);
  const [result,setResult]=useState<Result|null>(null);
  const key=JSON.stringify([userId,refreshToken,retry,claimExisting]);
  const requestedTab=new URLSearchParams(window.location.search).get('tab');
  const suffix=requestedTab&&['connect','agenda','orders','communications'].includes(requestedTab)?'?tab='+encodeURIComponent(requestedTab):'';
  const tr=(fr:string,ar:string,en:string)=>language==='ar'?ar:language==='en'?en:fr;
  useEffect(()=>{
    let current=true;
    if(!userId)return;
    void (async()=>{
      const {data:identity,error:identityError}=await supabase.auth.getUser();
      if(identityError || identity.user?.id!==userId)throw Error('Identity not verified');
      let claimFailed=false;
      if(claimExisting){try{await claimMyMiniapps(supabase);}catch{claimFailed=true;}}
      const {data,error}=await supabase.from('professional_profile_access').select('entreprise_id').eq('user_id',userId);
      if(error)throw error;
      const ids=[...new Set((data??[]).map(row=>row.entreprise_id))];
      if(!ids.length){if(current)setResult({key,status:claimFailed?'error':'ready',entries:[]});return;}
      const names=await supabase.from('entreprise').select('id,nom').in('id',ids);
      // A name lookup must never remove an independently verified access grant.
      const byId=new Map((names.error?[]:names.data??[]).map(row=>[row.id,row.nom]));
      if(current)setResult({key,status:'ready',entries:ids.map(id=>({id,name:byId.get(id)||id}))});
    })().catch(()=>{if(current)setResult({key,status:'error',entries:[]});});
    return ()=>{current=false;};
  },[userId,key,claimExisting]);
  if(!userId)return null;
  const state=result?.key===key?result:null;
  return <section className="mb-5 rounded-2xl border border-[#e8d9bd] bg-white p-4 shadow-sm" aria-label={tr("Mes établissements","مؤسساتي","My businesses")}>
    <h2 className="text-lg font-semibold text-[#62212a]">{tr("Mes établissements","مؤسساتي","My businesses")}</h2>
    <p className="mt-1 text-sm text-gray-600">{tr("Ouvrez l’espace privé de votre établissement.","افتح المساحة الخاصة بمؤسستك.","Open your business’s private workspace.")}</p>
    {!state?<p role="status" className="mt-3 text-sm">{tr("Vérification des accès…","جارٍ التحقق من الصلاحيات…","Checking access…")}</p>:state.status==='error'?<p role="alert" className="mt-3 text-sm">{tr("Accès momentanément indisponibles.","الصلاحيات غير متاحة مؤقتًا.","Access temporarily unavailable.")}</p>:state.entries.length===0?<p className="mt-3 text-sm">{tr("Aucun établissement associé à ce compte.","لا توجد مؤسسة مرتبطة بهذا الحساب.","No business linked to this account.")}</p>:<div className="mt-3 grid gap-2 sm:grid-cols-2">{state.entries.map(entry=><a key={entry.id} href={'https://app.dalil-tounes.com/'+encodeURIComponent(entry.id)+'/compte'+suffix} className="block rounded-xl border border-[#e8d9bd] px-4 py-3 text-[#62212a] hover:bg-[#fbf1df]"><span className="block font-medium break-words">{entry.name}</span><span className="text-xs">{tr("Ouvrir mon espace professionnel","فتح مساحتي المهنية","Open my workspace")}</span></a>)}</div>}
    <button type="button" className="mt-3 text-sm underline" onClick={()=>setRetry(n=>n+1)}>{tr("Actualiser mes accès","تحديث صلاحياتي","Refresh access")}</button>
  </section>;
}
