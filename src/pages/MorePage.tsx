import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MENU, mostUsed, searchMenu, type MenuItem } from '../lib/menu';
import { Card } from '../components/ui';
import { IconChevron, IconSearch } from '../components/icons';
import { useSync } from '../sync';
import { useData } from '../lib/useData';
import { doneSessions } from '../lib/stats';
import { fmtDateFull } from '../lib/dates';

export default function MorePage() {
  const sync = useSync();
  const data = useData();
  const done = data ? doneSessions(data.sessions).length : 0;
  const [params] = useSearchParams();
  const [q, setQ] = useState('');
  const found = useMemo(() => searchMenu(q), [q]);
  const top = useMemo(() => mostUsed(4), []);
  return (
    <div className="pb-nav">
      <header className="sticky top-0 z-20 bg-bg/90 backdrop-blur-xl border-b border-line pt-safe"><h1 className="h-14 px-4 flex items-center text-2xl font-bold tracking-tight">Menu</h1>
        <div className="px-4 pb-3">
          <label className="flex items-center gap-2 h-11 px-3 rounded-2xl bg-surface2 border border-line focus-within:border-accent">
            <IconSearch size={18} className="text-muted shrink-0" />
            <input type="text" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} autoFocus={params.has('cerca')} placeholder="Cerca: peso, creatina, esercizi…"
              className="flex-1 min-w-0 bg-transparent outline-none text-base placeholder:text-muted" aria-label="Cerca una pagina" />
            {q && <button className="text-muted text-sm px-1" onClick={() => setQ('')}>Annulla</button>}
          </label>
        </div>
      </header>
      <div className="p-4 space-y-4">
        {q.trim() ? (
          found.length ? (
            <section>
              <h2 className="text-xs uppercase tracking-widest text-muted px-1 mb-2">Risultati</h2>
              <List items={found} />
            </section>
          ) : (
            <p className="text-center text-muted py-10">Nessuna pagina per “{q}”.</p>
          )
        ) : (
          <>
            {top.length > 0 && (
              <section>
                <h2 className="text-xs uppercase tracking-widest text-muted px-1 mb-2">Le più usate</h2>
                <div className="grid grid-cols-2 gap-2 tab:grid-cols-4">
                  {top.map((i) => (
                    <Link key={i.to} to={i.to} className="bg-surface border border-line rounded-3xl p-3 min-h-[84px] flex flex-col justify-between active:scale-[0.97] transition">
                      <span className="text-2xl" aria-hidden>{i.icon}</span>
                      <span className="font-semibold text-sm leading-tight">{i.title}</span>
                    </Link>
                  ))}
                </div>
              </section>
            )}
            <div className="space-y-4 wide:grid wide:grid-cols-2 wide:gap-4 wide:space-y-0">
              {MENU.map((g) => (
                <section key={g.title}>
                  <h2 className="text-xs uppercase tracking-widest text-muted px-1 mb-2">{g.title}</h2>
                  <List items={g.items} />
                </section>
              ))}
            </div>
            <Link to="/account" className="block">
              <Card className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-accent text-black grid place-items-center text-xl font-black shrink-0">K</div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold truncate">{sync.email ?? 'Metodo Kaizen'}</div>
                  <div className="text-sm text-muted">
                    {done} sedute{data ? ` dal ${fmtDateFull(data.settings.startDate)}` : ''}
                  </div>
                  <div className={`text-xs mt-0.5 ${sync.phase === 'ok' ? 'text-accent' : 'text-muted'}`}>
                    {sync.phase === 'ok' ? '● sincronizzato' : sync.phase === 'error' ? '● errore di sincronizzazione' : sync.phase === 'signedOut' || sync.phase === 'notLinked' ? '○ solo su questo dispositivo' : ''}
                  </div>
                </div>
                <IconChevron size={18} className="text-muted" />
              </Card>
            </Link>
          </>
        )}
        {!q.trim() && <Card>
          <p className="font-semibold mb-1">Le due regole</p>
          <p className="text-sm text-muted"><b className="text-ink">Kaizen decide quanto:</b> +1 ripetizione o il carico più piccolo possibile, sempre 2-3 ripetizioni di margine, 30-45 minuti.</p>
          <p className="text-sm text-muted mt-1"><b className="text-ink">Presentarsi decide se:</b> si va sempre. Nei giorni no c’è la seduta minima, e conta.</p>
        </Card>}
      </div>
    </div>
  );
}

function List({ items }: { items: MenuItem[] }) {
  return (
    <Card className="p-0 divide-y divide-line overflow-hidden">
      {items.map((i) => (
        <Link key={i.to} to={i.to} className="flex items-center gap-3 px-4 min-h-[60px] active:bg-surface2">
          <span className="text-xl w-8 text-center" aria-hidden>{i.icon}</span>
          <div className="flex-1 min-w-0 py-2">
            <div className="font-semibold">{i.title}</div>
            <div className="text-xs text-muted">{i.text}</div>
          </div>
          <IconChevron size={18} className="text-muted" />
        </Link>
      ))}
    </Card>
  );
}
