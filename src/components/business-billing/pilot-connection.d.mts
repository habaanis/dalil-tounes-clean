import type {FinanceClient} from './hosted-finance.mjs';
import type {CreationJournal} from './creation-recovery.mjs';
import type {QuoteRegister} from './quote-register.mjs';
import type {ConversionClient} from './conversion-register.mjs';
export type PilotConnection={register:QuoteRegister;contacts:readonly {id:string;name:string}[];conversion:ConversionClient;finance:FinanceClient};
export function createPilotConnection(options:{market:'fr'|'tn';profileId:string;ownerId:string;contactId?:string;host:string;enabled:boolean;getClient:()=>unknown;onClosed?:()=>void;journalFactory?:(options:{market:'fr'|'tn';scopeId:string;ownerId:string})=>CreationJournal}):{open:()=>Promise<PilotConnection|null>;close:()=>void};

export function billingPilotHostAllowed(market:unknown,host:unknown):boolean;
