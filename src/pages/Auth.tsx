import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import SignupForm from '../components/auth/SignupForm';
import LoginForm from '../components/auth/LoginForm';

interface AuthProps {
  onNavigate?: (page: 'candidateDashboard' | 'companyDashboard') => void;
}

const ADMIN_EMAILS = [
  'contact@dalil-tounes.com',
  'zenanis75@hotmail.com',
];

const copy = {
  fr: { subtitle: 'Votre guide professionnel en Tunisie' },
  ar: { subtitle: 'دليلك المهني في تونس' },
  en: { subtitle: 'Your professional guide in Tunisia' },
  it: { subtitle: 'La tua guida professionale in Tunisia' },
  ru: { subtitle: 'Ваш профессиональный гид по Тунису' },
} as const;

export default function Auth({ onNavigate }: AuthProps) {
  const { user, userType } = useAuth();
  const { language } = useLanguage();
  const t = copy[language] ?? copy.fr;
  const location = useLocation();
  const isLoginPath = location.pathname === '/login' || location.pathname === '/connexion';
  const [mode, setMode] = useState<'login' | 'signup'>(isLoginPath ? 'login' : 'signup');
  const navigate = useNavigate();
  const requestedReturn = (location.state as { from?: string } | null)?.from;
  const talentReturn = typeof requestedReturn === 'string' && /^\/(?:candidate-profile|candidats)(?:\?talent=[0-9a-f-]{36})?$/i.test(requestedReturn) ? requestedReturn : undefined;

  useEffect(() => {
    setMode(isLoginPath ? 'login' : 'signup');
  }, [isLoginPath]);

  const isAdminEmail = (email?: string | null) =>
    !!email && ADMIN_EMAILS.includes(email.toLowerCase());

  const goTo = (page: 'candidateDashboard' | 'companyDashboard', emailHint?: string) => {
    const from = (location.state as { from?: string } | null)?.from;
    if (from) {
      navigate(from, { replace: true });
      return;
    }
    const candidateEmail = emailHint || user?.email;
    if (isAdminEmail(candidateEmail)) {
      navigate('/admin', { replace: true });
      return;
    }
    if (typeof onNavigate === 'function') {
      onNavigate(page);
      return;
    }
    if (page === 'candidateDashboard') {
      navigate('/dashboard/candidat', { replace: true });
    } else {
      navigate('/dashboard/entreprise', { replace: true });
    }
  };

  const handleSignupSuccess = (type: 'candidate' | 'company') => {
    goTo(type === 'candidate' ? 'candidateDashboard' : 'companyDashboard');
  };

  const handleLoginSuccess = (email?: string) => {
    goTo(userType === 'candidate' ? 'candidateDashboard' : 'companyDashboard', email);
  };

  return (
    <div className="public-surface min-h-screen bg-gradient-to-br from-orange-50 via-white to-orange-50 py-12 px-4" dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <div className="max-w-7xl mx-auto">
        <div className="text-center mb-8">
          <h1 className="public-title text-4xl font-medium text-gray-900 mb-2">Dalil Tounes</h1>
          <p className="text-xl text-gray-600">{t.subtitle}</p>
        </div>

        {mode === 'signup' ? (
          <SignupForm returnPath={talentReturn} onSuccess={handleSignupSuccess} onSwitchToLogin={() => setMode('login')} />
        ) : (
          <LoginForm onSuccess={handleLoginSuccess} onSwitchToSignup={() => setMode('signup')} />
        )}
      </div>
    </div>
  );
}
