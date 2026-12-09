import { useState, useEffect } from 'react';
import { Calendar } from 'lucide-react';
import { supabase } from '../lib/BoltDatabase';
import { useLanguage } from '../context/LanguageContext';
import { Language } from '../lib/i18n';
import CultureEventAgendaCard from '../components/CultureEventAgendaCard';
import { SECTEURS_CULTURE } from '../lib/cultureEventCategories';

interface CultureEvent {
  id: string;
  titre: string;
  ville: string;
  date_debut: string;
  date_fin?: string;
  image_url?: string;
  categorie?: string;
  description_courte?: string;
  prix?: string;
  lien_billetterie?: string;
  est_annuel?: boolean;
  type_affichage?: string;
  secteur_evenement?: string;
}

export default function CultureEvents() {
  const { language } = useLanguage();

  const url = new URL(window.location.href);
  const secteurParam = url.searchParams.get('secteur') || 'all';

  const [weeklyEvents, setWeeklyEvents] = useState<CultureEvent[]>([]);
  const [monthlyEvents, setMonthlyEvents] = useState<CultureEvent[]>([]);
  const [annualEvents, setAnnualEvents] = useState<CultureEvent[]>([]);
  const [, setAllEvents] = useState<CultureEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSecteur, setSelectedSecteur] = useState<string>(secteurParam);

  const translations = {
    fr: {
      title: 'Agenda Culturel',
      subtitle: 'Événements & Spectacles en Tunisie',
      description: 'Découvrez les événements culturels, concerts, festivals et spectacles à venir dans toute la Tunisie.',
      backButton: 'Retour',
      filterLabel: 'Type d\'événement :',
      allTypes: 'Tous types',
      artCulture: 'Art & Culture',
      sortiesSoirees: 'Sorties & Soirées',
      premiumAgenda: {
        weekly: {
          badge: 'Cette Semaine',
        },
        monthly: {
          badge: 'Ce Mois-ci',
        },
        annual: {
          badge: 'Événements Annuels',
        }
      },
      buyTickets: 'Réserver',
      noEvents: 'Aucun événement',
      loading: 'Chargement...',
      eventSingular: 'événement',
      eventPlural: 'événements',
      secteurLabels: {
        'Saveurs & Traditions': 'Saveurs & Traditions',
        'Musée & Patrimoine': 'Musée & Patrimoine',
        'Escapades & Nature': 'Escapades & Nature',
        'Festivals & artisanat': 'Festivals & artisanat',
        'Sport & Aventure': 'Sport & Aventure',
        'Art & Culture': 'Art & Culture',
        'Sorties & Soirées': 'Sorties & Soirées',
      },
    },
    en: {
      title: 'Cultural Agenda',
      subtitle: 'Events & Shows in Tunisia',
      description: 'Discover cultural events, concerts, festivals and upcoming shows throughout Tunisia.',
      backButton: 'Back',
      filterLabel: 'Event type:',
      allTypes: 'All types',
      artCulture: 'Art & Culture',
      sortiesSoirees: 'Outings & Evenings',
      premiumAgenda: {
        weekly: {
          badge: 'This Week',
        },
        monthly: {
          badge: 'This Month',
        },
        annual: {
          badge: 'Annual Events',
        }
      },
      buyTickets: 'Book Now',
      noEvents: 'No events',
      loading: 'Loading...',
      eventSingular: 'event',
      eventPlural: 'events',
      secteurLabels: {
        'Saveurs & Traditions': 'Flavours & Traditions',
        'Musée & Patrimoine': 'Museums & Heritage',
        'Escapades & Nature': 'Nature Getaways',
        'Festivals & artisanat': 'Festivals & Crafts',
        'Sport & Aventure': 'Sport & Adventure',
        'Art & Culture': 'Art & Culture',
        'Sorties & Soirées': 'Outings & Nightlife',
      },
    },
    ar: {
      title: 'الأجندة الثقافية',
      subtitle: 'الفعاليات والعروض في تونس',
      description: 'اكتشف الفعاليات الثقافية والحفلات والمهرجانات والعروض القادمة في جميع أنحاء تونس.',
      backButton: 'رجوع',
      filterLabel: 'نوع الفعالية:',
      allTypes: 'كل الأنواع',
      artCulture: 'فن وثقافة',
      sortiesSoirees: 'خروجات وسهرات',
      premiumAgenda: {
        weekly: {
          badge: 'هذا الأسبوع',
        },
        monthly: {
          badge: 'هذا الشهر',
        },
        annual: {
          badge: 'الفعاليات السنوية',
        }
      },
      buyTickets: 'احجز الآن',
      noEvents: 'لا توجد فعاليات',
      loading: 'جاري التحميل...',
      eventSingular: 'فعالية',
      eventPlural: 'فعاليات',
      secteurLabels: {
        'Saveurs & Traditions': 'النكهات والتقاليد',
        'Musée & Patrimoine': 'المتاحف والتراث',
        'Escapades & Nature': 'رحلات وطبيعة',
        'Festivals & artisanat': 'مهرجانات وحرف',
        'Sport & Aventure': 'رياضة ومغامرة',
        'Art & Culture': 'فن وثقافة',
        'Sorties & Soirées': 'خروجات وسهرات',
      },
    },
    it: {
      title: 'Agenda Culturale',
      subtitle: 'Eventi e Spettacoli in Tunisia',
      description: 'Scopri eventi culturali, concerti, festival e spettacoli in programma in tutta la Tunisia.',
      backButton: 'Indietro',
      filterLabel: 'Tipo di evento:',
      allTypes: 'Tutti i tipi',
      artCulture: 'Arte e Cultura',
      sortiesSoirees: 'Uscite e Serate',
      premiumAgenda: {
        weekly: {
          badge: 'Questa Settimana',
        },
        monthly: {
          badge: 'Questo Mese',
        },
        annual: {
          badge: 'Eventi Annuali',
        }
      },
      buyTickets: 'Prenota Ora',
      noEvents: 'Nessun evento',
      loading: 'Caricamento...',
      eventSingular: 'evento',
      eventPlural: 'eventi',
      secteurLabels: {
        'Saveurs & Traditions': 'Sapori & Tradizioni',
        'Musée & Patrimoine': 'Musei & Patrimonio',
        'Escapades & Nature': 'Escursioni & Natura',
        'Festivals & artisanat': 'Festival & Artigianato',
        'Sport & Aventure': 'Sport & Avventura',
        'Art & Culture': 'Arte & Cultura',
        'Sorties & Soirées': 'Uscite & Vita notturna',
      },
    },
    ru: {
      title: 'Культурная Программа',
      subtitle: 'События и Шоу в Тунисе',
      description: 'Откройте для себя культурные события, концерты, фестивали и предстоящие шоу по всему Тунису.',
      backButton: 'Назад',
      filterLabel: 'Тип события:',
      allTypes: 'Все типы',
      artCulture: 'Искусство и Культура',
      sortiesSoirees: 'Прогулки и Вечера',
      premiumAgenda: {
        weekly: {
          badge: 'На Этой Неделе',
        },
        monthly: {
          badge: 'В Этом Месяце',
        },
        annual: {
          badge: 'Ежегодные События',
        }
      },
      buyTickets: 'Забронировать',
      noEvents: 'Нет событий',
      loading: 'Загрузка...',
      eventSingular: 'событие',
      eventPlural: 'событий',
      secteurLabels: {
        'Saveurs & Traditions': 'Вкусы и традиции',
        'Musée & Patrimoine': 'Музеи и наследие',
        'Escapades & Nature': 'Природа и поездки',
        'Festivals & artisanat': 'Фестивали и ремёсла',
        'Sport & Aventure': 'Спорт и приключения',
        'Art & Culture': 'Искусство и культура',
        'Sorties & Soirées': 'Отдых и вечерняя жизнь',
      },
    }
  };

  const t = (translations satisfies Record<Language, object>)[language];

  useEffect(() => {
    loadAgendaEvents();
  }, [selectedSecteur]);

  const loadAgendaEvents = async () => {
    setLoading(true);

    try {
      const { data: allData, error: allError } = await supabase
        .from('culture_events')
        .select('*')
        .order('date_debut', { ascending: true });

      if (allError) {
        console.error('Erreur:', allError);
        setWeeklyEvents([]);
        setMonthlyEvents([]);
        setAnnualEvents([]);
        setLoading(false);
        return;
      }

      if (!allData || allData.length === 0) {
        setWeeklyEvents([]);
        setMonthlyEvents([]);
        setAnnualEvents([]);
        setLoading(false);
        return;
      }

      let filtered = allData;
      if (selectedSecteur !== 'all') {
        filtered = allData.filter(e => e.secteur_evenement === selectedSecteur);
      }

      const weekly = filtered.filter(e => e.type_affichage?.toLowerCase() === 'hebdo');
      const monthly = filtered.filter(e => e.type_affichage?.toLowerCase() === 'mensuel');
      const annual = filtered.filter(e => e.type_affichage?.toLowerCase() === 'annuel');

      setWeeklyEvents(weekly);
      setMonthlyEvents(monthly);
      setAnnualEvents(annual);
      setAllEvents(allData);

    } catch (error: unknown) {
      console.error('Exception:', error);
      setWeeklyEvents([]);
      setMonthlyEvents([]);
      setAnnualEvents([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="public-surface min-h-screen bg-gradient-to-b from-[#0a0e27] via-[#1a1f3a] to-[#0f1729]">
      <div className="relative py-12 overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjAwIiBoZWlnaHQ9IjIwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZGVmcz48cGF0dGVybiBpZD0iZ3JpZCIgd2lkdGg9IjQwIiBoZWlnaHQ9IjQwIiBwYXR0ZXJuVW5pdHM9InVzZXJTcGFjZU9uVXNlIj48cGF0aCBkPSJNIDQwIDAgTCAwIDAgMCA0MCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSJ3aGl0ZSIgc3Ryb2tlLXdpZHRoPSIxIi8+PC9wYXR0ZXJuPjwvZGVmcz48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSJ1cmwoI2dyaWQpIi8+PC9zdmc+')] opacity-20"></div>
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

          <div className="text-center mb-8">
            <div className="flex justify-center mb-6">
              <div className="relative">
                <div className="absolute inset-0 bg-[#D4AF37] blur-2xl opacity-30 rounded-full"></div>
                <Calendar className="relative w-10 h-10 text-[#806336] drop-shadow-sm" />
              </div>
            </div>

            <h1 className="public-title text-5xl md:text-6xl font-medium text-[#292725] mb-4 drop-shadow-sm">
              {t.title}
            </h1>
            <p className="text-xl text-[#806336] font-semibold mb-4">
              {t.subtitle}
            </p>
            <p className="text-[#6c6068] text-lg max-w-3xl mx-auto leading-relaxed">
              {t.description}
            </p>

            <div className="flex justify-center items-center gap-3 mt-8">
              <label className="text-[#292725] font-semibold text-sm">
                {t.filterLabel}
              </label>
              <select
                value={selectedSecteur}
                onChange={(e) => setSelectedSecteur(e.target.value)}
                className="px-6 py-3 rounded-xl border-2 border-[#D4AF37]/30 bg-white/10 backdrop-blur-sm text-[#292725] font-medium focus:border-[#D4AF37] focus:ring-4 focus:ring-[#D4AF37]/20 outline-none transition-all hover:bg-white/15"
              >
                <option value="all" className="bg-[#fffdf9] text-[#292725]">{t.allTypes}</option>
                {SECTEURS_CULTURE.map((secteur) => {
                  const label = (t.secteurLabels as Record<string, string>)?.[secteur] || secteur;
                  return (
                    <option key={secteur} value={secteur} className="bg-[#fffdf9] text-[#292725]">
                      {label}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {loading ? (
            <div className="text-center py-12">
              <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-[#D4AF37]"></div>
              <p className="text-[#6c6068] mt-4">{t.loading}</p>
            </div>
          ) : (
            <div className="space-y-10 max-w-7xl mx-auto">
              <div>
                <div className="flex justify-center items-center gap-4 mb-4">
                  <h2 className="public-heading text-3xl font-medium text-[#292725] text-center">
                    {t.premiumAgenda.weekly.badge}
                  </h2>
                  <span className="px-4 py-2 bg-[#f3eddf] text-[#292725] rounded-full font-medium text-xl border-2 border-[#d9c9a4]">
                    {weeklyEvents.length} {weeklyEvents.length > 1 ? t.eventPlural : t.eventSingular}
                  </span>
                </div>
                {weeklyEvents.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {weeklyEvents.map((event) => (
                      <CultureEventAgendaCard
                        key={event.id}
                        event={event}
                        type="weekly"
                        badge={t.premiumAgenda.weekly.badge}
                        noEventText={t.noEvents}
                        buttonText={t.buyTickets}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-10 text-[#6c6068]">
                    <Calendar className="w-12 h-12 mx-auto mb-4 opacity-30" />
                    <p>{t.noEvents}</p>
                  </div>
                )}
              </div>

              <div>
                <div className="flex justify-center items-center gap-4 mb-4">
                  <h2 className="public-heading text-3xl font-medium text-[#292725] text-center">
                    {t.premiumAgenda.monthly.badge}
                  </h2>
                  <span className="px-4 py-2 bg-[#f3eddf] text-[#292725] rounded-full font-medium text-xl border-2 border-[#d9c9a4]">
                    {monthlyEvents.length} {monthlyEvents.length > 1 ? t.eventPlural : t.eventSingular}
                  </span>
                </div>
                {monthlyEvents.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {monthlyEvents.map((event) => (
                      <CultureEventAgendaCard
                        key={event.id}
                        event={event}
                        type="monthly"
                        badge={t.premiumAgenda.monthly.badge}
                        noEventText={t.noEvents}
                        buttonText={t.buyTickets}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-10 text-[#6c6068]">
                    <Calendar className="w-12 h-12 mx-auto mb-4 opacity-30" />
                    <p>{t.noEvents}</p>
                  </div>
                )}
              </div>

              <div>
                <div className="flex justify-center items-center gap-4 mb-4">
                  <h2 className="public-heading text-3xl font-medium text-[#806336] text-center">
                    {t.premiumAgenda.annual.badge}
                  </h2>
                  <span className="px-4 py-2 bg-[#D4AF37]/20 text-[#806336] rounded-full font-medium text-xl border-2 border-[#d9c9a4]">
                    {annualEvents.length} {annualEvents.length > 1 ? t.eventPlural : t.eventSingular}
                  </span>
                </div>
                {annualEvents.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {annualEvents.map((event) => (
                      <CultureEventAgendaCard
                        key={event.id}
                        event={event}
                        type="annual"
                        badge={t.premiumAgenda.annual.badge}
                        noEventText={t.noEvents}
                        buttonText={t.buyTickets}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-10 text-[#6c6068]">
                    <Calendar className="w-12 h-12 mx-auto mb-4 opacity-30" />
                    <p>{t.noEvents}</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
