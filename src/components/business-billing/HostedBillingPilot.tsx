import * as React from 'react';
import './businessBillingPreview.css';
import PersistentQuotePanel from './PersistentQuotePanel';
import {createPilotConnection,type PilotConnection} from './pilot-connection.mjs';
type Locale='fr'|'en'|'ar';
type Props={brand:'fr'|'tn';locale?:Locale;profileId:string;ownerId:string;contactId?:string;enabled:boolean;getClient:()=>unknown};
const copy={fr:{title:'Mes devis — pilote privé',open:'Ouvrir',closed:'Pilote indisponible',loading:'Vérification des droits…',notice:'Recette privée, données fictives uniquement. Aucun envoi ni facture fiscale.'},en:{title:'My quotes — private pilot',open:'Open',closed:'Pilot unavailable',loading:'Verifying access…',notice:'Private test, fictional data only. No sending or fiscal invoice.'},ar:{title:'عروض الأسعار — اختبار خاص',open:'فتح',closed:'الاختبار غير متاح',loading:'التحقق من الصلاحيات…',notice:'اختبار خاص ببيانات وهمية فقط. لا إرسال ولا فاتورة ضريبية.'}} as const;
// Candidate, never enabled by default. Existing parent must retain its per-market guards.
export default class HostedBillingPilot extends React.Component<Props,{state:'idle'|'loading'|'closed'|'ready';connection:PilotConnection|null}>{
 state:{state:'idle'|'loading'|'closed'|'ready';connection:PilotConnection|null}={state:'idle',connection:null};
 private alive=false;private port?:ReturnType<typeof createPilotConnection>;private started=false;
 componentDidMount(){this.alive=true;}
 componentDidUpdate(previous:Props){if(previous.ownerId!==this.props.ownerId||previous.profileId!==this.props.profileId||previous.brand!==this.props.brand||previous.contactId!==this.props.contactId||previous.enabled!==this.props.enabled){this.port?.close();}}
 componentWillUnmount(){this.alive=false;this.port?.close();}
 private open=async()=>{if(!this.alive||this.started||!this.props.enabled)return;this.started=true;this.setState({state:'loading',connection:null});const p=this.props;
  const port=createPilotConnection({market:p.brand,profileId:p.profileId,ownerId:p.ownerId,contactId:p.contactId,host:window.location.hostname,enabled:p.enabled,getClient:p.getClient,onClosed:()=>{if(this.alive)this.setState({state:'closed',connection:null});}});this.port=port;
  const connection=await port.open();if(!this.alive||this.port!==port){port.close();return;}this.setState(s=>s.state==='closed'?s:{state:connection?'ready':'closed',connection});};
 render(){const t=copy[this.props.locale??'fr'];const s=this.state;if(!this.props.enabled)return null;return <section className="bb-preview" dir={this.props.locale==='ar'?'rtl':'ltr'}><p className="bb-preview-notice">{t.notice}</p>{s.state==='idle'&&<button type="button" className="bb-preview-toggle" onClick={()=>void this.open()}><strong>{t.title}</strong><small>{t.open}</small></button>}{s.state==='loading'&&<p role="status">{t.loading}</p>}{s.state==='closed'&&<p role="status">{t.closed}</p>}{s.state==='ready'&&s.connection&&<PersistentQuotePanel key={s.connection.register.instanceKey} connection={s.connection} locale={this.props.locale}/>}</section>;}
}
