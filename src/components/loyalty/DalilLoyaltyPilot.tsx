import {useCallback,useEffect,useRef,useState} from 'react';
import {useAuth} from '../../context/AuthContext';
import {ConnectedLoyalty} from './ConnectedLoyalty';

// The individual professional account, not the national PWA. UI gating is not authorization.
export const dalilLoyaltyPilotScopeId='36f84b99-2c37-47d1-91ba-4c35cda8c1af';
type Language='fr'|'ar'|'en';
const label={fr:'Ma fidélisation',ar:'برنامج الولاء',en:'My loyalty'};
export default function DalilLoyaltyPilot({scopeId,language,openOnMount=false}:{scopeId:string;language:Language;openOnMount?:boolean}){
 const {user,session,loading}=useAuth();
 const [open,setOpen]=useState(openOnMount);
 const sessionRef=useRef(session);
 useEffect(()=>{sessionRef.current=session;},[session]);
 const token=useCallback(async()=>sessionRef.current?.user.id===user?.id?sessionRef.current?.access_token:null,[user?.id]);
 if(import.meta.env.VITE_DALIL_LOYALTY_PILOT!=='true'||window.location.hostname!=='app.dalil-tounes.com'||loading||!user||!session||session.user.id!==user.id||scopeId!==dalilLoyaltyPilotScopeId)return null;
 return <section className="mt-3 space-y-3" dir={language==='ar'?'rtl':'ltr'}>
   <button type="button" className="min-h-11 w-full rounded-xl border border-[#c6ad79] bg-[#fbf1df] px-3 py-2 text-sm font-semibold text-[#62212a]" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?'−':'＋'} {label[language]}</button>
   {open&&<ConnectedLoyalty enabled ownerId={user.id} scopeId={scopeId} language={language} getAccessToken={token}/>}
 </section>;
}
