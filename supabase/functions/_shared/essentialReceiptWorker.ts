// Server-only. No recipient is accepted from a request body or browser.
type ServiceRpc={rpc(name:string,args:Record<string,unknown>):PromiseLike<{data:unknown,error:unknown}>};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const email=/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
export type ReceiptResult='disabled'|'idle'|'accepted'|'review'|'unconfirmed';
export async function runReceiptStep(service:ServiceRpc,enabled:boolean,resendKey:string,fetcher:typeof fetch=fetch):Promise<ReceiptResult>{
 if(enabled!==true||!resendKey.trim())return 'disabled';
 try{
 const claim=await service.rpc('dalil_essential_claim_receipt',{});
 if(claim.error)return 'unconfirmed';if(claim.data===null)return 'idle';
 const c=claim.data as {id:string;token:string;recipient:string;language:string|null};
 if(!c||!uuid.test(c.id)||!uuid.test(c.token)||typeof c.recipient!=='string'||c.recipient.length>180||!email.test(c.recipient)||/[\x00-\x1f\x7f]/.test(c.recipient))return 'unconfirmed';
 const ar=c.language==='ar';
 const subject=ar?'تم استلام طلب تسجيلكم في دليل تونس':'Votre demande d’inscription a bien été enregistrée';
 const text=ar?`تم استلام طلب إدراج مؤسستكم في دليل تونس. طلبكم في انتظار التحقق والموافقة.\nمرجع الطلب: ${c.id}\nفريق دليل تونس`:`Bonjour,\nVotre demande d’inscription gratuite dans notre annuaire a bien été enregistrée. Elle est en attente de vérification et de validation par notre équipe.\nRéférence : ${c.id}\nL’équipe Dalil Tounes`;
 let providerId:string|null=null;
 try{const r=await fetcher('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${resendKey}`,'Content-Type':'application/json','Idempotency-Key':`dalil-essential/${c.id}/receipt/v1`},body:JSON.stringify({from:'Dalil Tounes <notifications@dalil-tounes.com>',to:[c.recipient],subject,text}),redirect:'error',signal:AbortSignal.timeout(10000)});
 if(r.ok){const b=await r.json();if(typeof b?.id==='string'&&b.id.trim()&&b.id.length<=180&&!/[\x00-\x1f\x7f]/.test(b.id))providerId=b.id;}}catch{/* Unknown external outcome must never be replayed. */}
 const done=await service.rpc('dalil_essential_finish_receipt',{p_id:c.id,p_token:c.token,p_provider_id:providerId});
 return !done.error&&done.data===true?(providerId?'accepted':'review'):'unconfirmed';
 }catch{return 'unconfirmed';}
}
