import { Link, NavLink, useLocation } from 'react-router-dom';
import { IconChart, IconDumbbell, IconHome, IconMenu, IconTrophy } from './icons';

/** Le 5 schede in basso. Ogni scheda raggruppa più pagine, raggiungibili dalle linguette in alto. */
export const HUBS = [
  { key: 'oggi', to: '/', label: 'Oggi', Icon: IconHome, pages: [] as { to: string; label: string }[] },
  {
    key: 'scheda', to: '/scheda', label: 'Scheda', Icon: IconDumbbell,
    pages: [
      { to: '/scheda', label: 'Settimana' },
      { to: '/modelli', label: 'Sedute ed esercizi' },
      { to: '/calcio', label: 'Calcio' },
    ],
  },
  {
    key: 'gioco', to: '/stagione', label: 'Stagione', Icon: IconTrophy,
    pages: [
      { to: '/stagione', label: 'Stagione' },
      { to: '/sfide', label: 'Sfide' },
      { to: '/obiettivi', label: 'Obiettivi' },
      { to: '/successi', label: 'Successi' },
      { to: '/rank', label: 'Rank' },
    ],
  },
  {
    key: 'progressi', to: '/progressi', label: 'Progressi', Icon: IconChart,
    pages: [
      { to: '/progressi', label: 'Numeri' },
      { to: '/calendario', label: 'Calendario' },
      { to: '/corpo', label: 'Corpo' },
      { to: '/foto', label: 'Foto' },
      { to: '/revisioni', label: 'Revisioni' },
    ],
  },
  { key: 'tu', to: '/altro', label: 'Menu', Icon: IconMenu, pages: [] },
];

const EXTRA: Record<string, string> = {
  '/altro': 'tu', '/esercizi': 'scheda', '/saltate': 'progressi', '/account': 'tu', '/promemoria': 'tu', '/dati': 'tu',
  '/impostazioni': 'tu', '/attrezzatura': 'tu', '/lettera': 'tu', '/suoni': 'tu', '/integratori': 'tu', '/polpaccio': 'scheda', '/livello': 'gioco',
};

export function hubOf(path: string): string {
  if (path === '/') return 'oggi';
  for (const h of HUBS) if (h.pages.some((p) => path === p.to || path.startsWith(p.to + '/'))) return h.key;
  for (const [pre, k] of Object.entries(EXTRA)) if (path.startsWith(pre)) return k;
  return 'oggi';
}

/** Linguette della scheda corrente, solo sulle pagine principali (non nei dettagli). */
export function SubNav() {
  const { pathname } = useLocation();
  const hub = HUBS.find((h) => h.pages.some((p) => p.to === pathname));
  if (!hub) return null;
  return (
    <div className="flex flex-wrap gap-1.5 px-3 pb-2.5 tab:hidden" role="tablist">
      {hub.pages.map((p) => {
        const active = p.to === pathname;
        return (
          <Link key={p.to} to={p.to} replace role="tab" aria-selected={active}
            className={`shrink-0 h-8 px-3 rounded-full text-sm grid place-items-center transition active:scale-95 ${active ? 'bg-ink text-black font-semibold' : 'bg-surface2 text-muted border border-line'}`}>
            {p.label}
          </Link>
        );
      })}
    </div>
  );
}

/** Nome della scheda se la pagina è una sua "radice" (niente freccia indietro), altrimenti null. */
export function hubTitle(pathname: string): string | null {
  return HUBS.find((h) => h.pages.some((p) => p.to === pathname))?.label ?? null;
}

export const navHidden = (p: string) => p.startsWith('/seduta/') || p.startsWith('/foto/scatta');

/** In basso su iPhone; su iPad diventa una barra laterale a sinistra. */
export function BottomNav() {
  const loc = useLocation();
  if (navHidden(loc.pathname)) return null;
  const cur = hubOf(loc.pathname);
  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 bg-bg/90 backdrop-blur-xl border-t border-line pb-[env(safe-area-inset-bottom)] tab:top-0 tab:right-auto tab:w-60 tab:border-t-0 tab:border-r tab:pt-[env(safe-area-inset-top)] tab:pl-[env(safe-area-inset-left)]">
      <div className="hidden tab:block px-6 pt-7 pb-6">
        <div className="text-[11px] uppercase tracking-[0.2em] text-muted font-bold">Metodo</div>
        <div className="text-2xl font-black tracking-tight text-accent leading-none">Kaizen</div>
      </div>
      <div className="max-w-lg mx-auto grid grid-cols-5 px-1 tab:grid-cols-1 tab:gap-0.5 tab:px-3 tab:overflow-y-auto tab:max-h-[calc(100vh-7.5rem)] tab:pb-4">
        {HUBS.map((t) => {
          const active = t.key === cur;
          return (
            <div key={t.key} className="contents tab:block">
              <NavLink to={t.to} end={t.to === '/'}
                className={`relative flex flex-col items-center justify-center h-16 text-[11px] gap-1 transition ${active ? 'text-accent font-semibold' : 'text-muted'} tab:flex-row tab:justify-start tab:h-12 tab:gap-3 tab:px-2 tab:text-base tab:rounded-2xl ${active ? 'tab:bg-accent/10' : ''}`}>
                <span className={`grid place-items-center h-8 w-14 rounded-full transition-all duration-300 ${active ? 'bg-accent/15 scale-100' : 'scale-90'} tab:w-10 tab:h-10 tab:scale-100 tab:bg-transparent`}>
                  <t.Icon size={22} />
                </span>
                {t.label}
              </NavLink>
              {/* iPad: le pagine di ogni scheda sempre in vista, senza cercarle nelle linguette */}
              {t.pages.length > 0 && (
                <div className="hidden tab:flex flex-col ml-[3.25rem] mb-1 border-l border-line">
                  {t.pages.map((p) => {
                    const on = loc.pathname === p.to || (p.to !== t.to && loc.pathname.startsWith(p.to + '/'));
                    return (
                      <Link key={p.to} to={p.to} className={`h-8 pl-3 flex items-center text-sm -ml-px border-l-2 ${on ? 'border-accent text-ink font-semibold' : 'border-transparent text-muted active:text-ink'}`}>
                        {p.label}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </nav>
  );
}
