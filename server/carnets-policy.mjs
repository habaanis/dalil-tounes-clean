export function validId(value,prefix){return typeof value==="string"&&value.length<=255&&new RegExp("^"+prefix+"[A-Za-z0-9_]+$").test(value)}

export function isUuid(v){return typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)}

export function stripeSessionMatches(s,o,live){
  const items=s?.line_items?.data;
  const pi=typeof s?.payment_intent==="string"?s.payment_intent:s?.payment_intent?.id;
  return !!(o&&o.method==="stripe"&&s&&s.livemode===live&&validId(s.id,"cs_")&&(!o.stripe_session_id||o.stripe_session_id===s.id)
    &&s.client_reference_id===o.id&&s.metadata?.dalil_booklet_order_id===o.id&&s.metadata?.dalil_booklet_slug===o.slug
    &&s.mode==="payment"&&s.status==="complete"&&s.payment_status==="paid"&&s.currency===o.currency&&s.amount_total===o.amount
    &&Array.isArray(items)&&items.length===1&&s.line_items?.has_more!==true&&items[0].quantity===1&&items[0].price?.id===o.stripe_price_id
    &&validId(pi,"pi_"));
}

export function stripePriceMatches(p,o,live){
 return !!(p&&o&&p.id===o.stripe_price_id&&p.active===true&&p.livemode===live&&p.type==="one_time"&&p.recurring===null&&p.currency===o.currency&&p.unit_amount===o.amount);
}

export function saleEnvironmentAllowed(env){
 if(env.TRAVEL_BOOKLETS_BACKEND_ENABLED!=="true"||env.TRAVEL_BOOKLETS_SALES_ENABLED!=="true")return false;
 if(env.VERCEL_ENV==="production")return env.TRAVEL_BOOKLETS_LIVE_APPROVED==="true"&&env.TRAVEL_BOOKLETS_TAX_CONFIRMED==="true";
 return env.TRAVEL_BOOKLETS_PREVIEW_TEST_ENABLED==="true"&&env.TRAVEL_BOOKLETS_STRIPE_MODE==="test";
}

export function safeAssetPath(path,format){return typeof path==="string"&&path.length<=220&&/^[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+\.(html|pdf)$/.test(path)&&!path.includes("..")&&path.endsWith("."+format)}

export function readableOrder(order,userId){return !!(order&&order.user_id===userId&&order.status==="paid"&&order.purchased_edition&&order.paid_at&&order.updates_until)}

export function receiptMime(bytes){
  if(bytes.length<8)return null;
  const startsWith=(signature)=>signature.every((byte,index)=>bytes[index]===byte);
  if(startsWith([0xff,0xd8,0xff]))return 'image/jpeg';
  if(startsWith([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]))return 'image/png';
  if(startsWith([0x25,0x50,0x44,0x46,0x2d]))return 'application/pdf';
  return null;
}
