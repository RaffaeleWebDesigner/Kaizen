import { Link } from 'react-router-dom';
import { BossSvg } from '../components/Characters';
import { BOSSES } from '../lib/season';

const MOVE = ['tira pugni', 'corre a tutta', 'ti guarda sicuro', 'palleggia e tira', 'alza la coppa'];

/** Solo anteprima: i 5 boss in grande, per vedere le animazioni. */
export default function BossGallery() {
  return (
    <div className="pb-nav p-4 space-y-3">
      <h1 className="text-2xl font-black pt-2">I 5 boss</h1>
      <p className="text-sm text-muted">Ognuno con la sua mossa. In basso a destra: come appare quando lo batti.</p>
      {BOSSES.map((b, i) => (
        <div key={b.n} className="rounded-3xl bg-surface border border-line p-4 flex items-center gap-4">
          <BossSvg n={b.n} state="open" size={150} />
          <div className="flex-1 min-w-0">
            <div className="text-xs uppercase tracking-widest text-muted">Settimana {b.week}</div>
            <div className="text-xl font-black leading-tight">{b.name}</div>
            <div className="text-sm text-accent font-semibold">{MOVE[i]}</div>
            <div className="mt-2 opacity-80"><BossSvg n={b.n} state="beaten" size={56} /></div>
          </div>
        </div>
      ))}
      <Link to="/stagione" className="block text-center text-accent font-semibold py-3">Vai alla Stagione ›</Link>
    </div>
  );
}
