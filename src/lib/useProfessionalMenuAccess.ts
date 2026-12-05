import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';

type Status='checking'|'allowed'|'denied'|'error';
export function useProfessionalMenuAccess(active:boolean){
 const {user,loading}=useAuth();
 const uid=user?.id;
 const [attempt,setAttempt]=useState(0);
 const [result,setResult]=useState<{uid:string;attempt:number;status:Status}|null>(null);
 useEffect(()=>{
  let alive=true;
  setResult(null);
  if(!active||!uid||loading)return;
  void(async()=>{
   let status:Status='error';
   try{
    const {supabase}=await import('./supabaseClient');
    const {data:session,error:sessionError}=await supabase.auth.getUser();
    if(sessionError||!session?.user)throw Error('session');
    if(session.user.id!==uid)status='denied';
    else{
     const {data,error}=await supabase.from('professional_profile_access').select('entreprise_id').eq('user_id',uid).limit(1);
     if(error)throw error;
     status=Array.isArray(data)&&data.some(row=>typeof row.entreprise_id==='string'&&row.entreprise_id.length>0)?'allowed':'denied';
    }
   }catch{status='error';}
   if(alive)setResult({uid,attempt,status});
  })();
  return()=>{alive=false;};
 },[active,uid,loading,attempt]);
 const status:Status=!uid&&!loading?'denied':loading||!active||result?.uid!==uid||result?.attempt!==attempt?'checking':result.status;
 return {status,retry:()=>setAttempt(n=>n+1)};
}
