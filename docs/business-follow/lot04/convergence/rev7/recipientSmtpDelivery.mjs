// Lienora only. Implicit verified TLS, fixed Brevo relay, no API or plaintext fallback.
import {Buffer} from 'node:buffer';
import {randomUUID} from 'node:crypto';
import {recipientVerificationMessage} from './recipientVerificationMessage.mjs';
const brand='Lienora France',sender='contact@lienora.fr',hostname='smtp-relay.brevo.com',port=465;
const credential=v=>typeof v==='string'&&v.length>=16&&v.length<=512&&!/[\s\x00-\x1f\x7f]/.test(v);
const address=v=>typeof v==='string'&&v.trim()===v&&v.length<=254&&/^[a-z0-9.!#$%&'*+/=?^_\x60{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,63}$/.test(v)&&!v.includes('..')&&!v.startsWith('.')&&!v.split('@')[0].endsWith('.')&&v.split('@')[0].length<=64;
const b64=v=>Buffer.from(v,'utf8').toString('base64');
function mime(m){
 // Multipart text/HTML; encoded parts protect line endings, dots and UTF-8.
 const boundary='=_Lienora_'+randomUUID();
 const wrap=value=>b64(value.replace(/\r?\n/g,'\r\n')).match(/.{1,76}/g)||[];
 return ['From: Lienora France <'+sender+'>','To: <'+m.to[0].email+'>','Subject: =?UTF-8?B?'+b64(m.subject)+'?=','Date: '+new Date().toUTCString().replace('GMT','+0000'),'Message-ID: <'+randomUUID()+'@lienora.fr>','MIME-Version: 1.0','Content-Type: multipart/alternative; boundary="'+boundary+'"','',
  '--'+boundary,'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',...wrap(m.textContent),
  '--'+boundary,'Content-Type: text/html; charset=UTF-8','Content-Transfer-Encoding: base64','',...wrap(m.htmlContent),
  '--'+boundary+'--','.',''].join('\r\n');
}
export function createBrevoSmtpConsentDelivery({smtpKey,smtpLogin,mode='off',senderVerified=false,freeQuotaVerified=false,smtpAuthVerified=false,connectTls,timeoutMs=5000}={}){
 if(!['off','pilot'].includes(mode)||typeof connectTls!=='function'||!Number.isInteger(timeoutMs)||timeoutMs<100||timeoutMs>5000)throw Error('invalid-context');
 const ready=mode==='pilot'&&credential(smtpKey)&&smtpLogin==='b70c5a001@smtp-brevo.com'&&senderVerified===true&&freeQuotaVerified===true&&smtpAuthVerified===true;
 return Object.freeze({mode,ready,async send(input={}){
  if(!ready||!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['recipient','challengeRef','confirmationCode','withdrawalToken','language'].includes(k))||!address(input.recipient))return {status:'not-sent'};
  const message=recipientVerificationMessage({...input,brand,sender});if(!message)return {status:'not-sent'};
  let conn,expired=false,timer,accepted=false;
  const close=()=>{try{conn?.close();}catch{}};
  try{
   const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{expired=true;close();reject(Error('timeout'));},timeoutMs);});
   const run=async()=>{
    conn=await connectTls({hostname,port});if(expired){close();throw Error('timeout');}
    await conn.handshake();if(expired)throw Error('timeout');
    const enc=new TextEncoder(),dec=new TextDecoder(),buf=new Uint8Array(2048);let pending='',total=0;
    async function readReply(){
     let code=0;const lines=[];
     for(let i=0;i<64;i++){
      while(!pending.includes('\r\n')){
       if(expired)throw Error('timeout');const n=await conn.read(buf);if(!Number.isInteger(n)||n<=0||n>buf.length)throw Error('closed');
       total+=n;if(total>32768)throw Error('reply-limit');pending+=dec.decode(buf.subarray(0,n),{stream:true});
      }
      const end=pending.indexOf('\r\n'),line=pending.slice(0,end);pending=pending.slice(end+2);
      if(line.length>2048)throw Error('reply-limit');const m=/^([0-9]{3})([ -])(.*)$/.exec(line);if(!m||code!==0&&code!==Number(m[1]))throw Error('bad-reply');
      code=Number(m[1]);lines.push(m[3]);if(m[2]===' ')return {code,lines};
     }throw Error('reply-limit');
    }
    async function write(text){const bytes=enc.encode(text);let offset=0;while(offset<bytes.length){if(expired)throw Error('timeout');const n=await conn.write(bytes.subarray(offset));if(!Number.isInteger(n)||n<=0||n>bytes.length-offset)throw Error('write');offset+=n;}}
    async function command(line){await write(line+'\r\n');return readReply();}
    if((await readReply()).code!==220)return;
    const ehlo=await command('EHLO lienora.fr');if(ehlo.code!==250)return;
    const mechanisms=ehlo.lines.filter(l=>/^AUTH(?:[ =]|$)/i.test(l)).flatMap(l=>l.toUpperCase().split(/[ =]+/).slice(1));
    let auth;
    if(mechanisms.includes('PLAIN'))auth=await command('AUTH PLAIN '+b64('\0'+smtpLogin+'\0'+smtpKey));
    else if(mechanisms.includes('LOGIN')){auth=await command('AUTH LOGIN');if(auth.code!==334)return;auth=await command(b64(smtpLogin));if(auth.code!==334)return;auth=await command(b64(smtpKey));}
    else return;
    if(auth.code!==235)return;
    if((await command('MAIL FROM:<'+sender+'>')).code!==250)return;
    if((await command('RCPT TO:<'+message.to[0].email+'>')).code!==250)return;
    if((await command('DATA')).code!==354)return;
    await write(mime(message));const result=await readReply();accepted=result.code===250;
    // Only the final DATA acceptance counts; QUIT cannot undo acceptance.
    if(accepted){try{await command('QUIT');}catch{}}
   };
   await Promise.race([run(),timeout]);
  }catch{/* No retry, provider details, credential or token in logs or return values. */}
  finally{clearTimeout(timer);close();}
  return {status:accepted?'provider-accepted':'not-confirmed'};
 }});
}
