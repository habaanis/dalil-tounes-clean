// PROPOSED private Deno transport, NOT an Edge Function entrypoint or deployed route.
// Same pinned Web Push provider as the existing Agenda worker.
// Pass the result as send to createPilotRuntime only after independent recipe and authorization.
import webpush from 'npm:web-push@3.6.7';
import {createReminderTransport} from './reminderTransport.mjs';
export function createHostedReminderTransport({brand,publicKey,privateKey,enabled=false}:{brand:'Dalil Tounes'|'Lienora France';publicKey?:string;privateKey?:string;enabled?:boolean}){
 return createReminderTransport({brand,provider:webpush,publicKey,privateKey,enabled});
}
