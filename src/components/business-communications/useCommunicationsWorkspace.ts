import { useEffect, useRef, useState } from 'react';
import {emptyWorkspace,applyWorkspaceCommand,workspaceDay,type Command} from '../../lib/businessCommunicationsWorkspace.mjs';
import {restoredWorkspace,persistWorkspaceCommand,confirmPersistedCommand,type PersistenceStore,type PersistenceSnapshot} from '../../lib/businessCommunicationsPersistentWorkspace.mjs';
import type {CommunicationsBrand,CommunicationsContact} from '../../lib/businessCommunicationsContacts.mjs';
type LoadStore=()=>Promise<PersistenceStore>;
type Status='loading'|'ready'|'saving'|'error';
export function useCommunicationsWorkspace({brand,scope,contacts,loadPersistence}:{brand:CommunicationsBrand;scope:string;contacts:CommunicationsContact[];loadPersistence?:LoadStore}){
 const [temporary,setTemporary]=useState(()=>emptyWorkspace(scope));
 const [status,setStatus]=useState<Status>(loadPersistence?'loading':'ready');
 const [snapshot,setSnapshot]=useState<PersistenceSnapshot|null>(null);
 const [revision,setRevision]=useState(0);
 const ref=useRef<{generation:number;busy:boolean;store:PersistenceStore|null;snapshot:PersistenceSnapshot|null}>({generation:0,busy:false,store:null,snapshot:null});
 useEffect(()=>{
  const current=ref.current,n=++current.generation;current.store=null;current.snapshot=null;current.busy=false;setSnapshot(null);
  if(!loadPersistence){setStatus('ready');return;}
  current.busy=true;setStatus('loading');
  void (async()=>{try{
   const store=await loadPersistence();const data=await store.load();
   if(current.generation!==n)return;
   current.store=store;current.snapshot=data;setSnapshot(data);setStatus('ready');
  }catch{if(current.generation===n)setStatus('error');}
  finally{if(current.generation===n)current.busy=false;}})();
  return()=>{current.generation++;current.store=null;current.snapshot=null;current.busy=false;};
 },[scope,loadPersistence,revision]);
 const run=async(command:Command)=>{
  const instant=new Date().toISOString();
  if(!loadPersistence){try{const next=applyWorkspaceCommand(temporary,{scope,contacts,today:workspaceDay(brand,instant),instant,command});setTemporary(next);return true;}catch{return false;}}
  const current=ref.current;
  if(current.busy||!current.store||!current.snapshot||status!=='ready')return false;
  const n=current.generation,store=current.store,previous=current.snapshot;current.busy=true;setStatus('saving');
  try{
   await persistWorkspaceCommand({store,snapshot:previous,scope,contacts,brand,instant,command});
   if(current.generation!==n)return false;
   const fresh=await store.load();
   if(current.generation!==n)return false;
   confirmPersistedCommand({previous,fresh,scope,contacts,brand,instant,command});
   current.snapshot=fresh;setSnapshot(fresh);setStatus('ready');return true;
  }catch{
   if(current.generation===n){current.snapshot=null;current.store=null;setSnapshot(null);setStatus('error');}
   return false;
  }finally{if(current.generation===n)current.busy=false;}
 };
 return {state:loadPersistence?(snapshot?restoredWorkspace(scope,snapshot):emptyWorkspace(scope)):temporary,
  status,persistent:Boolean(loadPersistence),run,reload:()=>{if(!ref.current.busy)setRevision(v=>v+1);},clearTemporary:()=>{if(!loadPersistence)setTemporary(emptyWorkspace(scope));}};
}
