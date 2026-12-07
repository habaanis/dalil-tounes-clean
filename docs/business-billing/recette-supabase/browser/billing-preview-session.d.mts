export type Brand='fr'|'tn';
export type PreviewLine={description:string;quantity:string;unitPrice:string};
export type PreviewQuote={id:string;contactId:string;revision:number;status:'draft'|'prepared'|'accepted'|'refused'|'converted';amounts:{subtotalMinor:number;discountMinor:number;netMinor:number}};
export type PreviewPlan={allocatedMinor:number;balanceMinor:number;netMinor:number};
export type PreviewSession={currency:'EUR'|'TND';requestId:string;contacts:readonly Readonly<{id:string;name:string;company:string}>[];calculate(lines:PreviewLine[],discount:string):{netMinor:number};create(fields:{contactId:string;fromRequest:boolean;confirmed:boolean;lines:PreviewLine[];discountPercent:string}):Promise<PreviewQuote>;edit(id:string,lines:PreviewLine[],discountPercent:string):PreviewQuote;prepare(id:string):PreviewQuote;respond(id:string,decision:'accepted'|'refused',confirmed:boolean):PreviewQuote;convert(id:string):{order:{id:string};draft:{netMinor:number;canIssue:false;canTransmit:false}};plan(id:string,deposit:string):PreviewPlan;history(contactId:string):PreviewQuote[]};
export function previewAllowed(options:{flag?:string;existingOwnerVerified?:boolean;individualAccount?:boolean;correctPilot?:boolean;allowedMarket?:boolean}):boolean;
export function createPreviewSession(brand:Brand,clock?:()=>number):PreviewSession;
