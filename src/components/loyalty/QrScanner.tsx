import {useEffect,useRef,useState} from 'react';
import {parseQR} from './protocol.mjs';

type Language='fr'|'ar'|'en';
type Detector={detect(source:HTMLVideoElement):Promise<{rawValue:string}[]>};
type DetectorClass={new(options:{formats:string[]}):Detector;getSupportedFormats?:()=>Promise<string[]>};
const words={fr:{start:'Scanner un QR',stop:'Arrêter la caméra',error:'Scanner indisponible. Collez le code à la place.'},ar:{start:'مسح رمز QR',stop:'إيقاف الكاميرا',error:'الماسح غير متاح. ألصق الرمز بدلاً من ذلك.'},en:{start:'Scan QR',stop:'Stop camera',error:'Scanner unavailable. Paste the code instead.'}};
export default function QrScanner({language,onCode}:{language:Language;onCode:(value:string)=>void}){
 const [active,setActive]=useState(false),[error,setError]=useState(false);
 const video=useRef<HTMLVideoElement>(null),onCodeRef=useRef(onCode);
 useEffect(()=>{onCodeRef.current=onCode;},[onCode]);
 useEffect(()=>{
  if(!active)return;
  let ended=false,stream:MediaStream|null=null,frame=0;
  function stop(){ended=true;cancelAnimationFrame(frame);stream?.getTracks().forEach(t=>t.stop());if(video.current)video.current.srcObject=null;}
  function hide(){if(document.visibilityState!=='visible'){stop();setActive(false);}}
  document.addEventListener('visibilitychange',hide);
  async function start(){
   try{
    const C=(window as Window&{BarcodeDetector?:DetectorClass}).BarcodeDetector;
    if(!window.isSecureContext||!C||!navigator.mediaDevices?.getUserMedia)throw Error('Unavailable');
    if(C.getSupportedFormats&&!(await C.getSupportedFormats()).includes('qr_code'))throw Error('Unavailable');
    if(ended)return;
    const detector=new C({formats:['qr_code']});
    const acquired=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
    if(ended){acquired.getTracks().forEach(t=>t.stop());return;}
    stream=acquired;const v=video.current;if(!v)throw Error('Unavailable');v.srcObject=stream;await v.play();
    async function scan(){
     if(ended)return;
     try{if(v&&v.readyState>=2){const results=await detector.detect(v);if(ended)return;const code=results.find(r=>parseQR(r.rawValue));if(code){stop();setActive(false);onCodeRef.current(code.rawValue);return;}}}catch{if(!ended){stop();setError(true);setActive(false);}return;}
     if(!ended)frame=requestAnimationFrame(()=>void scan());
    }
    frame=requestAnimationFrame(()=>void scan());
   }catch{if(!ended){stop();setError(true);setActive(false);}}
  }
  void start();return()=>{document.removeEventListener('visibilitychange',hide);stop();};
 },[active]);
 const w=words[language];return <div className="space-y-2"><button className="min-h-11 rounded-xl border border-[#dfcda8] bg-white px-3 py-2" type="button" onClick={()=>{setError(false);setActive(x=>!x);}}>{active?w.stop:w.start}</button>{active&&<video ref={video} className="max-h-64 w-full rounded-xl" autoPlay muted playsInline/>}{error&&<p role="status">{w.error}</p>}</div>;
}
