import { useEffect, useState, type ReactNode } from 'react';
import { todayISO } from './lib/dates';
import { switchAthletic } from './lib/athleticPlan';
import { receiveFirst } from './sync';
import { trackVisit } from './lib/menu';
import { HashRouter, Routes, Route, useLocation } from 'react-router-dom';
import BossGallery from './pages/BossGallery';
import { BottomNav, navHidden } from './components/Nav';
import WeekPlanPage from './pages/WeekPlanPage';
import SoundsPage from './pages/SoundsPage';
import { ToastHost } from './components/ui';
import Today from './pages/Today';
import SessionPage from './pages/SessionPage';
import SessionDone from './pages/SessionDone';
import SkipPage from './pages/SkipPage';
import CalendarPage from './pages/CalendarPage';
import ProgressPage from './pages/ProgressPage';
import BodyPage from './pages/BodyPage';
import MorePage from './pages/MorePage';
import TemplatesPage from './pages/TemplatesPage';
import TemplateEdit from './pages/TemplateEdit';
import ExerciseEdit from './pages/ExerciseEdit';
import FootballPage from './pages/FootballPage';
import ReviewsPage from './pages/ReviewsPage';
import MonthlyReview from './pages/MonthlyReview';
import DataPage from './pages/DataPage';
import SettingsPage from './pages/SettingsPage';
import EquipmentPage from './pages/EquipmentPage';
import PhotosPage from './pages/PhotosPage';
import PhotoCapture from './pages/PhotoCapture';
import PhotoCompare from './pages/PhotoCompare';
import RemindersPage from './pages/RemindersPage';
import ChallengesPage from './pages/ChallengesPage';
import LetterPage from './pages/LetterPage';
import SkipAnalysisPage from './pages/SkipAnalysisPage';
import SuccessesPage from './pages/SuccessesPage';
import GoalsPage from './pages/GoalsPage';
import RankPage from './pages/RankPage';
import NoticeHost from './components/NoticeHost';
import AccountPage from './pages/AccountPage';
import SeasonPage from './pages/SeasonPage';
import MotivationPage from './pages/MotivationPage';
import CalfPage from './pages/CalfPage';
import SupplementsPage from './pages/SupplementsPage';

/** Il giorno di oggi, aggiornato anche se l'app resta aperta o in secondo piano a mezzanotte. */
function useDay(): string {
  const [day, setDay] = useState(todayISO);
  useEffect(() => {
    const check = () => setDay(todayISO());
    const i = setInterval(check, 30000);
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', check); };
  }, []);
  return day;
}

/** Pagine che mostrano "oggi" e non hanno niente da perdere se si ricaricano a mezzanotte. */
const DAY_PAGES = ['/', '/scheda', '/calendario', '/stagione', '/livello', '/polpaccio', '/modelli'];

/** Su iPhone: colonna centrale come sempre. Su iPad: spazio per la barra laterale e colonna più larga. */
function Shell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const side = !navHidden(pathname);
  useEffect(() => trackVisit(pathname), [pathname]);
  const day = useDay();
  // il giorno dell'inizio del piano nuovo i modelli cambiano anche se l'app era già aperta
  useEffect(() => { void switchAthletic(day, receiveFirst); }, [day]);
  // pagine con layout a più colonne in orizzontale
  const wide = pathname.startsWith('/seduta/') ? 'wide:max-w-6xl' : ['/', '/scheda', '/stagione', '/progressi'].includes(pathname) ? 'wide:max-w-5xl' : 'wide:max-w-3xl';
  return (
    <div className={side ? 'tab:pl-60' : ''}>
      <div className={`max-w-lg mx-auto min-h-screen tab:max-w-2xl ${wide} tab:px-4`} key={DAY_PAGES.includes(pathname) ? day : undefined}>{children}</div>
    </div>
  );
}

export default function App() {
  return (
    <HashRouter>
      {import.meta.env.VITE_PREVIEW && (
        <div className="sticky top-0 z-50 bg-minima text-black text-[11px] font-bold text-center py-1 pt-[max(0.25rem,env(safe-area-inset-top))]">ANTEPRIMA · sedute e numeri finti · <a href="#/boss" className="underline">guarda i 5 boss</a></div>
      )}
      <Shell>
        <Routes>
          {import.meta.env.VITE_PREVIEW && <Route path="/boss" element={<BossGallery />} />}
          <Route path="/" element={<Today />} />
          <Route path="/seduta/:id" element={<SessionPage />} />
          <Route path="/fatta/:id" element={<SessionDone />} />
          <Route path="/salta" element={<SkipPage />} />
          <Route path="/calendario" element={<CalendarPage />} />
          <Route path="/progressi" element={<ProgressPage />} />
          <Route path="/corpo" element={<BodyPage />} />
          <Route path="/altro" element={<MorePage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/scheda" element={<WeekPlanPage />} />
          <Route path="/suoni" element={<SoundsPage />} />
          <Route path="/livello" element={<MotivationPage />} />
          <Route path="/stagione" element={<SeasonPage />} />
          <Route path="/modelli" element={<TemplatesPage />} />
          <Route path="/modelli/:code" element={<TemplateEdit />} />
          <Route path="/esercizi/:id" element={<ExerciseEdit />} />
          <Route path="/calcio" element={<FootballPage />} />
          <Route path="/revisioni" element={<ReviewsPage />} />
          <Route path="/revisioni/mese/:n" element={<MonthlyReview />} />
          <Route path="/dati" element={<DataPage />} />
          <Route path="/impostazioni" element={<SettingsPage />} />
          <Route path="/attrezzatura" element={<EquipmentPage />} />
          <Route path="/foto" element={<PhotosPage />} />
          <Route path="/foto/scatta/:pose" element={<PhotoCapture />} />
          <Route path="/foto/confronta" element={<PhotoCompare />} />
          <Route path="/promemoria" element={<RemindersPage />} />
          <Route path="/sfide" element={<ChallengesPage />} />
          <Route path="/lettera" element={<LetterPage />} />
          <Route path="/saltate" element={<SkipAnalysisPage />} />
          <Route path="/successi" element={<SuccessesPage />} />
          <Route path="/obiettivi" element={<GoalsPage />} />
          <Route path="/rank" element={<RankPage />} />
          <Route path="/polpaccio" element={<CalfPage />} />
          <Route path="/integratori" element={<SupplementsPage />} />
        </Routes>
      </Shell>
      <BottomNav />
      <ToastHost />
      <NoticeHost />
    </HashRouter>
  );
}
