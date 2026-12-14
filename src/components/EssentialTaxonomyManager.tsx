import {useEffect,useRef,useState,type FormEvent} from 'react';
import {supabase} from '../lib/supabaseClient';
import {useAdminAccess} from '../lib/useVerifiedAdmin';
import {useAuth} from '../context/AuthContext';
import {categoryTranslations} from '../hooks/useCategoryTranslation';
import {parseTaxonomyImport,nextTaxonomySlug,taxonomySlug,isReviewOnlyChoice,proposeTaxonomyTranslation,validateTaxonomyDraft,type TaxonomyDraft,type TaxonomyKind,type TaxonomyStatus} from '../lib/essentialTaxonomy.mjs';

type Entry=Omit<TaxonomyDraft,'label_ar'>&{id:string;label_ar:string|null;version:number;page_id?:string;category_id?:string};
type Stage={id:string;kind:TaxonomyKind;source:string;raw_value:string;normalization_key:string;review_status:'pending'|'reviewed'|'ignored'};
const tables={page:'dalil_category_pages',category:'dalil_business_categories',subcategory:'dalil_business_subcategories'} as const;
const kinds:TaxonomyKind[]=['page','category','subcategory'];
const field='block w-full rounded border p-2';
const btn='rounded-lg border border-[#07543F] px-3 py-2 text-[#07543F] disabled:opacity-50';
const empty=():TaxonomyDraft=>({slug:'',label_fr:'',label_ar:'',legacy_value:null,sort_order:0,status:'draft'});
const batch=200;
async function readAll<T>(table:string):Promise<T[]>{
 const rows:T[]=[];
 for(let offset=0;offset<10000;offset+=batch){
  const r=await supabase.from(table).select('*').order('id').range(offset,offset+batch-1);
  if(r.error||!Array.isArray(r.data))throw Error('read_failed');
  rows.push(...r.data as T[]);
  if(r.data.length<batch)return rows;
 }
 throw Error('too_many_rows');
}
export default function EssentialTaxonomyManager({ar}:{ar:boolean}){
 const access=useAdminAccess(),{user}=useAuth();
 if(access!=='allowed'||!user)return <p role="status">{ar?'الدخول مخصص للإدارة':'Accès administrateur vérifié requis.'}</p>;
 return <Manager key={user.id} ar={ar} userId={user.id}/>;
}
function Manager({ar,userId}:{ar:boolean;userId:string}){
 const tr=(fr:string,a:string)=>ar?a:fr;
 const alive=useRef(true);
 const [entries,setEntries]=useState<Record<TaxonomyKind,Entry[]>>({page:[],category:[],subcategory:[]});
 const [stage,setStage]=useState<Stage[]>([]);
 const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[revision,setRevision]=useState(0);
 const [kind,setKind]=useState<TaxonomyKind>('page'),[parent,setParent]=useState(''),[editing,setEditing]=useState<Entry|null>(null),[draft,setDraft]=useState<TaxonomyDraft>(empty);
 const [raw,setRaw]=useState(''),[stagePage,setStagePage]=useState(0);
 const fileRef=useRef<HTMLInputElement>(null);
 const pending=useRef(false);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
 useEffect(()=>{
  let active=true;setReady(false);
  void(async()=>{try{
    const [page,category,subcategory,review]=await Promise.all([readAll<Entry>(tables.page),readAll<Entry>(tables.category),readAll<Entry>(tables.subcategory),readAll<Stage>('dalil_taxonomy_import_review')]);
    if(active){setEntries({page,category,subcategory});setStage(review);setReady(true)}
  }catch{if(active)setReady(false)}})();
  return()=>{active=false};
 },[revision,userId]);
 const label=(r:Entry)=>ar?(r.label_ar||r.label_fr):r.label_fr;
 const kindLabel=(k:TaxonomyKind)=>k==='page'?tr('Rubriques','الأقسام'):k==='category'?tr('Catégories','الفئات'):tr('Sous-catégories','الفئات الفرعية');
 const stateLabel=(s:TaxonomyStatus)=>s==='draft'?tr('Brouillon','مسودة'):s==='published'?tr('Publié','منشور'):tr('Archivé','مؤرشف');
 const parents=kind==='category'?entries.page:kind==='subcategory'?entries.category:[];
 const parentRow=parents.find(r=>r.id===parent);
 const shown=entries[kind].filter(r=>kind==='page'||(kind==='category'?r.page_id:r.category_id)===parent).sort((a,b)=>a.sort_order-b.sort_order||label(a).localeCompare(label(b),ar?'ar':'fr'));
 const start=(k:TaxonomyKind=kind,p:string=parent,rawValue:string|null=null)=>{setKind(k);setParent(p);setEditing(null);setDraft({...empty(),legacy_value:rawValue});setMessage('')};
 const prepareChoice=(r:Stage)=>{
  if(isReviewOnlyChoice(r.raw_value))return;
  const proposal=proposeTaxonomyTranslation(r.raw_value,categoryTranslations.fr,categoryTranslations.ar);
  start(r.kind,'',r.raw_value);
  if(proposal){setDraft({...empty(),legacy_value:r.raw_value,...proposal,slug:taxonomySlug(proposal.label_fr)});setMessage(tr('Traduction proposée depuis le dictionnaire existant : vérifiez-la avant publication.','ترجمة مقترحة من القاموس الحالي: تحقق منها قبل النشر.'))}
 };
 const changeParent=(p:string)=>{if(editing)start(kind,p);else{setParent(p);setMessage('')}};
 const edit=(r:Entry)=>{setEditing(r);setDraft({...r,label_ar:r.label_ar??'',legacy_value:r.legacy_value??null});setMessage('')};
 const reload=()=>{setRevision(v=>v+1)};
 const run=async(action:()=>Promise<void>)=>{
  if(pending.current||!ready)return;pending.current=true;setBusy(true);setMessage('');
  try{
   const {data,error}=await supabase.auth.getUser();if(error||data.user?.id!==userId)throw Error();
   const admin=await supabase.rpc('dalil_registration_is_admin');if(admin.error||admin.data!==true||!alive.current)throw Error();
   await action();
  }catch{if(alive.current)setMessage(tr('Opération non confirmée. Actualisez avant de réessayer.','لم يتم تأكيد العملية. حدّث القائمة قبل إعادة المحاولة.'))}
  finally{pending.current=false;if(alive.current){setBusy(false);reload()}}
 };
 const save=(e:FormEvent)=>{
  e.preventDefault();if(!validateTaxonomyDraft(draft)||(kind!=='page'&&!parentRow)||draft.status==='published'&&kind!=='page'&&parentRow?.status!=='published')return;
  if(draft.status==='published'&&!window.confirm(tr('Publier cette référence FR/AR ? Les fiches existantes ne seront pas modifiées.','نشر هذا المرجع بالفرنسية والعربية؟ لن تتغير البطاقات الحالية.')))return;
  void run(async()=>{
   const mutable={label_fr:draft.label_fr.trim(),label_ar:draft.label_ar.trim()||null,sort_order:draft.sort_order,status:draft.status};
   const table=supabase.from(tables[kind]);
   const r=editing
    ?await table.update(mutable).eq('id',editing.id).eq('version',editing.version).select('id,version').single()
    :await table.insert({...mutable,slug:draft.slug,legacy_value:draft.legacy_value,...(kind==='category'?{page_id:parent}:kind==='subcategory'?{category_id:parent}:{})}).select('id,version').single();
   if(r.error||!r.data?.id||editing&&(r.data.id!==editing.id||r.data.version!==editing.version+1))throw Error();
   if(alive.current){start(kind,parent);setMessage(tr('Référence enregistrée.','تم حفظ المرجع.'))}
  });
 };
 const loadChoiceFile=async(file:File|null)=>{
  if(!file)return;
  try{if(file.size>400000)throw Error();const content=await file.text();parseTaxonomyImport(content);if(alive.current){setRaw(content);setMessage(tr('Fichier prêt. Confirmez l’import en préparation.','الملف جاهز. أكد الاستيراد للتحضير.'))}}catch{if(alive.current)setMessage(tr('Fichier de choix invalide.','ملف الخيارات غير صالح.'))}finally{if(fileRef.current)fileRef.current.value=''}
 };
 const importChoices=()=>{
  let choices;try{choices=parseTaxonomyImport(raw)}catch{setMessage(tr('JSON de préparation invalide.','بيانات التحضير غير صالحة.'));return}
  if(!choices.length)return;
  void run(async()=>{
   const r=await supabase.from('dalil_taxonomy_import_review').upsert(choices,{onConflict:'source,kind,raw_value',ignoreDuplicates:true});
   if(r.error)throw Error();
   if(alive.current){setRaw('');setStagePage(0);setMessage(tr('Choix placés en préparation, sans publication.','تم وضع الخيارات في التحضير دون نشر.'))}
  });
 };
 const review=(r:Stage,status:Stage['review_status'])=>void run(async()=>{
  const result=await supabase.from('dalil_taxonomy_import_review').update({review_status:status}).eq('id',r.id).eq('review_status',r.review_status).select('id,review_status').single();
  if(result.error||result.data?.id!==r.id||result.data.review_status!==status)throw Error();
  if(alive.current)setMessage(tr('État de revue enregistré.','تم حفظ حالة المراجعة.'));
 });
 return <section className="space-y-4 rounded-xl border border-[#D4AF37] bg-white p-4" dir={ar?'rtl':'ltr'}>
  <h2 className="text-xl font-semibold">{tr('Référentiel catégories FR/AR','مرجع الفئات بالفرنسية والعربية')}</h2>
  <p className="text-sm">{tr('Préparation séparée : aucun changement des fiches, des inscriptions ou des traductions publiques existantes.','تحضير مستقل: لا تعديل للبطاقات أو التسجيلات أو الترجمات العامة الحالية.')}</p>
  {message&&<p role="status">{message}</p>}
  {!ready&&<><p role="status">{tr('Référentiel non installé ou indisponible. Aucune écriture possible.','المرجع غير مثبت أو غير متاح. لا يمكن إجراء تعديلات.')}</p><button className={btn} type="button" onClick={reload}>{tr('Actualiser','تحديث')}</button></>}
  {ready&&<fieldset disabled={busy} className="space-y-4">
   <label>{tr('Niveau','المستوى')}<select className={field} value={kind} onChange={e=>start(e.target.value as TaxonomyKind,'')}>{kinds.map(k=><option key={k} value={k}>{kindLabel(k)}</option>)}</select></label>
   {kind!=='page'&&<label>{tr('Parent','القسم الأصلي')}<select className={field} value={parent} onChange={e=>changeParent(e.target.value)}><option value="">{tr('Choisir','اختر')}</option>{parents.map(r=><option key={r.id} value={r.id}>{kind==='subcategory'&&r.page_id?((entries.page.find(p=>p.id===r.page_id)?.label_fr??'')+' · '):''}{label(r)} · {stateLabel(r.status)}</option>)}</select></label>}
   <p>{shown.length} {kindLabel(kind)}</p>
   <div className="max-h-64 space-y-1 overflow-auto">{shown.map(r=><div key={r.id} className="flex flex-wrap items-center justify-between gap-2 border-b py-1"><span>{label(r)} · {stateLabel(r.status)}</span><button type="button" className={btn} onClick={()=>edit(r)}>{tr('Modifier','تعديل')}</button></div>)}</div>
   <button type="button" className={btn} onClick={()=>start()}>{tr('Nouvelle référence','مرجع جديد')}</button>
   <form onSubmit={save} className="space-y-2 border-t pt-3">
    <h3 className="font-semibold">{editing?tr('Modifier la référence','تعديل المرجع'):tr('Nouveau brouillon','مسودة جديدة')}</h3>
    <label>{tr('Libellé français','الاسم الفرنسي')}<input className={field} value={draft.label_fr} maxLength={180} required onChange={e=>setDraft(d=>({...d,label_fr:e.target.value,slug:editing?d.slug:nextTaxonomySlug(d.label_fr,d.slug,e.target.value)}))}/></label>
    <label>{tr('Libellé arabe','الاسم العربي')}<input className={field} dir="rtl" value={draft.label_ar} maxLength={180} onChange={e=>setDraft(d=>({...d,label_ar:e.target.value}))}/></label>
    <label>{tr('Identifiant stable (slug)','المعرف الثابت')}<input className={field} dir="ltr" value={draft.slug} disabled={!!editing} maxLength={120} required onChange={e=>setDraft(d=>({...d,slug:e.target.value}))}/></label>
    <label>{tr('Valeur historique exacte (facultative)','القيمة التاريخية الأصلية (اختيارية)')}<input className={field} dir="auto" value={draft.legacy_value??''} disabled={!!editing} maxLength={500} onChange={e=>setDraft(d=>({...d,legacy_value:e.target.value||null}))}/></label>
    <label>{tr('Ordre','الترتيب')}<input type="number" min={0} max={9999} className={field} value={draft.sort_order} onChange={e=>setDraft(d=>({...d,sort_order:Number(e.target.value)}))}/></label>
    <label>{tr('État','الحالة')}<select className={field} value={draft.status} onChange={e=>setDraft(d=>({...d,status:e.target.value as TaxonomyStatus}))}>{(['draft','published','archived'] as const).map(s=><option key={s} value={s}>{stateLabel(s)}</option>)}</select></label>
    <button className={btn} type="submit" disabled={!validateTaxonomyDraft(draft)||(kind!=='page'&&!parentRow)||(draft.status==='published'&&kind!=='page'&&parentRow?.status!=='published')}>{tr('Enregistrer','حفظ')}</button>
   </form>
   <details className="border-t pt-3"><summary className="cursor-pointer font-semibold">{tr('Préparation des choix Airtable','تحضير خيارات Airtable')}</summary>
    <p className="text-sm">{tr('Importer uniquement les listes de choix, jamais les fiches ou les clés API. Aucun regroupement ou traduction automatique.','استورد قوائم الخيارات فقط دون البطاقات أو المفاتيح. لا تصنيف أو ترجمة تلقائية.')}</p>
    <label className="block">{tr('Charger le fichier JSON de préparation','تحميل ملف التحضير')}<input ref={fileRef} type="file" accept=".json,application/json" className={field} onChange={e=>{void loadChoiceFile(e.target.files?.[0]??null)}}/></label>
    <textarea aria-label={tr('Choix Airtable JSON','خيارات Airtable JSON')} className={field} value={raw} onChange={e=>setRaw(e.target.value)} maxLength={400000} rows={4} placeholder={'{"pages":[],"categories":[],"subcategories":[]}'}/>
    <button type="button" className={btn} onClick={importChoices} disabled={!raw.trim()}>{tr('Importer en préparation','استيراد للتحضير')}</button>
    <p>{stage.length} {tr('choix importés','خيار مستورد')}</p>
    <div className="space-y-2">{stage.slice(stagePage*30,(stagePage+1)*30).map(r=><div key={r.id} className="rounded border p-2"><p dir="auto">{r.raw_value} · {kindLabel(r.kind)}</p>{isReviewOnlyChoice(r.raw_value)&&<p className="text-xs text-amber-800">{tr('Valeur technique ou placeholder : revue seulement.','قيمة تقنية أو مؤقتة: للمراجعة فقط.')}</p>}<p className="text-xs">{r.source} · {r.review_status==='pending'?tr('À revoir','للمراجعة'):r.review_status==='reviewed'?tr('Revu','تمت المراجعة'):tr('Écarté','مستبعد')} · {r.normalization_key}</p><div className="flex flex-wrap gap-2"><button type="button" className={btn} disabled={isReviewOnlyChoice(r.raw_value)} onClick={()=>prepareChoice(r)}>{tr('Préparer un brouillon','إعداد مسودة')}</button><button type="button" className={btn} onClick={()=>review(r,'reviewed')}>{tr('Marquer revu','تمت المراجعة')}</button><button type="button" className={btn} onClick={()=>review(r,'ignored')}>{tr('Écarter','استبعاد')}</button></div></div>)}</div>
    <div className="flex gap-2"><button className={btn} type="button" disabled={stagePage===0} onClick={()=>setStagePage(v=>v-1)}>{tr('Précédent','السابق')}</button><button className={btn} type="button" disabled={(stagePage+1)*30>=stage.length} onClick={()=>setStagePage(v=>v+1)}>{tr('Suivant','التالي')}</button></div>
   </details>
  </fieldset>}
 </section>;
}
