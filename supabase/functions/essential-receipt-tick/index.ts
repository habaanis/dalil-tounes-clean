import {receiptRpc,receiptTick} from './essentialReceiptTick.ts';
const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')??'';
const enabled=Deno.env.get('DALIL_ESSENTIAL_RECEIPT_ENABLED')==='true';
Deno.serve(receiptTick({enabled,secret:Deno.env.get('DALIL_ESSENTIAL_RECEIPT_SECRET')??'',resendKey:Deno.env.get('RESEND_API_KEY')??'',service:receiptRpc(key)}));
