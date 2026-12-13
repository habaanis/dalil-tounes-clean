// Strict aggregate response; never treat an unavailable source as zero or a request as a sale.
const brands=['Dalil Tounes','Lienora France'];
const fields=['status','brand','scopeId','windowDays','quotes','orders','completedOrders'];
export function validateOrderResults(value,{brand,scopeId}){
 if(!brands.includes(brand)||typeof scopeId!=='string'||!scopeId||!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==fields.length||fields.some(k=>!Object.hasOwn(value,k))||value.status!=='ready'||value.brand!==brand||value.scopeId!==scopeId||value.windowDays!==30||!['quotes','orders','completedOrders'].every(k=>Number.isSafeInteger(value[k])&&value[k]>=0)||value.completedOrders>value.orders)throw Error('unconfirmed-order-results');
 return {quotes:value.quotes,orders:value.orders,completedOrders:value.completedOrders};
}
export async function readOrderResults({brand,scopeId,command}){
 if(typeof command!=='function')throw Error('unavailable');
 return validateOrderResults(await command({operation:'read',scopeId}),{brand,scopeId});
}

// Hosted aggregate-only client; no keys beyond the existing authenticated Supabase session.
const hostedResultsFunctions={'Dalil Tounes':'dalil-business-communications-results','Lienora France':'lienora-business-communications-results'};
const hostedResultsUuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
export function createHostedOrderResultsCommand({brand,scopeId,ownerId,getClient,enabled=false}){
 if(!Object.hasOwn(hostedResultsFunctions,brand)||!hostedResultsUuid(scopeId)||!hostedResultsUuid(ownerId)||typeof getClient!=='function')throw Error('invalid-context');
 return async request=>{
  if(enabled!==true||!request||typeof request!=='object'||Array.isArray(request)||Object.keys(request).length!==2||request.operation!=='read'||request.scopeId!==scopeId)throw Error('unavailable');
  const c=await getClient(),s=await c.auth.getSession(),token=s.data?.session?.access_token;
  if(s.error||typeof token!=='string'||token.length>10000||!/^[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+$/.test(token))throw Error('unauthorized');
  const u=await c.auth.getUser(token);
  if(u.error||u.data?.user?.id!==ownerId||u.data.user.is_anonymous!==false||u.data.user.role!=='authenticated')throw Error('unauthorized');
  const r=await c.functions.invoke(hostedResultsFunctions[brand],{body:request,headers:{Authorization:'Bearer '+token}});
  if(r.error||!r.data||Object.keys(r.data).length!==1||!Object.hasOwn(r.data,'data'))throw Error('unavailable');
  validateOrderResults(r.data.data,{brand,scopeId});
  return r.data.data;
 };
}
