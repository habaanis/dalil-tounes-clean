import {useEffect,useRef,useState} from 'react';
import type {Page} from './hostedTransport.mjs';
type Loader<T>=(after:string|null,signal:AbortSignal)=>Promise<Page<T>>;
type State<T>={loader:Loader<T>;items:T[];next:string|null};
// Cursor belongs to a specific loader (identity/card/revision). Stale responses are discarded.
export function usePagedChoices<T extends {id:string}>(loader:Loader<T>|null){
 const [state,setState]=useState<State<T>|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const running=useRef<AbortController|null>(null);
 useEffect(()=>{
  const c=new AbortController();running.current?.abort();running.current=c;setState(null);setBusy(Boolean(loader));setError(false);
  if(loader)void loader(null,c.signal).then(p=>{if(!c.signal.aborted)setState({loader,...p});}).catch(()=>{if(!c.signal.aborted)setError(true);}).finally(()=>{if(running.current===c){running.current=null;setBusy(false);}});
  else running.current=null;
  return()=>{c.abort();running.current?.abort();running.current=null;};
 },[loader]);
 const current=state?.loader===loader?state:null;
 const more=()=>{if(!current||!current.next||!loader||running.current)return;const c=new AbortController();running.current=c;setBusy(true);setError(false);
  void loader(current.next,c.signal).then(p=>{if(!c.signal.aborted)setState(old=>{if(!old||old.loader!==loader)return old;const seen=new Set(old.items.map(x=>x.id));return {loader,items:[...old.items,...p.items.filter(x=>!seen.has(x.id))],next:p.next};});}).catch(()=>{if(!c.signal.aborted)setError(true);}).finally(()=>{if(running.current===c){running.current=null;setBusy(false);}});
 };
 return {items:current?.items??null,next:current?.next??null,busy,error,more};
}
