export function normalizationKey(value){return value.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase();}

export function taxonomySlug(value){return normalizationKey(value).normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,120).replace(/-+$/g,'');}

export function parseTaxonomyImport(input){
  if(typeof input!=='string'||input.length>400000)throw Error('invalid_import');
  const obj=JSON.parse(input);if(!obj||typeof obj!=='object'||Array.isArray(obj)||Object.keys(obj).sort().join(',')!=='categories,pages,subcategories')throw Error('invalid_import');
  const kinds={pages:'page',categories:'category',subcategories:'subcategory'},rows=[],seen=new Set();let total=0;
  for(const [key,kind] of Object.entries(kinds)){
    const list=obj[key];if(!Array.isArray(list))throw Error('invalid_import');
    total+=list.length;if(total>1000)throw Error('import_too_large');
    for(const raw_value of list){
      if(typeof raw_value!=='string'||raw_value.length>500||!raw_value.trim()||/[\u0000-\u001f\u007f]/u.test(raw_value))throw Error('invalid_choice');
      const key=kind+'\u0000'+raw_value;if(seen.has(key))continue;seen.add(key);rows.push({source:'airtable',kind,raw_value});
    }
  }
  return rows;
}

export function validateTaxonomyDraft(row){
  return !!row&&typeof row.slug==='string'&&row.slug.length<=120&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.slug)&&typeof row.label_fr==='string'&&row.label_fr.trim().length>0&&row.label_fr.trim().length<=180&&!/[\u0000-\u001f\u007f]/u.test(row.label_fr)&&typeof row.label_ar==='string'&&row.label_ar.trim().length<=180&&!/[\u0000-\u001f\u007f]/u.test(row.label_ar)&&Number.isInteger(row.sort_order)&&row.sort_order>=0&&row.sort_order<=9999&&['draft','published','archived'].includes(row.status)&&(row.status!=='published'||(row.label_ar.trim().length>0&&!isReviewOnlyChoice(row.label_fr)&&!isReviewOnlyChoice(row.legacy_value)))&&(row.legacy_value===null||typeof row.legacy_value==='string'&&row.legacy_value.length<=500&&!/[\u0000-\u001f\u007f]/u.test(row.legacy_value));
}

export function nextTaxonomySlug(previousLabel,previousSlug,nextLabel){
  return !previousSlug||previousSlug===taxonomySlug(previousLabel)?taxonomySlug(nextLabel):previousSlug;
}

export function isReviewOnlyChoice(value){
  if(typeof value!=='string')return false;
  const normalized=normalizationKey(value);
  return ['category','type','{}'].includes(normalized)||normalized.startsWith('{')||normalized.startsWith('[');
}

// Exact normalized French matches only. Conflicting translations are never guessed.
export function proposeTaxonomyTranslation(raw,fr,ar){
  if(typeof raw!=='string'||isReviewOnlyChoice(raw))return null;
  const matches=new Map();
  for(const [key,label] of Object.entries(fr)){
    const arabic=ar[key];
    if(typeof label!=='string'||typeof arabic!=='string'||!arabic.trim()||normalizationKey(label)!==normalizationKey(raw))continue;
    matches.set(normalizationKey(arabic),{label_fr:label,label_ar:arabic});
  }
  return matches.size===1?[...matches.values()][0]:null;
}
