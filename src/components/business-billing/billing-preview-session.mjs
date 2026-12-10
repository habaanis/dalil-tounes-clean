// A local, non-fiscal pilot preview. Uses the existing lot 3/4 engines unchanged.
import {calculateQuoteLines,amountMinor} from './billing-draft.mjs';
import {createLocalQuoteBook} from './quote-lifecycle.mjs';
import {createBillingSourceReader,prepareDemoQuote} from './business-billing-sources.mjs';
import {planDraftDocuments} from './invoice-plans.mjs';

export const previewAllowed = (options) => Boolean(options && options.flag==='true' && options.existingOwnerVerified===true && options.individualAccount===true && options.correctPilot===true && options.allowedMarket===true);
export function createPreviewSession(brand,clock=()=>Date.now()){
  if(brand!=='fr'&&brand!=='tn') throw Error('Unsupported market');
  const currency=brand==='fr'?'EUR':'TND';
  const scope=Object.freeze({brand,ownerId:`DEMO-owner-${brand}`,profileId:`DEMO-profile-${brand}`});
  const book=createLocalQuoteBook();
  const contacts=Object.freeze([{id:`DEMO-client-1-${brand}`,name:'Client 01',company:''},{id:`DEMO-client-2-${brand}`,name:'Client 02',company:''}].map(Object.freeze));
  const requestId=`DEMO-request-${brand}`;
  const reader=createBillingSourceReader({scope,verifyAccess:async s=>({...s,authenticated:true,anonymous:false,billingPilotEnabled:true}),loadContacts:async()=>({available:true,writable:true,contacts}),loadCurrentRequests:async()=>({profileId:scope.profileId,archived:false,hasMore:false,orders:[{id:requestId,kind:'quote',status:'received',product_title:'EX-01',quantity:30,currency}]})});
  const owns=id=>book.read(scope,id);
  return Object.freeze({currency,requestId,contacts,calculate:(lines,discount)=>calculateQuoteLines(lines,discount,currency),
    async create({contactId,fromRequest,confirmed,lines,discountPercent}){
      const now=clock();
      const sourceRequestId=fromRequest?requestId:null;
      if(fromRequest&&lines[0]?.quantity!=='30')throw Error('Request quantity must be confirmed before preparation');
      return prepareDemoQuote({reader,book,selection:{requestId:sourceRequestId,contactId,confirmed},fields:{title:fromRequest?'EX-01':'EX-02',expiresAt:now+7*86400000,lines,discountPercent},now});
    },
    edit(id,lines,discountPercent){const q=owns(id);return book.edit(scope,id,q.revision,{title:q.title,contactId:q.contactId,expiresAt:q.expiresAt,lines,discountPercent},clock());},
    prepare(id){const q=owns(id);return book.prepare(scope,id,q.revision,clock());},
    respond(id,decision,confirmed){const q=owns(id);return book.mockResponse(scope,id,q.revision,{contactId:q.contactId,decision,mockConsent:confirmed},clock());},
    convert(id){const q=owns(id);return book.convert(scope,id,q.revision);},
    plan(id,deposit){const q=owns(id);if(q.status!=='converted')throw Error('Convert first');const {draft}=book.convert(scope,id,q.revision);const minor=amountMinor(deposit,currency);return planDraftDocuments(scope,draft,minor?[{id:'DEMO-PART-1',netMinor:minor}]:[]);},
    history(contactId){return book.history(scope,contactId);}
  });
}
