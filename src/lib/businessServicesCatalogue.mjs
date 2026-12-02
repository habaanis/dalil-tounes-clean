// Pure catalogue visibility rules. Existing products remain products by default.
export function splitBusinessCatalogue(items, servicesEnabled) {
  const products=[], services=[], seen=new Set();
  for (const item of items) {
    if (!item || typeof item.id !== 'string' || !item.id || seen.has(item.id)) continue;
    seen.add(item.id);
    if (item.published === false) continue;
    if (item.kind === 'service') { if (servicesEnabled === true && item.published === true) services.push(item); }
    else if (item.kind === undefined || item.kind === 'product') products.push(item);
  }
  return { products, services };
}
export function normalizeServiceDraft(draft) {
  const title=typeof draft.title==='string'?draft.title.trim():'';
  const description=typeof draft.description==='string'?draft.description.trim():'';
  const category=typeof draft.category==='string'?draft.category.trim():'';
  if(title.length<2||title.length>120||description.length>1000||category.length>60)return null;
  if(draft.kind!=='product'&&draft.kind!=='service')return null;
  if(draft.mode==='quote')return {title,description,category,kind:draft.kind,mode:'quote'};
  if(draft.mode!=='order'||typeof draft.price!=='string'||!/^\d+(?:\.\d{1,2})?$/.test(draft.price.trim()))return null;
  const price=Number(draft.price);
  return Number.isFinite(price)&&price>0&&price<=100000?{title,description,category,kind:draft.kind,mode:'order',price}:null;
}
