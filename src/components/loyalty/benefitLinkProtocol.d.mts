export type BenefitView={kind:'gift'|'pack'|'coupon';currency:'TND';initial:number;remaining:number;proof:boolean};
export function parseBenefitLink(fragment:string):{business:string;token:string}|null;
export function parseBenefitView(value:unknown):BenefitView;
