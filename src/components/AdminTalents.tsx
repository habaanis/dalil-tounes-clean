import { useEffect, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { supabase } from '../lib/supabaseClient';
import { educationLabel } from './forms/CandidateForm';

type Profile={id:string;created_by:string;full_name:string;email:string|null;phone:string|null;category:string;city:string;skills:string[]|null;languages:string[]|null;desired_contracts:string[]|null;experience_years:number;education_level:string|null;diplome:string|null;availability:string|null;talent_consent_at:string|null;updated_at:string};
type Contact={id:string;candidate_id:string;company:string;email:string;message:string;status:string;created_at:string};
export default function AdminTalents(){
 const {language}=useLanguage(); const ar=language==='ar';const tr=(fr:string,a:string)=>ar?a:fr;
 const [profiles,setProfiles]=useState<Profile[]>([]),[contacts,setContacts]=useState<Contact[]>([]),[publicIds,setPublicIds]=useState<string[]>([]),[reviewed,setReviewed]=useState<string[]>([]);
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(false),[revision,setRevision]=useState(0),[page,setPage]=useState(0);
 useEffect(()=>{let alive=true;const load=async()=>{setLoading(true);setError(false);setReviewed([]);try{
 const access=await supabase.rpc('dalil_registration_is_admin');if(access.error||access.data!==true)throw Error('Forbidden');
 const [p,c,t]=await Promise.all([
 supabase.from('candidates').select('id,created_by,full_name,email,phone,category,city,skills,languages,desired_contracts,experience_years,education_level,diplome,availability,talent_consent_at,updated_at').eq('talent_publish_requested',true).order('updated_at',{ascending:false}).range(page*20,page*20+19),
 supabase.from('emploi_talent_contacts').select('id,candidate_id,company,email,message,status,created_at').eq('status','pending').order('created_at',{ascending:true}).range(page*20,page*20+19),
 supabase.from('emploi_public_talents').select('id')
 ]);
 if(p.error||c.error||t.error)throw Error('Load');if(alive){setProfiles(p.data||[]);setContacts(c.data||[]);setPublicIds((t.data||[]).map(x=>x.id));}
 }catch{if(alive)setError(true);}finally{if(alive)setLoading(false);}};void load();return()=>{alive=false;};},[revision,page]);
 async function act(action:'publish'|'withdraw'|'approved'|'rejected'|'cv',id:string,owner?:string){
 if(busy)return;setBusy(true);setError(false);try{
 if(action==='publish'){const r=await supabase.rpc('dalil_talent_publish',{p_id:id,p_reviewed_at:profiles.find(p=>p.id===id)?.updated_at});if(r.error)throw r.error;}
 else if(action==='withdraw'){const r=await supabase.from('emploi_public_talents').delete().eq('id',id).select('id').single();if(r.error)throw r.error;}
 else if(action==='cv'){if(!owner)throw Error('Missing owner');const r=await supabase.storage.from('dalil-candidate-cv').download(owner+'/cv.pdf');if(r.error||!r.data)throw Error('Missing CV');const url=URL.createObjectURL(r.data);const a=document.createElement('a');a.href=url;a.download='CV.pdf';a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);return;}
 else{const r=await supabase.from('emploi_talent_contacts').update({status:action}).eq('id',id).eq('status','pending').select('id').single();if(r.error)throw r.error;}
 setRevision(v=>v+1);
 }catch{setError(true);}finally{setBusy(false);}}
 const button='rounded-lg border border-[#D4AF37] bg-white px-3 py-2 text-sm disabled:opacity-40';
 return <section className="space-y-3"><h2 className="font-semibold">{tr('CVthèque — profils et mises en relation','السير الذاتية — الملفات وطلبات التواصل')}</h2><p className="text-sm">{tr('Les données personnelles et les CV restent privés. Vérifier les informations publiques avant publication. Aucune synchronisation Airtable.','تبقى البيانات الشخصية والسير الذاتية خاصة. تحقق من المعلومات العامة قبل النشر.')}</p>
 <button className={button} onClick={()=>setRevision(v=>v+1)}>{tr('Actualiser','تحديث')}</button>
 {loading&&<p role="status">{tr('Chargement…','جارٍ التحميل…')}</p>}{error&&<p role="alert">{tr('Opération impossible. Vérifiez les droits, le fichier ou l’état du profil.','تعذّرت العملية. تحقق من الصلاحيات أو الملف أو حالة الملف المهني.')}</p>}
 {!loading&&<><h3 className="font-medium">{tr('Profils ayant donné leur accord','الملفات التي وافقت على النشر')}</h3>{profiles.length===0&&<p className="text-sm">{tr('Aucun profil à examiner sur cette page.','لا توجد ملفات للمراجعة في هذه الصفحة.')}</p>}
 {profiles.map(p=><article key={p.id} className="space-y-2 rounded-lg border border-[#D4AF37]/50 p-3 break-words"><p className="font-semibold">{p.full_name} — {p.category}</p><p className="text-sm">{p.city} · {p.experience_years} {tr('ans','سنوات')} · {educationLabel(p.education_level,language)}</p><p className="text-sm">{p.email} {p.phone}</p><p className="text-sm">{tr('Compétences','المهارات')}: {(p.skills||[]).join(', ')}</p><p className="text-sm">{tr('Langues','اللغات')}: {(p.languages||[]).join(', ')} · {tr('Contrats','العقود')}: {(p.desired_contracts||[]).join(', ')}</p><p className="text-sm">{tr('Disponibilité','التوفر')}: {p.availability} · {tr('Diplôme privé','الشهادة الخاصة')}: {p.diplome}</p><p className="text-sm">{tr('Consentement','الموافقة')}: {p.talent_consent_at?new Date(p.talent_consent_at).toLocaleString(language):'—'}</p><p className="text-sm font-semibold">{publicIds.includes(p.id)?tr('Publié','منشور'):tr('En attente','قيد المراجعة')}</p>
 {!publicIds.includes(p.id)&&<label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={reviewed.includes(p.id)} onChange={e=>setReviewed(ids=>e.target.checked?[...ids,p.id]:ids.filter(x=>x!==p.id))}/>{tr('Profil vérifié ; aucun nom, contact ou donnée personnelle dans les champs publics.','تمت مراجعة الملف؛ لا توجد بيانات شخصية في الحقول العامة.')}</label>}
 <div className="flex flex-wrap gap-2"><button className={button} disabled={busy} onClick={()=>act('cv',p.id,p.created_by)}>{tr('Consulter le CV privé','عرض السيرة الذاتية الخاصة')}</button>{publicIds.includes(p.id)?<button className={button} disabled={busy} onClick={()=>act('withdraw',p.id)}>{tr('Retirer','سحب')}</button>:<button className={button} disabled={busy||!reviewed.includes(p.id)} onClick={()=>act('publish',p.id)}>{tr('Valider et publier','الموافقة والنشر')}</button>}</div></article>)}
 <h3 className="font-medium">{tr('Demandes de recruteurs à valider','طلبات المشغّلين للموافقة')}</h3>{contacts.length===0&&<p className="text-sm">{tr('Aucune demande en attente sur cette page.','لا توجد طلبات معلقة في هذه الصفحة.')}</p>}{contacts.map(c=><article key={c.id} className="space-y-2 rounded-lg border border-[#D4AF37]/50 p-3 break-words"><p className="font-semibold">{c.company} — {c.email}</p><p className="text-xs">{tr('Profil','الملف')}: {profiles.find(p=>p.id===c.candidate_id)?.full_name||c.candidate_id}</p><p className="whitespace-pre-wrap text-sm">{c.message}</p><div className="flex gap-2"><button className={button} disabled={busy} onClick={()=>act('approved',c.id)}>{tr('Transmettre au candidat','إحالة إلى المترشح')}</button><button className={button} disabled={busy} onClick={()=>act('rejected',c.id)}>{tr('Refuser','رفض')}</button></div></article>)}
 <div className="flex gap-2 items-center"><button className={button} disabled={page===0||busy} onClick={()=>setPage(v=>v-1)}>{tr('Précédent','السابق')}</button><span>{page+1}</span><button className={button} disabled={busy||(profiles.length<20&&contacts.length<20)} onClick={()=>setPage(v=>v+1)}>{tr('Suivant','التالي')}</button></div></>}
 </section>;
}
