// Private deployment candidate. Only fixed, parameterized statements on two distinct role-bound pools.
const brands={'Dalil Tounes':{prefix:'dalil',scopeType:'text'},'Lienora France':{prefix:'lienora',scopeType:'uuid'}};
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const text=v=>typeof v==='string'&&v.length<=65536&&!v.includes('\0');
const valid=(type,v)=>type==='uuid'?uuid(v):type==='integer'?Number.isSafeInteger(v):type==='boolean'?typeof v==='boolean':text(v);
export function createPilotSqlQueries({brand,scopeId,database,servicePool,registrarPool,hostedRegistration=false}){
 if(!Object.hasOwn(brands,brand)||!uuid(scopeId)||typeof database!=='string'||!database||!servicePool||!registrarPool||servicePool===registrarPool||typeof servicePool.connect!=='function'||typeof registrarPool.connect!=='function')throw Error('invalid-context');
 const {prefix,scopeType:S}=brands[brand],U='uuid',T='text',B='boolean',I='integer';
 const service={
  take_request_slot:[[T],null],pilot_campaign_find:[[S,T],0],
  pilot_campaign_list:[[S,U,U],0],pilot_campaign_change:[[S,U,U,T,T,T,T],0],
  read_campaign_publication:[[S,U],0],record_published_campaign_redirect:[[T,S,U,T,'jsonb'],1],
  read_boutique_results:[[S,U,U],0],pilot_due_reminders:[[S,I],0],
  claim_daily_reminder:[[S,U,U],0],pilot_begin_reminder:[[U,S,U,U,U,T,T,T],1],
  ack_daily_reminder:[[U,T],null],read_reminder_device:[[S,U,U,U],0],
  pilot_session_active:[[S,U,U],0],pilot_manual_base:[[S,U,U,U],0],pilot_manual_snapshot:[[S,U,U,U,T,T,T],0],pilot_manual_challenge:[[S,U],0],pilot_withdraw_descriptor:[[S,T],0],pilot_withdraw_consent:[[S,T],0]
 };
 if(hostedRegistration===true)Object.assign(service,{issue_reminder_registration_proof:[[S,U,U,T,T,T,B,T],0],confirm_reminder_registration:[[S,U,U,T,T,T,B,U],0],hosted_reminder_optin_status:[[S,U,U,T,T,T],0]});
 const registrar=hostedRegistration===true?{consume_reminder_registration_proof:[[S,U],0]}:{set_reminder_optin:[[S,U,U,T,T,T,B,T],0],reminder_optin_status:[[S,U,U,T,T,T],0]};
 const make=(pool,role,operations)=>async(name,args)=>{
  if(!Object.hasOwn(operations,name)||!Array.isArray(args))throw Error('operation-denied');
  const [signature,index]=operations[name];
  if(args.length!==signature.length||args.some((v,i)=>!valid(signature[i],v))||index!==null&&args[index]!==scopeId)throw Error('invalid-arguments');
  // No value from a caller is interpolated in SQL; names and types come only from the fixed map.
  const statement='select '+prefix+'_communications_internal.'+name+'('+signature.map((t,i)=>'$'+(i+1)+'::'+t).join(',')+') as value';
  const connection=await pool.connect();let destroy=false;
  try{
   await connection.query('begin');
   const identity=await connection.query('select current_user::text as role, current_database() as database');
   if(identity?.rows?.length!==1||identity.rows[0].role!==role||identity.rows[0].database!==database)throw Error('wrong-connection');
   await connection.query("set local statement_timeout = '5000ms'");
   const result=await connection.query(statement,args);
   if(result?.rows?.length!==1||!Object.hasOwn(result.rows[0],'value'))throw Error('unconfirmed');
   await connection.query('commit');
   return result.rows[0].value;
  }catch{
   try{await connection.query('rollback');}catch{destroy=true;}
   throw Error('private-query-unavailable');
  }finally{connection.release(destroy);}
 };
 const queryService=make(servicePool,'service_role',service);
 const privateRegistrar=make(registrarPool,prefix+(hostedRegistration===true?'_hosted_reminder_registrar':'_reminder_registrar'),registrar);
 if(hostedRegistration!==true)return Object.freeze({queryService,queryRegistrar:privateRegistrar});
 const queryRegistrar=async(name,args)=>{
  if(!Array.isArray(args)||args[0]!==scopeId)throw Error('invalid-arguments');
  if(name==='reminder_optin_status')return queryService('hosted_reminder_optin_status',args);
  if(name!=='set_reminder_optin'||args.length!==8||args[7]!=='communications-reminders-v1')throw Error('operation-denied');
  const proof=await queryService('issue_reminder_registration_proof',args);
  if(!uuid(proof))return false;
  if(await privateRegistrar('consume_reminder_registration_proof',[scopeId,proof])!==true)return false;
  return await queryService('confirm_reminder_registration',[...args.slice(0,7),proof])===true;
 };
 return Object.freeze({queryService,queryRegistrar});
}
