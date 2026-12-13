import EmploymentContactAlerts from '../components/EmploymentContactAlerts';
import { useEffect, useMemo, useState } from 'react';
import { Award, Clock, MapPin, Search, ShieldCheck, Sparkles, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { SEOHead } from '../components/SEOHead';
import TalentContactForm from '../components/forms/TalentContactForm';
import { educationOptions, educationLabel, talentChoiceLabel } from '../components/forms/CandidateForm';
import { useLanguage } from '../context/LanguageContext';
import { getCandidateSelectionTranslations } from '../lib/candidateSelectionTranslations';
import { supabase } from '../lib/supabaseClient';

interface PublicCandidate {
  id: string;
  city: string | null;
  category: string | null;
  skills: string[] | null;
  experience_years: number | null;
  languages: string[] | null;
  desired_contracts: string[] | null;
  updated_at: string;
  education_level: string | null;
  availability: string | null;
}

type ExperienceFilter = 'all' | '0-1' | '2-5' | '6+';

function normalize(value: string | null | undefined) {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function profileScore(candidate: PublicCandidate) {
  let score = 0;
  if (candidate.category) score += 20;
  if (candidate.city) score += 10;
  score += Math.min(candidate.skills?.length || 0, 5) * 5;

  const experience = candidate.experience_years || 0;
  if (experience >= 1) score += 5;
  if (experience >= 3) score += 5;
  if (experience >= 5) score += 5;

  score += Math.min(candidate.languages?.length || 0, 2) * 5;
  if (candidate.desired_contracts?.length) score += 10;

  const updatedAt = new Date(candidate.updated_at).getTime();
  const oneYearAgo = Date.now() - (365 * 24 * 60 * 60 * 1000);
  if (Number.isFinite(updatedAt) && updatedAt >= oneYearAgo) score += 5;

  return Math.min(score, 100);
}

export default function CandidateList({recruitmentScope,onContactSuccess}:{recruitmentScope?:{id:string;companyName:string};onContactSuccess?:()=>void}={}) {
  const { language } = useLanguage();
  const copy = getCandidateSelectionTranslations(language);
  const [candidates, setCandidates] = useState<PublicCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCity, setSelectedCity] = useState('');
  const [experienceFilter, setExperienceFilter] = useState<ExperienceFilter>('all');
  const [educationFilter, setEducationFilter] = useState('');
  const [contractFilter, setContractFilter] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState('');
  const filterLabels = ({fr:['Type de contrat','Tous les contrats','Disponibilité','Toutes les disponibilités','Réinitialiser'],ar:['نوع العقد','كل العقود','التوفر','كل أوقات التوفر','إعادة ضبط'],en:['Contract type','All contracts','Availability','Any availability','Reset'],it:['Tipo di contratto','Tutti i contratti','Disponibilità','Qualsiasi disponibilità','Reimposta'],ru:['Тип договора','Все договоры','Доступность','Любая доступность','Сбросить']}[language] || ['Type de contrat','Tous les contrats','Disponibilité','Toutes les disponibilités','Réinitialiser']);
  const [page, setPage] = useState(1);
  const studyLabel = ({fr:'Niveau d’études',ar:'المستوى الدراسي',en:'Education level',it:'Livello di studi',ru:'Образование'}[language] || 'Niveau d’études');
  const anyStudy = ({fr:'Tous les niveaux',ar:'كل المستويات',en:'All levels',it:'Tutti i livelli',ru:'Все уровни'}[language] || 'Tous les niveaux');
  const [selectedCandidate, setSelectedCandidate] = useState<PublicCandidate | null>(null);
  const [params, setParams] = useSearchParams();
  const returnTalent = params.get('talent');
  useEffect(() => {
    if (recruitmentScope || loading || error || !returnTalent) return;
    if (/^[0-9a-f-]{36}$/i.test(returnTalent)) setSelectedCandidate(candidates.find(c => c.id === returnTalent) ?? null);
    setParams(previous => { const next = new URLSearchParams(previous); next.delete('talent'); return next; }, { replace: true });
  }, [loading, error, returnTalent, candidates, setParams, recruitmentScope]);

  useEffect(() => {
    let active = true;

    const loadCandidates = async () => {
      const { data, error: queryError } = await supabase
        .from('emploi_public_talents')
        .select('id, city, category, skills, experience_years, languages, desired_contracts, updated_at, education_level, availability')
        .order('updated_at', { ascending: false });

      if (!active) return;
      if (queryError) {
        console.error('[CandidateList] public profiles error:', queryError);
        setError(true);
      } else {
        setCandidates((data || []) as PublicCandidate[]);
      }
      setLoading(false);
    };

    void loadCandidates();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!selectedCandidate) return undefined;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedCandidate(null);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [selectedCandidate]);

  const cityOptions = useMemo(() => Array.from(new Set(
    candidates.map((candidate) => candidate.city?.trim()).filter((city): city is string => Boolean(city)),
  )).sort((a, b) => a.localeCompare(b, language)), [candidates, language]);

  const contractOptions = useMemo(() => Array.from(new Set(candidates.flatMap(c => c.desired_contracts || []).filter(Boolean))).sort((a,b) => talentChoiceLabel(a,language,'contracts').localeCompare(talentChoiceLabel(b,language,'contracts'),language)), [candidates, language]);
  const availabilityOptions = useMemo(() => Array.from(new Set(candidates.map(c => c.availability).filter((v): v is string => Boolean(v)))).sort((a,b) => talentChoiceLabel(a,language,'availability').localeCompare(talentChoiceLabel(b,language,'availability'),language)), [candidates, language]);

  const filteredCandidates = useMemo(() => {
    const query = normalize(searchTerm);
    return candidates
      .filter((candidate) => {
        const experience = candidate.experience_years || 0;
        const matchesExperience = experienceFilter === 'all'
          || (experienceFilter === '0-1' && experience <= 1)
          || (experienceFilter === '2-5' && experience >= 2 && experience <= 5)
          || (experienceFilter === '6+' && experience >= 6);
        const haystack = normalize([
          candidate.category,
          candidate.city,
          ...(candidate.skills || []),
          ...(candidate.languages || []),
        ].filter(Boolean).join(' '));

        return (!selectedCity || candidate.city === selectedCity)
          && matchesExperience
          && (!educationFilter || candidate.education_level === educationFilter)
          && (!contractFilter || candidate.desired_contracts?.includes(contractFilter))
          && (!availabilityFilter || candidate.availability === availabilityFilter)
          && (!query || haystack.includes(query));
      })
      .sort((first, second) => {
        const scoreDifference = profileScore(second) - profileScore(first);
        if (scoreDifference) return scoreDifference;
        const experienceDifference = (second.experience_years || 0) - (first.experience_years || 0);
        if (experienceDifference) return experienceDifference;
        return new Date(second.updated_at).getTime() - new Date(first.updated_at).getTime();
      });
  }, [candidates, experienceFilter, searchTerm, selectedCity, educationFilter, contractFilter, availabilityFilter]);

  useEffect(() => setPage(1), [experienceFilter, searchTerm, selectedCity, educationFilter, contractFilter, availabilityFilter]);
  const pageCount = Math.max(1, Math.ceil(filteredCandidates.length / 10));
  const currentPage = Math.min(page, pageCount);
  const Container=recruitmentScope?"section":"main";
  return (
    <Container className={recruitmentScope?"bg-[#F8F6F2] py-3":"public-surface min-h-screen bg-[#F8F6F2] px-4 py-8"} dir={language === 'ar' ? 'rtl' : 'ltr'}>
      {!recruitmentScope&&<SEOHead
        title={copy.seoTitle}
        description={copy.seoDescription}
        canonical="https://dalil-tounes.com/candidats"
        currentPath="/candidats"
      />}

      <div className="mx-auto max-w-6xl">
        <header className="mb-8 text-center">
          <p className="mb-3 text-xs font-medium uppercase tracking-[0.2em] text-[#9A7418]">{copy.eyebrow}</p>
          <h1 className="public-title mb-3 font-serif text-3xl text-[#292725] md:text-5xl">{copy.title}</h1>
          <p className="mx-auto max-w-3xl text-sm leading-7 text-gray-700 md:text-base">{copy.subtitle}</p>
          {!recruitmentScope&&<Link to="/candidate-profile" className="mt-4 inline-flex rounded-lg bg-[#292725] px-4 py-2 text-sm font-semibold text-white">{copy.submitProfile}</Link>}
        </header>

        <section className="mb-8 grid gap-4 md:grid-cols-2" aria-label={copy.methodTitle}>
          <div className="rounded-xl border border-[#D4AF37] bg-white p-4">
            <Award className="mb-3 h-6 w-6 text-[#9A7418]" aria-hidden="true" />
            <h2 className="public-heading mb-2 font-serif text-xl text-[#292725]">{copy.methodTitle}</h2>
            <p className="text-sm leading-6 text-gray-600">{copy.methodText}</p>
          </div>
          <div className="rounded-xl border border-[#D4AF37] bg-[#292725] p-4 text-white">
            <ShieldCheck className="mb-3 h-6 w-6 text-[#D4AF37]" aria-hidden="true" />
            <p className="text-sm leading-6 text-white/90">{copy.privacyText}</p>
          </div>
        </section>

        <section className="mb-5 rounded-xl border border-[#D4AF37] bg-white p-4 shadow-sm">
          <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="flex min-w-0 flex-col self-stretch">
              <span className="mb-2 block flex-1 text-sm font-medium leading-5 text-[#292725]">{copy.searchLabel}</span>
              <span className="relative block mt-auto">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 rtl:left-auto rtl:right-3" aria-hidden="true" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder={copy.searchPlaceholder}
                  className="h-11 min-w-0 w-full rounded-lg border border-[#D4AF37] bg-white py-0 pl-10 pr-3 text-sm focus:ring-2 focus:ring-[#292725] rtl:pl-3 rtl:pr-10"
                />
              </span>
            </label>
            <label className="flex min-w-0 flex-col self-stretch">
              <span className="mb-2 block flex-1 text-sm font-medium leading-5 text-[#292725]">{copy.cityLabel}</span>
              <select value={selectedCity} onChange={(event) => setSelectedCity(event.target.value)} className="mt-auto h-11 min-w-0 w-full rounded-lg border border-[#D4AF37] bg-white px-3 py-0 text-sm focus:ring-2 focus:ring-[#292725]">
                <option value="">{copy.allCities}</option>
                {cityOptions.map((city) => <option key={city} value={city}>{city}</option>)}
              </select>
            </label>
            <label className="flex min-w-0 flex-col self-stretch">
              <span className="mb-2 block flex-1 text-sm font-medium leading-5 text-[#292725]">{copy.experienceLabel}</span>
              <select value={experienceFilter} onChange={(event) => setExperienceFilter(event.target.value as ExperienceFilter)} className="mt-auto h-11 min-w-0 w-full rounded-lg border border-[#D4AF37] bg-white px-3 py-0 text-sm focus:ring-2 focus:ring-[#292725]">
                <option value="all">{copy.allExperiences}</option>
                <option value="0-1">{copy.experience0to1}</option>
                <option value="2-5">{copy.experience2to5}</option>
                <option value="6+">{copy.experience6plus}</option>
              </select>
            </label>
            <label className="flex min-w-0 flex-col self-stretch"><span className="mb-2 block flex-1 text-sm font-medium leading-5">{studyLabel}</span><select className="mt-auto h-11 min-w-0 w-full rounded-lg border border-[#D4AF37] bg-white px-3 py-0 text-sm" value={educationFilter} onChange={event=>setEducationFilter(event.target.value)}><option value="">{anyStudy}</option>{educationOptions.map(o=><option key={o} value={o}>{educationLabel(o,language)}</option>)}</select></label>
            <label className="flex min-w-0 flex-col self-stretch"><span className="mb-2 block flex-1 text-sm font-medium leading-5">{filterLabels[0]}</span><select className="mt-auto h-11 min-w-0 w-full rounded-lg border border-[#D4AF37] bg-white px-3 py-0 text-sm" value={contractFilter} onChange={e=>setContractFilter(e.target.value)}><option value="">{filterLabels[1]}</option>{contractOptions.map(v=><option key={v} value={v}>{talentChoiceLabel(v,language,'contracts')}</option>)}</select></label>
            <label className="flex min-w-0 flex-col self-stretch"><span className="mb-2 block flex-1 text-sm font-medium leading-5">{filterLabels[2]}</span><select className="mt-auto h-11 min-w-0 w-full rounded-lg border border-[#D4AF37] bg-white px-3 py-0 text-sm" value={availabilityFilter} onChange={e=>setAvailabilityFilter(e.target.value)}><option value="">{filterLabels[3]}</option>{availabilityOptions.map(v=><option key={v} value={v}>{talentChoiceLabel(v,language,'availability')}</option>)}</select></label>
          </div>
          <div className="mt-3 flex justify-end"><button type="button" className="text-sm underline underline-offset-4" onClick={()=>{setSearchTerm('');setSelectedCity('');setExperienceFilter('all');setEducationFilter('');setContractFilter('');setAvailabilityFilter('');setPage(1);}}>{filterLabels[4]}</button></div>
        </section>

        {loading && <p className="py-16 text-center text-gray-600">{copy.loading}</p>}
        {!loading && error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-center text-red-800">{copy.error}</p>}

        {!loading && !error && filteredCandidates.length === 0 && (
          <section className="rounded-xl border border-dashed border-[#D4AF37] bg-white px-4 py-8 text-center">
            <Sparkles className="mx-auto mb-4 h-10 w-10 text-[#9A7418]" aria-hidden="true" />
            <h2 className="public-heading mb-3 font-serif text-2xl text-[#292725]">{copy.emptyTitle}</h2>
            <p className="mx-auto mb-6 max-w-2xl text-sm leading-6 text-gray-600">{copy.emptyText}</p>
            <Link to="/candidate-profile" className="inline-flex rounded-lg bg-[#292725] px-5 py-3 text-sm font-semibold text-white hover:bg-[#514B43]">
              {copy.submitProfile}
            </Link>
          </section>
        )}

        {!loading && !error && filteredCandidates.length > 0 && (
          <section className="grid gap-5 md:grid-cols-2">
            {filteredCandidates.slice((currentPage-1)*10,currentPage*10).map((candidate) => {
              const score = profileScore(candidate);
              const experience = candidate.experience_years || 0;
              return (
                <article key={candidate.id} className="flex h-full flex-col rounded-xl border border-[#D4AF37] bg-white p-4 shadow-sm">
                  <div className="mb-4 flex items-start justify-between gap-4">
                    <div>
                      <h2 className="public-heading font-serif text-xl text-[#292725]">{candidate.category || copy.profileFallback}</h2>
                      <div className="mt-2 flex flex-wrap gap-3 text-sm text-gray-600">
                        {candidate.city && <span className="inline-flex items-center gap-1"><MapPin className="h-4 w-4" aria-hidden="true" />{candidate.city}</span>}
                        <span className="inline-flex items-center gap-1"><Clock className="h-4 w-4" aria-hidden="true" />{experience} {experience === 1 ? copy.year : copy.years}</span>
                      </div>
                    </div>
                    <span className="rounded-full bg-[#292725] px-3 py-1 text-xs font-medium text-[#D4AF37]">{score}%</span>
                  </div>

                  {candidate.education_level && <p className="mb-2 text-sm">{educationLabel(candidate.education_level,language)}</p>}
                  {candidate.availability && <p className="mb-2 text-sm">{copy.available}: {talentChoiceLabel(candidate.availability,language,'availability')}</p>}
                  {!!candidate.desired_contracts?.length && <p className="mb-2 break-words text-sm">{({fr:'Contrats recherchés',ar:'العقود المطلوبة',en:'Preferred contracts',it:'Contratti desiderati',ru:'Желаемые договоры'}[language] || 'Contrats recherchés')}: {candidate.desired_contracts.map(v=>talentChoiceLabel(v,language,'contracts')).join(', ')}</p>}
                  {candidate.skills?.length ? (
                    <div className="mb-4 flex flex-wrap gap-2">
                      {candidate.skills.slice(0, 6).map((skill) => <span key={skill} className="rounded-full border border-[#D4AF37] px-2.5 py-1 text-xs text-gray-700">{skill}</span>)}
                    </div>
                  ) : null}

                  <p className="mb-4 text-xs text-gray-500">{copy.profileStrength} {score}%</p>
                  <button type="button" onClick={() => setSelectedCandidate(candidate)} className="mt-auto w-full rounded-lg bg-[#292725] px-4 py-3 text-sm font-semibold text-white hover:bg-[#514B43]">
                    {copy.contact}
                  </button>
                </article>
              );
            })}
          </section>
        )}

        {pageCount>1&&<nav aria-label="Pagination" className="mt-4 flex items-center justify-center gap-3"><button aria-label="Previous" disabled={currentPage===1} onClick={()=>setPage(currentPage-1)} className="rounded border border-[#D4AF37] px-3 py-2 disabled:opacity-40">‹</button><span>{currentPage} / {pageCount}</span><button aria-label="Next" disabled={currentPage===pageCount} onClick={()=>setPage(currentPage+1)} className="rounded border border-[#D4AF37] px-3 py-2 disabled:opacity-40">›</button></nav>}
        {!recruitmentScope&&<div className="mt-8 text-center"><EmploymentContactAlerts />
          <Link to="/jobs" className="text-sm font-semibold text-[#292725] underline decoration-[#D4AF37] underline-offset-4">{copy.backToJobs}</Link>
        </div>}
      </div>

      {selectedCandidate && (
        <div role="dialog" aria-modal="true" aria-labelledby="candidate-contact-title" className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.currentTarget === event.target) setSelectedCandidate(null); }}>
          <div className="my-6 w-full max-w-2xl overflow-hidden rounded-xl border border-[#D4AF37] bg-[#FFFDF9] shadow-sm">
            <div className="flex items-center justify-between border-b border-[#D4AF37]/60 bg-[#292725] px-5 py-4">
              <h2 id="candidate-contact-title" className="public-heading font-serif text-xl text-[#D4AF37]">{copy.modalTitle}</h2>
              <button type="button" onClick={() => setSelectedCandidate(null)} aria-label={copy.close} className="rounded-full p-2 text-white hover:bg-white/15"><X className="h-6 w-6" aria-hidden="true" /></button>
            </div>
            <div className="max-h-[calc(100vh-8rem)] overflow-y-auto p-4 md:p-7">
              <TalentContactForm candidateId={selectedCandidate.id} recruitmentScope={recruitmentScope} onSuccess={onContactSuccess} />
            </div>
          </div>
        </div>
      )}
    </Container>
  );
}
