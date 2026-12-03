export type Status='requested'|'offered'|'awaiting_deposit'|'confirmed'|'expired'|'refused'|'cancelled_customer'|'cancelled_professional'|'completed'|'disputed';
export type Action='professional_accept'|'professional_refuse'|'customer_confirm'|'demo_payment'|'customer_cancel'|'professional_cancel'|'completed'|'dispute';
export type Draft={id:string;client:string;subject:string;startAt:number;endAt:number;urgent:boolean;depositMillimes:number};
export type Appointment=Draft & {status:Status;deadline:number|null;paidDemo:boolean;reviewRequired:boolean};
export type Result={rows:Appointment[];error:'invalid'|'busy'|'transition'|null};
export function expireAppointments(rows:readonly Appointment[],now:number):Appointment[];
export function slotAvailable(rows:readonly Appointment[],startAt:number,endAt:number,now:number,exceptId?:string):boolean;
export function addRequest(rows:readonly Appointment[],draft:Draft,now:number):Result;
export function agendaAction(rows:readonly Appointment[],id:string,action:Action,now:number):Result;
