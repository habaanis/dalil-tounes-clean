import type { SupabaseClient } from '@supabase/supabase-js';
import type { Contact } from '../pages/BusinessConnectPreview';
export type ConnectRequest = {id:string;name:string;company:string;phone:string;email:string;receivedAt:string};
export type BusinessConnectStore = {
  load():Promise<{available:boolean;writable:boolean;contacts:Contact[];incoming:ConnectRequest[]}>;
  save(contact:Contact,editing:boolean):Promise<void>;
  importContacts(contacts:Contact[]):Promise<void>;
  acceptRequest(id:string):Promise<void>;
  refuseRequest(id:string):Promise<void>;
  remove(id:string):Promise<void>;
};
export function createBusinessConnectStore(client:SupabaseClient,brand:'Dalil Tounes'|'Lienora France',ownerId:string,scopeId:string):BusinessConnectStore;
