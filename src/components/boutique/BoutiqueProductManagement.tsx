import {businessServicesPilotBuildEnabled,businessServicesPilotScopeId} from '../../lib/businessServicesPublic';
import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { useLanguage } from '../../context/LanguageContext';

type Product = {
  id:string; entreprise_id:string; title:string; description:string; category:string|null;
  mode:'quote'|'order'; price:number|null; position:number; catalogue_kind?:'product'|'service';
};
type Change = {id:string;product_id:string;action:'edit'|'archive'|'reorder';status:string;created_at:string};

export default function BoutiqueProductManagement({entrepriseIds,userId}:{entrepriseIds:string[];userId:string}) {
  const { language } = useLanguage();
  const tr = (fr:string,ar:string) => language === 'ar' ? ar : fr;
  const [products,setProducts]=useState<Product[]>([]);
  const [changes,setChanges]=useState<Change[]>([]);
  const [selected,setSelected]=useState('');
  const [action,setAction]=useState<'edit'|'archive'|'reorder'>('edit');
  const [title,setTitle]=useState('');
  const [description,setDescription]=useState('');
  const [category,setCategory]=useState('');
  const [mode,setMode]=useState<'quote'|'order'>('quote');
  const [price,setPrice]=useState('');
  const [position,setPosition]=useState('0');
  const [message,setMessage]=useState('');
  const [loading,setLoading]=useState(true);
  const [loadError,setLoadError]=useState(false);
  const [retryKey,setRetryKey]=useState(0);
  const [saving,setSaving]=useState(false);
  const businessIds=entrepriseIds.join(',');
  useEffect(()=>{
    let active=true;
    if(!userId || !businessIds) {setProducts([]);setChanges([]);setLoading(false);return;}
    setLoading(true);setLoadError(false);
    const ids=businessIds.split(',');
    void Promise.all([
      supabase.from('dalil_boutique_products').select('id,entreprise_id,title,description,category,mode,price,position')
        .in('entreprise_id',ids).eq('status','approved').order('position',{ascending:true}),
      supabase.from('dalil_boutique_change_requests').select('id,product_id,action,status,created_at')
        .in('entreprise_id',ids).order('created_at',{ascending:false}).limit(30),
      businessServicesPilotBuildEnabled&&ids.includes(businessServicesPilotScopeId)?supabase.rpc('dalil_owner_services',{p_scope:businessServicesPilotScopeId,p_limit:100}):Promise.resolve({data:[],error:null})
    ]).then(([p,c,services])=>{
      if(!active)return;
      if(p.error || c.error){setLoadError(true);return;}
      setProducts([...(p.data??[]),...(!services.error&&Array.isArray(services.data)?services.data:[])] as Product[]);
      setChanges((c.data??[]) as Change[]);
    }).catch(()=>{if(active)setLoadError(true);})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false};
  },[businessIds,userId,retryKey]);

  const choose=(id:string)=>{
    setSelected(id);setMessage('');
    const product=products.find(p=>p.id===id);
    if(!product)return;
    setTitle(product.title);setDescription(product.description);setCategory(product.category||'');
    setMode(product.mode);setPrice(product.price==null?'':String(product.price));
    setPosition(String(product.position));
  };
  const submit=async (event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    if(saving || !userId)return;
    const product=products.find(p=>p.id===selected);
    if(!product)return;
    if(changes.some(c=>c.product_id===product.id && c.status==='pending')) {
      setMessage(tr(tr("Une demande est déjà en cours pour ce produit.","يوجد طلب قيد المعالجة لهذا المنتج بالفعل."),"يوجد طلب قيد المعالجة لهذا المنتج بالفعل."));return;
    }
    if(action==='archive' && !window.confirm(tr(tr("Retirer maintenant ce produit de la Boutique publique ?","هل تريد إزالة هذا المنتج الآن من المتجر العام؟"),"هل تريد إزالة هذا المنتج الآن من المتجر العام؟")))return;
    const normalized=title.trim(),desc=description.trim(),cat=category.trim();
    const numericPrice=Number(price);
    const numericPosition=Number(position);
    if(action==='edit' && (normalized.length<2||normalized.length>120||desc.length>800||cat.length>60||
      (mode==='order'&&(!Number.isFinite(numericPrice)||numericPrice<=0||numericPrice>100000)))) {
      setMessage(tr(tr("Vérifiez le nom, la description et le prix.","تحقّق من الاسم والوصف والسعر."),"تحقّق من الاسم والوصف والسعر."));return;
    }
    if(action==='reorder' && (!Number.isInteger(numericPosition)||numericPosition<0||numericPosition>1000)) {
      setMessage(tr(tr("L’ordre doit être un nombre entier entre 0 et 1000.","يجب أن يكون ترتيب العرض عددًا صحيحًا بين 0 و1000."),"يجب أن يكون ترتيب العرض عددًا صحيحًا بين 0 و1000."));return;
    }
    setSaving(true);setMessage('');
    const {data,error}=await supabase.rpc('dalil_owner_manage_published_product',{
      p_product_id:product.id,p_action:action,
      p_title:action==='edit'?normalized:null,
      p_description:action==='edit'?desc:null,
      p_category:action==='edit'?(cat||null):null,
      p_mode:action==='edit'?mode:null,
      p_price:action==='edit'&&mode==='order'?numericPrice:null,
      p_position:action==='reorder'?numericPosition:null
    });
    if(error || !data){
      setMessage(tr(tr("Modification impossible. Vérifiez vos droits ou une demande déjà en attente.","تعذّر التعديل. تحقّق من صلاحياتك أو من وجود طلب قيد الانتظار."),"تعذّر التعديل. تحقّق من صلاحياتك أو من وجود طلب قيد الانتظار."));
    } else {
      setChanges(current=>[{id:data.id as string,product_id:product.id,action,status:'approved',created_at:new Date().toISOString()},...current]);
      if(action==='archive') {setProducts(current=>current.filter(p=>p.id!==product.id));setSelected('');}
      else setProducts(current=>current.map(p=>p.id!==product.id?p:{
        ...p,...(action==='edit'?{title:normalized,description:desc,category:cat||null,mode,price:mode==='order'?numericPrice:null}
          :{position:numericPosition})
      }));
      setMessage(tr(tr("Modification enregistrée et appliquée à votre Boutique.","تم حفظ التعديل وتطبيقه على متجرك."),"تم حفظ التعديل وتطبيقه على متجرك."));
    }
    setSaving(false);
  };
  const current=products.find(p=>p.id===selected);
  const hasPending=current && changes.some(c=>c.product_id===current.id&&c.status==='pending');
  return <section dir={language === 'ar' ? 'rtl' : 'ltr'} className="mt-5 rounded-xl border border-[#dfcda8] bg-white p-4 sm:p-5">
    <h3 className="font-semibold text-[#62212a]">{products.some(p=>p.catalogue_kind==='service')?tr("Gérer mes produits et prestations","إدارة المنتجات والخدمات"):tr("Gérer mes produits publiés","إدارة منتجاتي المنشورة")}</h3>
    <p className="mt-1 text-sm text-gray-600">{tr("Modifiez directement vos produits existants : nom, prix, description, ordre ou retrait. Votre compte doit être vérifié. Les nouveaux produits restent soumis à une première validation.","عدّل منتجاتك الحالية مباشرةً: الاسم والسعر والوصف وترتيب العرض أو الإزالة. يجب التحقق من حسابك. وتظل المنتجات الجديدة خاضعة للموافقة الأولية.")}</p>
    {loading?<p role="status" className="mt-3 text-sm">{tr("Chargement des produits…","جارٍ تحميل المنتجات…")}</p>:loadError?<div className="mt-3 text-sm" role="alert"><p>{tr("Le chargement des produits a échoué. Votre Boutique publique n'est pas modifiée.","تعذّر تحميل المنتجات. لم يتغيّر متجرك العام.")}</p><button type="button" className="mt-2 min-h-11 rounded-xl border border-[#dfcda8] bg-white px-4 py-2 font-semibold" onClick={()=>setRetryKey(v=>v+1)}>{tr("Réessayer","إعادة المحاولة")}</button></div>:products.length===0
      ?<p className="mt-3 text-sm text-gray-600">{tr("Aucun produit publié à modifier pour le moment.","لا توجد منتجات منشورة لتعديلها حاليًا.")}</p>
      :<form onSubmit={submit} className="mt-4 grid gap-3">
        <label className="grid gap-1 text-sm">{tr("Produit","المنتج")}
          <select required value={selected} onChange={event=>choose(event.target.value)}
            className="rounded-lg border border-[#dfcda8] bg-white p-3 text-gray-900">
            <option value="">{tr("Choisir un produit…","اختر منتجًا…")}</option>
            {products.map(p=><option key={p.id} value={p.id}>{p.catalogue_kind==='service'?tr('Prestation · ','خدمة · '):''}{p.title}</option>)}
          </select>
        </label>
        {current&&<>
          <label className="grid gap-1 text-sm">{tr("Demande","الطلب")}
            <select value={action} onChange={event=>{setAction(event.target.value as 'edit'|'archive'|'reorder');setMessage('');}}
              className="rounded-lg border border-[#dfcda8] bg-white p-3 text-gray-900">
              <option value="edit">{tr("Modifier le produit","تعديل المنتج")}</option>
              <option value="reorder">{tr("Changer l’ordre d’affichage","تغيير ترتيب العرض")}</option>
              <option value="archive">{tr("Retirer de la Boutique","إزالة من المتجر")}</option>
            </select>
          </label>
          {action==='edit'&&<>
            <label className="grid gap-1 text-sm">{tr("Nom","الاسم")}
              <input required minLength={2} maxLength={120} value={title} onChange={e=>setTitle(e.target.value)}
                className="rounded-lg border border-[#dfcda8] bg-white p-3 text-gray-900" />
            </label>
            <label className="grid gap-1 text-sm">{tr("Catégorie","الفئة")}
              <input maxLength={60} value={category} onChange={e=>setCategory(e.target.value)}
                className="rounded-lg border border-[#dfcda8] bg-white p-3 text-gray-900" />
            </label>
            <label className="grid gap-1 text-sm">{tr("Description","الوصف")}
              <textarea maxLength={800} rows={3} value={description} onChange={e=>setDescription(e.target.value)}
                className="rounded-lg border border-[#dfcda8] bg-white p-3 text-gray-900"/>
            </label>
            <label className="grid gap-1 text-sm">{tr("Type","النوع")}
              <select value={mode} onChange={e=>setMode(e.target.value as 'quote'|'order')}
                className="rounded-lg border border-[#dfcda8] bg-white p-3 text-gray-900">
                <option value="quote">{tr("Sur devis","حسب عرض السعر")}</option><option value="order">{tr("Prix indicatif","سعر تقديري")}</option>
              </select>
            </label>
            {mode==='order'&&<label className="grid gap-1 text-sm">{tr("Prix en TND","السعر بالدينار التونسي")}
              <input required type="number" min="0.01" max="100000" step="0.01" value={price} onChange={e=>setPrice(e.target.value)}
                className="rounded-lg border border-[#dfcda8] bg-white p-3 text-gray-900"/>
            </label>}
          </>}
          {action==='reorder'&&<label className="grid gap-1 text-sm">{tr("Position (0 à 1000)","الترتيب (من 0 إلى 1000)")}
            <input required type="number" min={0} max={1000} step={1} value={position} onChange={e=>setPosition(e.target.value)}
              className="rounded-lg border border-[#dfcda8] bg-white p-3 text-gray-900"/>
          </label>}
          {action==='archive'&&<p className="text-sm text-gray-700">{tr("Le produit sera retiré immédiatement dès confirmation.","ستتم إزالة المنتج فور التأكيد.")}</p>}
          <button type="submit" disabled={saving||Boolean(hasPending)} className="min-h-11 rounded-xl bg-[#8f2530] px-4 py-2 font-semibold text-white disabled:opacity-50">
            {saving?tr(tr("Envoi…","جارٍ الإرسال…"),"جارٍ الإرسال…"):hasPending?tr(tr("Demande déjà en attente","طلب قيد الانتظار بالفعل"),"طلب قيد الانتظار بالفعل"):tr(tr("Enregistrer la modification","حفظ التعديل"),"حفظ التعديل")}
          </button>
        </>}
      </form>}
    {message&&<p role="status" className="mt-3 text-sm text-[#62212a]">{message}</p>}
    {changes.length>0&&<div className="mt-5 border-t border-[#dfcda8] pt-3">
      <h4 className="font-semibold text-[#62212a]">{tr("Historique des modifications","سجل التعديلات")}</h4>
      <ul className="mt-2 space-y-2">{changes.map(c=><li key={c.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-[#fbf8f0] p-3 text-xs">
        <span>{products.find(p=>p.id===c.product_id)?.title||tr(tr("Produit","المنتج"),"المنتج")} — {c.action==='edit'?tr(tr("Modification","تعديل"),"تعديل"):c.action==='archive'?tr(tr("Retrait","إزالة"),"إزالة"):tr(tr("Ordre","الترتيب"),"الترتيب")}</span>
        <span>{c.status==='pending'?tr(tr("En attente","قيد الانتظار"),"قيد الانتظار"):c.status==='approved'?tr(tr("Validée","تمت الموافقة"),"تمت الموافقة"):tr(tr("Refusée","مرفوضة"),"مرفوضة")}</span>
      </li>)}</ul>
    </div>}
  </section>;
}
