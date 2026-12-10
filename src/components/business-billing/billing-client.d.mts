import type {Client} from './connected-recipe.mjs';
export function createBillingClient(options:{scopeId:string;request:(body:unknown)=>Promise<Response>;includeHistory?:boolean}):Client;
