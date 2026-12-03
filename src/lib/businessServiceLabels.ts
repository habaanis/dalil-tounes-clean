export type ServiceLabelLocale='fr'|'en'|'ar';
export type ServiceLabels=Partial<Record<ServiceLabelLocale,string>>;
export const serviceLabelLocales=['fr','en','ar'] as const;
const defaults={fr:'Mes prestations',en:'My services',ar:'خدماتي'} as const;
export const serviceLabelOptions={
 fr:['Nos services','Nos missions','Nos expertises','Nos accompagnements'],
 en:['Our services','Our missions','Our expertise','Our support'],
 ar:['خدماتنا','مهامنا','خبراتنا','مرافقتنا']
} as const;
export function validateServiceLabel(value:unknown):string|null{
 if(typeof value!=='string')return null;
 const clean=value.trim();
 if(Array.from(clean).length>28)return null;
 for(const c of value){const code=c.codePointAt(0)??0;
  if(code<32||(code>=127&&code<=159)||(code>=0x202a&&code<=0x202e)||(code>=0x2066&&code<=0x2069)||c==='<'||c==='>')return null;
 }
 return clean;
}
export function normalizeServiceLabels(rows:unknown):ServiceLabels{
 const labels:ServiceLabels={};
 if(!Array.isArray(rows))return labels;
 for(const row of rows){
  if(!row||typeof row!=='object'||!serviceLabelLocales.includes(row.locale))continue;
  const label=validateServiceLabel(row.label);
  if(label)labels[row.locale as ServiceLabelLocale]=label;
 }
 return labels;
}
export function serviceButtonLabel(labels:ServiceLabels|undefined,language:string|undefined):string{
 const locale:ServiceLabelLocale=language==='ar'||language==='en'?language:'fr';
 return validateServiceLabel(labels?.[locale])||defaults[locale];
}
