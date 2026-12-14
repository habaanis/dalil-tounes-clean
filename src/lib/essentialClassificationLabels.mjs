// Display-only compatibility bridge. This is not a new server allowlist.
export const ESSENTIAL_CLASSIFICATION_PAIRS=Object.freeze([
  [
    "Artisanal & Terroir",
    "commerces & magasins"
  ],
  [
    "Commerce & Matériaux",
    "commerces & magasins"
  ],
  [
    "Services à la personne",
    "services citoyens"
  ],
  [
    "Artisans & BTP",
    "entreprises"
  ],
  [
    "Automobile",
    "entreprises"
  ],
  [
    "Medical",
    "santé"
  ],
  [
    "Beauté & Bien-être",
    "commerces & magasins"
  ],
  [
    "Alimentation",
    "commerces & magasins"
  ],
  [
    "Education & Formation",
    "éducation"
  ],
  [
    "Transport & Logistique",
    "entreprises"
  ],
  [
    "Informatique & Télécom",
    "entreprises"
  ],
  [
    "agence architecture",
    "entreprises"
  ]
].map(pair=>Object.freeze(pair)));
const legacyAliases=value=>value==='entreprises'||value==='Alimentation'?[value,value+' ']:[value];
export const CLASSIFICATION_PAGE_KEYS=Object.freeze([...new Set(ESSENTIAL_CLASSIFICATION_PAIRS.flatMap(pair=>legacyAliases(pair[1])))]);
export const CLASSIFICATION_CATEGORY_KEYS=Object.freeze([...new Set(ESSENTIAL_CLASSIFICATION_PAIRS.flatMap(pair=>legacyAliases(pair[0])))]);
const validLabel=value=>typeof value==='string'&&value.trim().length>0&&value.trim().length<=180&&!/[\u0000-\u001f\u007f]/u.test(value);
function validRows(rows,category){
 if(!Array.isArray(rows)||rows.length>1000)return false;
 const seen=new Set();
 for(const row of rows){
  if(!row||typeof row!=='object'||Array.isArray(row)||typeof row.id!=='string'||!row.id||seen.has(row.id)||typeof row.legacy_value!=='string'||!row.legacy_value||row.status!=='published'||!validLabel(row.label_fr)||!validLabel(row.label_ar)||(category&&(typeof row.page_id!=='string'||!row.page_id)))return false;
  seen.add(row.id);
 }
 return true;
}
export function classificationReferenceLabels(pages,categories){
 if(!validRows(pages,false)||!validRows(categories,true))return {};
 const labels={};
 ESSENTIAL_CLASSIFICATION_PAIRS.forEach(([category,page],index)=>{
  const candidates=pages.filter(row=>legacyAliases(page).includes(row.legacy_value));
  if(candidates.length!==1)return;
  const parent=candidates[0];
  const matches=categories.filter(row=>row.page_id===parent.id&&legacyAliases(category).includes(row.legacy_value));
  if(matches.length!==1)return;
  const match=matches[0];
  labels[index]={fr:match.label_fr.trim()+' · '+parent.label_fr.trim(),ar:match.label_ar.trim()+' · '+parent.label_ar.trim()};
 });
 return labels;
}
export function classificationOptionLabel(pair,index,labels,ar){
 const canonical=pair.join(' · ');
 const label=labels[index]?.[ar?'ar':'fr'];
 // Always keep the authoritative legacy values visible to the reviewer.
 return label&&label!==canonical?label+' ('+canonical+')':canonical;
}
