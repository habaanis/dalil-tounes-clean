// Disposable TN only; no hosted generator. Exact native first pilot and reviewed legacy changes.
import {readFileSync} from 'node:fs';
import {buildPilotReview,fixtureScope} from '../recette-lot12/ci/build-pilot-review.mjs';
function buildExtension(original,fixtureScope,read,through){
 const levels=['bilateral','fulfillment','reconciliation','agency','outlet','referral'];
 const end=levels.indexOf(through);if(end<0)throw Error('unknown fixture stage');
 const once=(s,a,b)=>{if(s.split(a).length!==2)throw Error('unexpected anchor '+a.slice(0,120));return s.replace(a,()=>b);};
 const definition=name=>{
  const start='CREATE FUNCTION distribution_private.'+name+'(';
  const from=original.indexOf(start),to=original.indexOf('END $$;',from);
  if(from<0||to<0)throw Error('missing exact native routine '+name);
  return original.slice(from,to+'END $$;'.length).replace('CREATE FUNCTION','CREATE OR REPLACE FUNCTION');
 };
 let core=read('bilateral_core_tn.sql');
 for(const name of ['trade_read','deposit_read']){
  core+='\n'+once(definition(name),'WHERE x.id=p_link FOR SHARE;', 'WHERE x.id=p_link AND NOT EXISTS(SELECT 1 FROM distribution_private.bilateral_pilot bp WHERE bp.link_id=x.id) FOR SHARE;')+'\n';
 }
 core+='\n'+once(definition('trade_list'),'WHERE distribution_private.trade_side(l,p_scope,u) IS NOT NULL','WHERE NOT EXISTS(SELECT 1 FROM distribution_private.bilateral_pilot bp WHERE bp.link_id=l.id) AND distribution_private.trade_side(l,p_scope,u) IS NOT NULL')+'\n';
 const scope="'"+fixtureScope+"'::text";
 core+='\n'+once(definition('pilot_admin_stage'),"WHERE p.scope_id<>"+scope+" OR p.owner_id<>p_owner OR p.enabled","WHERE (p.scope_id="+scope+" AND p.owner_id<>p_owner) OR p.enabled")+'\n';
 core+='\n'+once(definition('pilot_admin_open'),"IF (SELECT count(*) FROM distribution_private.pilots)<>1 THEN","IF (SELECT count(*) FROM distribution_private.pilots WHERE scope_id="+scope+")<>1 OR EXISTS(SELECT 1 FROM distribution_private.pilots WHERE enabled) THEN")+'\n';
 core+='\nREVOKE ALL ON FUNCTION distribution_private.pilot_admin_stage(uuid,uuid),distribution_private.pilot_admin_open(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;\n';
 return core+['bilateral_ui_tn.sql','bilateral_fulfillment_tn.sql','bilateral_reconciliation_tn.sql','agency_pilot_tn.sql','private_outlet_tn.sql','referral_pilot_tn.sql'].slice(0,end+1).map(read).join('\n');
}
export function buildAdvancedExtension(through='referral'){return buildExtension(buildPilotReview('tn',{rehearsal:true}),fixtureScope,name=>readFileSync(new URL('./sql/'+name,import.meta.url),'utf8'),through);}
