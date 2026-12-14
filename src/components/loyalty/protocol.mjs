// Shared validation and display only. No recipe transport, credentials or persistent storage.
const token = v => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
const scope = v => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(v);
const integer = v => Number.isSafeInteger(v) && v >= 0;
const fail = () => { throw new Error('Operation indisponible ou refusee'); };
export function parseQR(v) { const m = typeof v === 'string' && /^DTL1:(purchase|reward):([0-9a-f]{64})$/.exec(v.trim()); return m ? {action:m[1],token:m[2]} : null; }
export function parseLink(fragment) { if(typeof fragment!=='string'||fragment.length>180)return null; const p=new URLSearchParams(fragment.replace(/^#/,'')); const b=p.get('business'),t=p.get('token'); return [...p.keys()].length===2 && scope(b)&&token(t)?{business:b,token:t}:null; }
export function units(value,mode,locale='fr-TN') { if(!integer(value)||!['purchases','points','spend'].includes(mode))fail(); return mode==='spend'?new Intl.NumberFormat(locale,{style:'currency',currency:'TND',minimumFractionDigits:3,maximumFractionDigits:3}).format(value/1000):String(value); }
export function parseCard(d) { if(!d||typeof d!=='object'||!['purchases','points','spend'].includes(d.mode)||d.currency!=='TND'||typeof d.title!=='string'||d.title.length>120||typeof d.reward!=='string'||d.reward.length>500||!integer(d.balance)||!integer(d.target_units)||d.target_units===0||typeof d.review_required!=='boolean'||typeof d.reward_available!=='boolean'||d.reward_available!==(!d.review_required&&d.balance>=d.target_units))fail(); return {title:d.title,reward:d.reward,mode:d.mode,currency:'TND',target_units:d.target_units,balance:d.balance,review_required:d.review_required,reward_available:d.reward_available}; }
