import {BenefitClient} from '../components/loyalty/BenefitClient';
import {parseBenefitLink} from '../components/loyalty/benefitLinkProtocol.mjs';
import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {CustomerLoyalty} from '../components/loyalty/LoyaltyPanels';
import {createGatewayTransport,parseLink} from '../components/loyalty/hostedTransport.mjs';
import './private.css';

// This standalone document never mounts the application, analytics, AuthProvider or PWA registration.
const benefit=parseBenefitLink(location.hash);
const link=parseLink(location.hash);
const identity=benefit??link;
// Remove the fragment even if malformed. No persistent storage or automatic restoration.
if(location.hash)history.replaceState(null,'',location.pathname);
const allowed=import.meta.env.VITE_DALIL_LOYALTY_PILOT==='true'&&location.origin==='https://dalil-tounes.com'&&!location.search&&identity?.business==='36f84b99-2c37-47d1-91ba-4c35cda8c1af';
const transport=allowed&&identity?createGatewayTransport(identity.business):null;
function App(){
 const [language,setLanguage]=useState<'fr'|'ar'|'en'>('fr');
 const messages={fr:'Carte indisponible. Demandez un nouveau lien à votre commerçant.',ar:'البطاقة غير متاحة. اطلب رابطًا جديدًا من التاجر.',en:'Card unavailable. Ask your merchant for a new link.'};
 return <main dir={language==='ar'?'rtl':'ltr'}><header><strong>Dalil Tounes</strong><label>FR / العربية / EN <select aria-label="Langue" value={language} onChange={e=>setLanguage(e.target.value as 'fr'|'ar'|'en')}><option value="fr">Français</option><option value="ar">العربية</option><option value="en">English</option></select></label></header>{allowed&&benefit&&transport?<BenefitClient token={benefit.token} transport={transport} language={language}/>:allowed&&link&&transport?<CustomerLoyalty scopeId={link.business} token={link.token} transport={transport} language={language}/>:<p role="status">{messages[language]}</p>}</main>;
}
const root=document.getElementById('root');if(!root)throw Error('Missing root');createRoot(root).render(<App/>);
