// Isolated candidate: trusted private SQL adapter, not an exposed browser RPC.
const brands=['Dalil Tounes','Lienora France'];
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const codeOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{12}$/.test(v);
export function createCampaignPublicationRepository({brand,queryPrivate}){
 if(!brands.includes(brand)||typeof queryPrivate!=='function')throw Error('invalid-context');
 const valid=i=>i&&i.brand===brand&&uuid(i.scopeId)&&uuid(i.ownerId);
 return Object.freeze({
  async readPublication(input){
   if(!valid(input))return null;
   const snapshot=await queryPrivate('read_campaign_publication',[input.scopeId,input.ownerId]);
   return snapshot?.eligible===true&&snapshot.profile?.brand===brand&&snapshot.profile.scopeId===input.scopeId&&snapshot.profile.published===true&&Array.isArray(snapshot.catalogue?.products)&&Array.isArray(snapshot.catalogue?.services)?snapshot:null;
  },
  async recordRedirect(input){
   if(!valid(input)||!codeOk(input.code)||typeof input.targetId!=='string'||input.publication?.profile?.brand!==brand||input.publication.profile.scopeId!==input.scopeId)return false;
   return await queryPrivate('record_published_campaign_redirect',[input.code,input.scopeId,input.ownerId,input.targetId,JSON.stringify(input.publication)])===true;
  }
 });
}
