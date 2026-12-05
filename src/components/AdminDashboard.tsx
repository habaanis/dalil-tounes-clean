import { Link } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { useVerifiedAdmin } from '../lib/useVerifiedAdmin';

// The retired logging/queue dashboard called RPCs that no longer exist.
// Keep the legacy entry component, but route verified administrators to
// the maintained AdminHub. No fabricated statistics or cleanup RPC.
const labels={fr:'Espace administrateur',ar:'فضاء الإدارة',en:'Administrator area',it:'Area amministratore',ru:'Раздел администратора'};
export default function AdminDashboard(){
 const {language}=useLanguage();
 const allowed=useVerifiedAdmin();
 if(!allowed)return null;
 return <Link to="/admin" className="fixed bottom-20 right-4 bg-purple-600 text-white px-4 py-2 rounded-lg shadow-lg hover:bg-purple-700 z-50">{labels[language]??labels.fr}</Link>;
}
