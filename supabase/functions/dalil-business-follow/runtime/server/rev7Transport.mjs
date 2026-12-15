import {followMarket,verificationMessage} from './verification.mjs';
import {createFollowBrevoApiDelivery} from './generated/followBrevoApi.mjs';
import {createFollowBrevoSmtpDelivery} from './generated/followBrevoSmtp.mjs';
// Rev7 transport and new follower payload are separate from existing contact OTP.
export function createRev7FollowTransport({brand,providerOptions}){
 const m=followMarket(brand);if(!m)throw Error('unknown-brand');
 const provider=brand==='Dalil Tounes'?createFollowBrevoApiDelivery({...providerOptions,brand,sender:m.sender}):createFollowBrevoSmtpDelivery(providerOptions);
 return Object.freeze({transport:m.transport,ready:provider.ready===true&&provider.mode==='pilot',async sendFixedMessage(message,input){
  try{const expected=verificationMessage({brand,...input});if(JSON.stringify(expected)!==JSON.stringify(message)||provider.mode!=='pilot'||provider.ready!==true)return {status:'not-sent'};
   return await provider.send(input);
  }catch{return {status:'not-sent'};}
 }});
}
