import { Link } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import CandidateForm from '../components/forms/CandidateForm';
import { SEOHead } from '../components/SEOHead';

const labels={
 fr:['Présenter mon profil','Créez gratuitement votre profil professionnel. Vous choisissez sa visibilité.','Retour aux offres d’emploi','Rechercher un talent'],
 ar:['تقديم ملفي','أنشئ ملفك المهني مجاناً واختر مدى ظهوره.','العودة إلى عروض العمل','البحث عن كفاءات'],
 en:['Introduce my profile','Create your free professional profile. You choose its visibility.','Back to job offers','Find talent'],
 it:['Presentare il mio profilo','Crea gratuitamente il profilo professionale e scegli la visibilità.','Torna alle offerte','Cerca talenti'],
 ru:['Представить мою анкету','Создайте бесплатную профессиональную анкету и выберите видимость.','К вакансиям','Найти специалистов']
};
export default function CandidateProfile(){
 const {language}=useLanguage();const t=labels[language as keyof typeof labels]||labels.fr;
 return <main className="public-surface min-h-screen bg-[#F8F6F2] px-4 py-6 text-[#292725]" dir={language==='ar'?'rtl':'ltr'}><SEOHead title={t[0]+' | Dalil Tounes'} description={t[1]} canonical="https://dalil-tounes.com/candidate-profile" currentPath="/candidate-profile"/><div className="mx-auto max-w-3xl space-y-4"><header className="space-y-2"><h1 className="public-title font-serif text-2xl md:text-3xl">{t[0]}</h1><p className="text-sm">{t[1]}</p></header><section className="rounded-xl border border-[#D4AF37] bg-white p-4 md:p-6"><CandidateForm/></section><nav className="flex flex-wrap gap-4 text-sm underline"><Link to="/emploi">{t[2]}</Link><Link to="/candidats">{t[3]}</Link></nav></div></main>;
}
