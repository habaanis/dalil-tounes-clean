export type DiagnosticReason='configuration_missing'|'authentication_failed'|'permission_denied'|'resource_not_found'|'invalid_query'|'rate_limited'|'invalid_response'|'provider_error'|'ok'|'network_or_response_error';
export type ReadinessReport={ok:true;readOnly:true;airtableDiagnostic:{baseMatches:boolean;airtableHttp:number|null;airtableReason:DiagnosticReason};transport:{database:'confirmed'|'unconfirmed';airtable:'confirmed'|'unconfirmed';resend:'not_tested';vaultMatch:'not_tested';workerInvocation:'not_tested'}};
export type ReadinessResult={ok:true;report:ReadinessReport}|{ok:false;reason:'unavailable'|'denied'|'request_failed'|'invalid_response'};
export function readinessAvailable(site:string,now:number):boolean;
export function sanitizeReadiness(data:unknown):ReadinessReport|null;
export function runReadiness(p:{origin:string;now:()=>number;owner:string;verifyOwner:(owner:string)=>Promise<boolean>;invoke:()=>Promise<unknown>}):Promise<ReadinessResult>;
