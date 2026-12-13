import {useState,useRef,useEffect} from 'react';
import {supabase} from '../lib/supabaseClient';
import type {EssentialAdminRow} from '../lib/essentialAdminList';
const pairs=[['Artisanal & Terroir','commerces & magasins'],['Commerce & Matériaux','commerces & magasins'],['Services à la personne','services citoyens'],['Artisans & BTP','entreprises'],['Automobile','entreprises'],['Medical','santé'],['Beauté & Bien-être','commerces & magasins'],['Alimentation','commerces & magasins'],['Education & Formation','éducation'],['Transport & Logistique','entreprises'],['Informatique & Télécom','entreprises'],['agence architecture','entreprises']];
export default function EssentialReviewForm({row,ar}:{row:EssentialAdminRow;ar:boolean}){
 const tr=(fr:string,a:string)=>ar?a:fr;
 const [pair,setPair]=useState(''),[place,setPlace]=useState(''),[rating,setRating]=useState(''),[count,setCount]=useState(''),[identity,setIdentity]=useState(false),[phone,setPhone]=useState(false),[fresh,setFresh]=useState(false),[busy,setBusy]=useState(false),[result,setResult]=useState('');
 const active=useRef(true);useEffect(()=>{active.current=true;return()=>{active.current=false}},[]);
 const locked=useRef(false);
 const can=pair!==''&&/^[A-Za-z0-9_-]{2,250}$/.test(place)&&rating!==''&&count!==''&&Number(rating)>=4&&Number(rating)<=5&&Number.isInteger(Number(count))&&Number(count)>=5&&identity&&phone&&fresh&&row.statut==='en_attente'&&row.synced_to_airtable&&!!row.airtable_record_id;
 const previewMessage=tr('Contrôles préalables réussis. Aucune fiche créée ni publiée.','نجحت الفحوص الأولية. لم يتم إنشاء أو نشر أي بطاقة.');
 const [reserved,setReserved]=useState(false),[uncertain,setUncertain]=useState(false);
 const submit=async(reserve:boolean)=>{
  if(!can||locked.current||reserved||uncertain||(reserve&&result!==previewMessage))return;
  locked.current=true;setBusy(true);setResult('');
  try{
   const selected=pairs[Number(pair)];if(!selected)throw Error();
   const r=await supabase.functions.invoke(reserve?'admin-essential-reserve':'admin-essential-preflight',{body:{requestId:row.id,review:{sourceVersion:row.snapshotVersion,classification:{category:selected[0],page:selected[1]},identityChecked:true,publicPhoneConfirmed:true,google:{placeId:place,rating:Number(rating),reviewCount:Number(count),checkedAt:new Date().toISOString()}}}});
   if(!active.current)return;
   if(reserve){
    if(r.error||r.data?.ok!==true||r.data?.reserved!==true||r.data?.requestId!==row.id||r.data?.phase!=='approved'||r.data?.published!==false||r.data?.notificationSent!==false)throw Error();
    setReserved(true);setResult(tr('Validation enregistrée. Publication et notification en attente.','تم تسجيل الموافقة. النشر والإشعار قيد الانتظار.'));
   }else{
    if(r.error||r.data?.ok!==true||r.data?.previewOnly!==true||r.data?.requestId!==row.id||r.data?.approved!==false||r.data?.publication!=='Brouillon')throw Error();
    setResult(previewMessage);
   }
  }catch{if(active.current){if(reserve){setUncertain(true);setResult(tr('Enregistrement non confirmé. Ne relancez pas avant vérification du dossier.','لم يتم تأكيد التسجيل. لا تعد المحاولة قبل مراجعة الطلب.'));}else setResult(tr('Contrôle non confirmé. Vérifiez le dossier ou réessayez. Aucune publication lancée.','تعذّر تأكيد الفحص. راجع الطلب أو أعد المحاولة. لم يبدأ النشر.'));}}
  finally{locked.current=false;if(active.current)setBusy(false)}
 };
 return <form className="mt-4 space-y-3 rounded-lg border p-3" onSubmit={e=>{e.preventDefault();void submit(false)}}>
 <fieldset disabled={busy||reserved||uncertain} className="space-y-3"><legend className="font-semibold">{tr('Préparer la validation','إعداد الموافقة')}</legend>
 <p className="text-xs">{tr('Vérifiez les données, puis enregistrez la validation. Aucun envoi ni publication à cette étape.','راجع البيانات ثم سجّل الموافقة. لا إرسال ولا نشر في هذه المرحلة.')}</p>
 <label className="block">{tr('Catégorie et rubrique','الفئة والقسم')}<select className="block w-full rounded border p-2" value={pair} onChange={e=>{setPair(e.target.value);setResult('')}} required><option value="">{tr('Sélectionner','اختر')}</option>{pairs.map((p,i)=><option key={i} value={i}>{p.join(' · ')}</option>)}</select></label>
 <label className="block">Google Place ID<input dir="ltr" className="block w-full rounded border p-2" value={place} onChange={e=>{setPlace(e.target.value);setFresh(false);setResult('')}} required maxLength={250}/></label>
 <div className="grid grid-cols-2 gap-2"><label>{tr('Note Google','تقييم غوغل')}<input className="block w-full rounded border p-2" type="number" min="4" max="5" step="0.1" value={rating} onChange={e=>{setRating(e.target.value);setFresh(false);setResult('')}} required/></label><label>{tr('Nombre d’avis','عدد التقييمات')}<input className="block w-full rounded border p-2" type="number" min="5" step="1" value={count} onChange={e=>{setCount(e.target.value);setFresh(false);setResult('')}} required/></label></div>
 <label className="block"><input type="checkbox" checked={identity} onChange={e=>{setIdentity(e.target.checked);setResult('')}}/> {tr('Identité de l’établissement vérifiée','تم التحقق من هوية المؤسسة')}</label>
 <label className="block"><input type="checkbox" checked={phone} onChange={e=>{setPhone(e.target.checked);setResult('')}}/> {tr('Téléphone destiné à l’annuaire confirmé','تم تأكيد رقم الهاتف للنشر في الدليل')}</label>
 <label className="block"><input type="checkbox" checked={fresh} onChange={e=>{setFresh(e.target.checked);setResult('')}}/> {tr('Je viens de vérifier ces avis Google','تحققت للتو من تقييمات غوغل')}</label>
 <button className="rounded-lg bg-[#07543F] px-4 py-2 text-white disabled:opacity-50" type="submit" disabled={!can||busy}>{busy?tr('Vérification…','جارٍ التحقق…'):tr('Vérifier avant validation','التحقق قبل الموافقة')}</button>
 {result===previewMessage&&!reserved&&!uncertain&&<button type="button" className="block rounded-lg border border-[#07543F] px-4 py-2 text-[#07543F] disabled:opacity-50" disabled={!can||busy} onClick={()=>{void submit(true)}}>{tr('Enregistrer la validation','تسجيل الموافقة')}</button>}
 </fieldset>
 {result&&<p role="status" className="text-sm">{result}</p>}
 </form>;
}
