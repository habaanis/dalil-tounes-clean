import { normalizeEmail } from './follow.mjs';
const markets=Object.freeze({
 'Dalil Tounes':{scope:'36f84b99-2c37-47d1-91ba-4c35cda8c1af',origin:'https://dalil-tounes.com',sender:'contact@dalil-tounes.com',transport:'brevo-api'},
 'Lienora France':{scope:'4e86d9c2-b44a-4d94-867e-e491c2f67a1a',origin:'https://lienora.fr',sender:'contact@lienora.fr',transport:'brevo-smtp-tls'}
});
export const followMarket=brand=>Object.hasOwn(markets,brand)?markets[brand]:null;
const translations={
 fr:{subject:'Confirmez votre abonnement e-mail',intro:'Vous avez demandé à suivre cet établissement. Votre code de vérification est :',limit:'Ce code est valable 15 minutes. Ne le communiquez à personne.',withdraw:'Pour annuler votre demande ou retirer votre accord, utilisez la page ci-dessous avec votre jeton privé :',ignore:'Si vous n’avez pas demandé ce code, ignorez-le ou annulez la demande. Aucune inscription sans confirmation.'},
 en:{subject:'Confirm your email subscription',intro:'You asked to follow this business. Your verification code is:',limit:'This code is valid for 15 minutes. Do not share it.',withdraw:'To cancel the request or unsubscribe, open the page below and enter your private token:',ignore:'If you did not request the code, ignore it or cancel the request. No subscription without confirmation.'},
 ar:{subject:'تأكيد اشتراكك عبر البريد الإلكتروني',intro:'لقد طلبت متابعة هذا النشاط. رمز التحقق الخاص بك:',limit:'هذا الرمز صالح لمدة 15 دقيقة. لا تشاركه.',withdraw:'لإلغاء الطلب أو سحب موافقتك، افتح الصفحة أدناه وأدخل رمز الإلغاء الخاص بك:',ignore:'إذا لم تطلب هذا الرمز، فتجاهله أو ألغ الطلب. لن يتم تفعيل الاشتراك دون تأكيد.'}
};
// Only fixed sender, one recipient, fixed text, fixed management URL. No campaign content.
export function verificationMessage({brand,scope,destination,locale,code,withdrawalToken}){
 const m=followMarket(brand),t=Object.hasOwn(translations,locale)?translations[locale]:null;
 if(!m||m.scope!==scope||!t||typeof code!=='string'||!/^\d{6}$/.test(code)||typeof withdrawalToken!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(withdrawalToken)||normalizeEmail(destination)!==destination)throw Error('invalid-verification');
 const url=m.origin+'/suivre/desabonnement/?lang='+locale;
 return Object.freeze({brand,from:m.sender,to:destination,subject:t.subject+' — Aux Saveurs d’Anis',textContent:['Aux Saveurs d’Anis — '+t.intro,code,t.limit,t.withdraw,url,withdrawalToken,t.ignore].join('\n\n'),tracking:false});
}
// Do not introduce a second provider runtime: inject the reviewed, existing OTP transport.
// A real connection must be explicitly released after OTP convergence; mocks are not proof.
export function createVerificationDelivery({brand,transport,allowPilotAddress,readRelease,sendFixedMessage}){
 const m=followMarket(brand);
 if(!m||transport!==m.transport||typeof allowPilotAddress!=='function'||typeof readRelease!=='function'||typeof sendFixedMessage!=='function')throw Error('invalid-transport');
 async function ready(){
  try{const r=await readRelease({brand,transport});return r?.enabled===true&&r?.otpConverged===true&&r?.senderVerified===true&&r?.freeQuotaAvailable===true&&r?.withdrawalPageVerified===true&&r?.transportVerified===true;}catch{return false;}
 }
 async function deliverCode(input){
  try{if(!await ready()||await allowPilotAddress({brand,scope:input.scope,destination:input.destination})!==true)return false;
   const message=verificationMessage({brand,...input});
   // No retry after an ambiguous response, no provider errors returned to browser.
   const result=await sendFixedMessage(message,Object.freeze({scope:input.scope,destination:input.destination,locale:input.locale,code:input.code,withdrawalToken:input.withdrawalToken}));
   return result?.status==='provider-accepted';
  }catch{return false;}
 }
 return Object.freeze({ready,deliverCode});
}
