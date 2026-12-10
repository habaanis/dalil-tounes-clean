import type {QuoteCommand} from './quote-register.mjs';
export type CreationJournal={run:<T>(fn:(entry:{read:()=>string|null;save:(id:string)=>void;clear:(id:string)=>void})=>T|Promise<T>)=>Promise<T>};
export function createBrowserCreationJournal(options:{market:'fr'|'tn';scopeId:string;ownerId:string;storage:Storage;locks:LockManager}):CreationJournal;
export function createRecoverableQuoteClient(options:{contactId:string;journal:CreationJournal;client:{list:(id:string)=>Promise<unknown>;command:(command:QuoteCommand)=>Promise<unknown>;creationStatus:(id:string)=>Promise<unknown>}}):{list:(id:string)=>Promise<unknown>;command:(command:QuoteCommand)=>Promise<unknown>};
