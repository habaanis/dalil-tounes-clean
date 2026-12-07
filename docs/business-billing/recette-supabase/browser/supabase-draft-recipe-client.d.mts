import type {DraftRecipeClient,Scope} from './draft-http-client.mjs';
export function createSupabaseDraftRecipeClient(input:{origin:string;getSession:()=>string|null|Promise<string|null>;scope:Scope;fetcher?:typeof fetch}):DraftRecipeClient & {newOperationId():string};
