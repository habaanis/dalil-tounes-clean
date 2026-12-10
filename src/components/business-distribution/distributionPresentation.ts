// No session cache: only a current, independently verified response may be published.
export type AccessRefresh = { request: (joinRunning?: boolean) => void; deny: () => void; dispose: () => void };
export function createAccessRefresh<T>({verify,publish,schedule,cancel}:{verify:()=>Promise<T>;publish:(value:T|null)=>void;schedule:(callback:()=>void)=>number;cancel:(handle:number)=>void}):AccessRefresh {
  let generation=0, queued:number|null=null, running=false, disposed=false;
  const clear=()=>{if(queued!==null){cancel(queued);queued=null;}};
  const deny=()=>{if(disposed)return;++generation;clear();running=false;publish(null);};
  const request=(joinRunning=false)=>{
    if(disposed||queued!==null||(joinRunning&&running))return;
    const current=++generation;
    running=false;
    publish(null);
    queued=schedule(()=>{
      if(disposed||current!==generation)return;
      queued=null;running=true;
      const finish=(value:T|null)=>{if(!disposed&&current===generation){running=false;publish(value);}};
      void Promise.resolve().then(()=>verify()).then(finish,()=>finish(null));
    });
  };
  const dispose=()=>{disposed=true;++generation;clear();running=false;};
  return {request,deny,dispose};
}

// Keep the full original description available. Shorten only the collapsed presentation.
export function productDescription(value:unknown,limit=120) {
  const full=typeof value==='string'?value.trim():'';
  const chars=Array.from(full);
  if(chars.length<=limit)return {full,short:full,expandable:false};
  let end=limit;
  for(let i=limit-1;i>=Math.floor(limit*0.6);i--){if(/\s/u.test(chars[i])){end=i;break;}}
  return {full,short:chars.slice(0,end).join('').trimEnd()+'…',expandable:true};
}
