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
