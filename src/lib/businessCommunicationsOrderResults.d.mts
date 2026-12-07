import type {CommunicationsBrand} from './businessCommunicationsContacts.mjs';
export type OrderResults={quotes:number;orders:number;completedOrders:number};
export type OrderResultsCommand=(request:{operation:'read';scopeId:string})=>Promise<unknown>;
export function validateOrderResults(value:unknown,context:{brand:CommunicationsBrand;scopeId:string}):OrderResults;
export function readOrderResults(input:{brand:CommunicationsBrand;scopeId:string;command:OrderResultsCommand}):Promise<OrderResults>;
