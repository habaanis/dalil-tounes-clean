import type { PilotNeedInput } from './businessNeedsPilot.mjs';
export type PilotSource='site'|'app'|'phone'|'whatsapp';
export const PILOT_SOURCES: readonly PilotSource[];
export const MAX_ALERTS:number;
export interface PilotProfile { id:string; name:string; categories:string[]; city:string; governorate:string; verified:boolean; optIn:boolean; active:boolean; }
export interface PilotRequest { id:string; source:PilotSource; createdAt:string; requesterKind:string; type:string; title:string; description:string; category:string; city:string; governorate:string; urgency:string; deadline:string; budgetMin:string; budgetMax:string; consent:boolean; consentAt:string; consentVersion:string; status:'pending_review'|'published'|'rejected'|'closed'; expiresAt:string|null; approvedAt?:string; matchedIds:string[]; unlocks:Array<{professionalId:string;refunded:boolean}>; }
export interface PilotContact { name:string; phone:string; whatsapp:string|null; email:string; }
export interface PilotReport { id:string;requestId:string;professionalId:string;reason:string;status:'pending'|'rejected'|'refunded';createdAt:string;decisionReason?:string;decidedAt?:string; }
export interface PilotWorkflow { profiles:PilotProfile[]; balances:Record<string,number>; requests:PilotRequest[]; privateContacts:Record<string,PilotContact>; alerts:Array<{requestId:string;professionalId:string;category:string;governorate:string;createdAt:string}>; reports:PilotReport[]; contacts:Array<{requestId:string;professionalId:string;status:string}>; ledger:Array<{requestId:string;professionalId:string;delta:number;kind:'unlock'|'refund';createdAt:string}>; }
export interface PilotTransition {state:PilotWorkflow;result:string;}
export function matchPilotProfessionals(need:{category:string;governorate:string;city:string},profiles:PilotProfile[]):string[];
export function createPilotWorkflow(profiles:PilotProfile[]):PilotWorkflow;
export function submitPilotRequest(state:PilotWorkflow,input:PilotNeedInput,source:PilotSource,id:string,now:string):PilotTransition;
export function approvePilotRequest(state:PilotWorkflow,id:string,now:string):PilotTransition;
export function closePilotRequest(state:PilotWorkflow,id:string):PilotTransition;
export function withdrawPilotConsent(state:PilotWorkflow,id:string):PilotTransition;
export function readPilotContact(state:PilotWorkflow,id:string,professionalId:string,now:string):PilotContact|null;
export function unlockPilotRequest(state:PilotWorkflow,id:string,professionalId:string,now:string):PilotTransition;
export function reportPilotRequest(state:PilotWorkflow,id:string,professionalId:string,reason:string,now:string):PilotTransition;
export function decidePilotReport(state:PilotWorkflow,reportId:string,verified:boolean,reason:string,now:string):PilotTransition;
