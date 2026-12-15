import assert from 'node:assert/strict';
import { EMAIL_OTP_POLICY, createEmailOtpCode, digestEmailOtp, sameEmailOtpDigest } from '../docs/business-communications/recette-autorisations/server/emailOtpCore.mjs';
import { createRecipientEmailIntake } from '../docs/business-communications/recette-autorisations/server/recipientEmailIntake.mjs';
const brand='Dalil Tounes',scope='36f84b99-2c37-47d1-91ba-4c35cda8c1af',id='a3928721-5927-4a2d-b1ef-d941a51388d5';
const secret=Buffer.alloc(32,71),code='004271';
let started=null,delivered=null;
assert.deepEqual(EMAIL_OTP_POLICY,{digits:6,expiresMinutes:15,maxAttempts:5,singleUse:true});
for(let i=0;i<256;i++)assert.match(createEmailOtpCode(),/^\d{6}$/);
const expected=digestEmailOtp({secret,purpose:'communications-consent',brand,scope,channel:'email',challengeRef:id,code});
assert.notEqual(expected,digestEmailOtp({secret,purpose:'business-follow',brand,scope,channel:'email',destinationKey:'a'.repeat(64),challengeRef:id,code}));
assert.notEqual(expected,digestEmailOtp({secret,purpose:'communications-consent',brand:'Lienora France',scope,challengeRef:id,code}));
assert.equal(sameEmailOtpDigest(expected,expected),true);
assert.equal(sameEmailOtpDigest(expected,'malformed'),false);
const intake=createRecipientEmailIntake({brand,scopeId:scope,secret,noticeVersion:'communications-marketing-v1',enabled:true,
 repository:{findContact:async()=>({brand,scopeId:scope,id:'d9335cbd-8424-4f4e-9ef7-18b299b80b1e',email:'pilot@example.test',businessName:'Pilote fictif'}),start:async input=>{started=input;return true;},findChallenge:async()=>null,confirm:async()=>false,verifyCode:async()=>false,confirmCode:async()=>false},
 verifyInitiation:async()=>true,allowRequest:async()=>true,
 delivery:{mode:'pilot',ready:true,send:async input=>{delivered=input;return {status:'provider-accepted'};}}
});
const request=await intake.request({email:'pilot@example.test',invitation:'x'.repeat(32),language:'fr'},{});
assert.equal(request.status,'received');assert.ok(started&&delivered);
assert.equal(started.confirmHash,digestEmailOtp({secret,purpose:'communications-consent',brand,scope,channel:'email',challengeRef:started.challengeRef,code:delivered.confirmationCode}));
assert.equal(Object.hasOwn(started,'code'),false);assert.match(delivered.confirmationCode,/^\d{6}$/);
console.log('DALIL_EMAIL_OTP_SHARED_CORE=PASS assertions=269');
