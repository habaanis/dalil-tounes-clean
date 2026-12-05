export const VALIDITY_HOURS: Readonly<Record<'urgent'|'normal'|'low',number>>;
export const MAX_UNLOCKS: number;
export const PILOT_CREDITS: number;
export function normalizePilotPhone(value:string):string|null;
export function pilotExpiry(urgency:string,approvedAt:string|Date):string;
export type PilotNeedError='required'|'phone'|'whatsapp'|'email'|'date'|'budget'|'consent';
export interface PilotNeedInput { requesterKind:string; type:string; urgency:string; title:string; description:string; contact_name:string; city:string; governorate:string; category:string; deadline:string; company_name:string; contact_phone:string; contact_email:string; sameWhatsApp:boolean; whatsapp:string; budget_min:string; budget_max:string; consent:boolean; }
export function validatePilotNeed(input:PilotNeedInput):PilotNeedError|null;
export interface SimulatedOpportunity { consent:boolean; status:string; expiresAt:string; balances:Record<string,number>; unlocks:Array<{professionalId:string;refunded:boolean}>; }
export function simulateUnlock(state:SimulatedOpportunity,professionalId:string,now:string|Date):{state:SimulatedOpportunity;result:string};
export function simulateRefund(state:SimulatedOpportunity,professionalId:string,reason:string,verified:boolean):{state:SimulatedOpportunity;result:string};
