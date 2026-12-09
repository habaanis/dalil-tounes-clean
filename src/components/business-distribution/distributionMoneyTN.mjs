// Currency formatting is pure; settlement amounts are millimes, commissions are not.
export function tnMoney(n,locale){
 if(!Number.isSafeInteger(n)||n<0)throw Error('invalid minor amount');
 return new Intl.NumberFormat(locale==='ar'?'ar-TN':'fr-TN',{style:'currency',currency:'TND',minimumFractionDigits:3,maximumFractionDigits:3,numberingSystem:'latn'}).format(n/1000);
}
export function tnDay(v,locale){return new Intl.DateTimeFormat(locale==='ar'?'ar-TN':'fr-TN',{dateStyle:'medium',timeStyle:'short',numberingSystem:'latn'}).format(new Date(v));}
