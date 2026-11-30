import { Link } from 'react-router-dom';
import { Card } from '../components/ui';
import { IconChevron } from '../components/icons';
import { useSync } from '../sync';
import { useData } from '../lib/useData';
import { doneSessions } from '../lib/stats';
import { fmtDateFull } from '../lib/dates';

const GROUPS = [
  {
    title: 'Allenamento',
    items: [
      { to: '/suoni', icon: '🔊', title: 'Suoni', text: 'Clacson, fischietto o campana a fine recupero' },
      { to: '/promemoria', icon: '⏰', title: 'Promemoria e piano', text: 'Giorni di palestra e "se… allora" nel calendario del telefono' },
      { to: '/attrezzatura', icon: '🏋️', title: 'Attrezzatura', text: 'Dischi, bilancieri e pacco pesi' },
    ],
  },
  {
    title: 'Alimentazione',
    items: [
      { to: '/integratori', icon: '💊', title: 'Proteine e creatina', text: 'Quante proteine ti servono e le compresse di ogni giorno' },
    ],
  },
  {
    title: 'Motivazione',
    items: [
      { to: '/lettera', icon: '✉️', title: 'Lettera del giorno 1', text: 'Te la rimostro quando ti fermi troppo' },
    ],
  },
  {
    title: 'Dati',
    items: [
      { to: '/account', icon: '🔄', title: 'Account e sincronizzazione', text: 'Stessi progressi su iPhone e PC' },
      { to: '/dati', icon: '💾', title: 'Dati e backup', text: 'Riepilogo per il coach, JSON, CSV' },
      { to: '/impostazioni', icon: '⚙️', title: 'Impostazioni', text: 'Obiettivo settimanale, soglie rank' },
    ],
  },
];

export default function MorePage() {
  const sync = useSync();
  const data = useData();
  const done = data ? doneSessions(data.sessions).length : 0;
  return (
    <div className="pb-nav">
      <header className="sticky top-0 z-20 bg-bg/90 backdrop-blur-xl border-b border-line pt-safe"><h1 className="h-14 px-4 flex items-center text-2xl font-bold tracking-tight">Tu</h1></header>
      <div className="p-4 space-y-4">
        <Card className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-accent text-black grid place-items-center text-2xl font-black shrink-0">K</div>
          <div className="min-w-0">
            <div className="font-bold truncate">{sync.email ?? 'Metodo Kaizen'}</div>
            <div className="text-sm text-muted">
              {done} sedute{data ? ` dal ${fmtDateFull(data.settings.startDate)}` : ''}
            </div>
            <div className={`text-xs mt-0.5 ${sync.phase === 'ok' ? 'text-accent' : 'text-muted'}`}>
              {sync.phase === 'ok' ? '● sincronizzato' : sync.phase === 'error' ? '● errore di sincronizzazione' : sync.phase === 'signedOut' || sync.phase === 'notLinked' ? '○ solo su questo dispositivo' : ''}
            </div>
          </div>
        </Card>
        {GROUPS.map((g) => (
          <section key={g.title}>
            <h2 className="text-xs uppercase tracking-widest text-muted px-1 mb-2">{g.title}</h2>
            <Card className="p-0 divide-y divide-line overflow-hidden">
              {g.items.map((i) => (
                <Link key={i.to} to={i.to} className="flex items-center gap-3 px-4 min-h-[64px] active:bg-surface2">
                  <span className="text-xl w-8 text-center" aria-hidden>{i.icon}</span>
                  <div className="flex-1 min-w-0 py-2">
                    <div className="font-semibold">{i.title}</div>
                    <div className="text-xs text-muted">{i.text}</div>
                  </div>
                  <IconChevron size={18} className="text-muted" />
                </Link>
              ))}
            </Card>
          </section>
        ))}
        <Card>
          <p className="font-semibold mb-1">Le due regole</p>
          <p className="text-sm text-muted"><b className="text-ink">Kaizen decide quanto:</b> +1 ripetizione o il carico più piccolo possibile, sempre 2-3 ripetizioni di margine, 30-45 minuti.</p>
          <p className="text-sm text-muted mt-1"><b className="text-ink">Presentarsi decide se:</b> si va sempre. Nei giorni no c’è la seduta minima, e conta.</p>
        </Card>
      </div>
    </div>
  );
}
