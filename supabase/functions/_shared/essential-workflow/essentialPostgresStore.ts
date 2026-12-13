import type { State, Event } from './essentialPublicationFlow.ts';
import type { EssentialStore, Lease } from './essentialWorker.ts';
export interface ServiceRpc {
 rpc(name:string,args:Record<string,unknown>):PromiseLike<{data:unknown,error:unknown}>;
}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const phases=new Set(['approved','airtable_draft','synced_draft','publish_requested','published_verified','notification_queued']);
export class EssentialPostgresStore implements EssentialStore {
 private readonly service:ServiceRpc;
 constructor(service:ServiceRpc){this.service=service;}
 private async call(name:string,args:Record<string,unknown>):Promise<unknown>{
  const {data,error}=await this.service.rpc(name,args);if(error)throw Error('essential_rpc_failed');return data;
 }
 async reserve(state:State):Promise<boolean>{
  if(state.phase!=='approved'||state.version!==0||!uuid.test(state.approval.requestId))throw Error('invalid_reservation');
  return this.boolean(await this.call('dalil_essential_reserve',{p_state:state}));
 }
 async claim(requestId:string):Promise<Lease|null>{
  if(!uuid.test(requestId))throw Error('invalid_request_id');
  const raw=await this.call('dalil_essential_claim',{p_request_id:requestId});if(raw===null)return null;
  if(!raw||typeof raw!=='object')throw Error('invalid_lease');
  const l=raw as Lease;
  if(typeof l.token!=='string'||!uuid.test(l.token)||!l.state||l.state.approval?.requestId!==requestId||!Number.isSafeInteger(l.state.version)||l.state.version<0||!phases.has(l.state.phase))throw Error('invalid_lease');
  return l;
 }
 async complete(lease:Lease,next:State,event:Event):Promise<boolean>{
  if(!uuid.test(lease.token)||next.approval.requestId!==lease.state.approval.requestId||next.version!==lease.state.version+1)throw Error('invalid_completion');
  return this.boolean(await this.call('dalil_essential_complete',{p_request_id:lease.state.approval.requestId,p_token:lease.token,p_version:lease.state.version,p_next:next,p_event:event}));
 }
 async claimedNotification(lease:Lease):Promise<unknown>{
  if(lease.state.phase!=='notification_queued')throw Error('not_dispatch_phase');
  return this.call('dalil_essential_claimed_notification',{p_request_id:lease.state.approval.requestId,p_token:lease.token});
 }
 private boolean(data:unknown):boolean{if(typeof data!=='boolean')throw Error('invalid_rpc_result');return data;}
}
