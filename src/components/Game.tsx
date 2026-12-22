import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { useData } from '../lib/useData';
import { weekStats } from '../lib/stats';
import { todayISO } from '../lib/dates';
import { levelTitle, markLevelSeen, seenLevel, xpSummary, XP, type XpSummary } from '../lib/xp';
import { playSessionDone } from '../lib/sound';
import { Confetti, CountUp } from './ui';

export function useXp(): XpSummary | null {
  const data = useData();
  const attempts = useLiveQuery(() => db.challengeAttempts.toArray(), []);
  if (!data || !attempts) return null;
  const weeks = weekStats(data.sessions, data.marks, data.settings.startDate, todayISO(), data.settings.weeklyGoal);
  return xpSummary(data.sessions, weeks, attempts);
}

const fmt = (n: number) => n.toLocaleString('it-IT');

/** Stemma del livello: esagono con il numero e l'anello dell'avanzamento. */
export function LevelBadge({ level, pct, size = 64 }: { level: number; pct: number; size?: number }) {
  const r = size / 2 - 3;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90 absolute inset-0" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#2a2a2a" strokeWidth={4} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#c6ff00" strokeWidth={4} fill="none" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: 'stroke-dashoffset 1s ease-out' }} />
      </svg>
      <div className="absolute inset-[7px] rounded-full bg-gradient-to-br from-accent to-[#6fa800] grid place-items-center text-black shadow-[0_0_24px_rgba(198,255,0,0.35)]">
        <div className="text-center leading-none">
          <div className="text-[8px] font-bold tracking-widest opacity-70">LV</div>
          <div className="font-black" style={{ fontSize: size * 0.32 }}>{level}</div>
        </div>
      </div>
    </div>
  );
}

/** Carta giocatore in cima a Oggi. */
export function PlayerCard({ seasonPoints }: { seasonPoints?: number | null }) {
  const x = useXp();
  if (!x) return null;
  const pct = x.into / x.need;
  return (
    <div className="rounded-3xl p-4 bg-gradient-to-br from-[#1a2205] via-surface to-surface border border-accent/25 flex items-center gap-4 kz-rise">
      <LevelBadge level={x.level} pct={pct} size={72} />
      <div className="flex-1 min-w-0">
        <div className="text-[11px] uppercase tracking-[0.2em] text-accent font-bold">Livello {x.level}</div>
        <div className="text-xl font-black leading-tight truncate">{x.title}</div>
        <div className="h-2.5 rounded-full bg-black/60 mt-2 overflow-hidden border border-line">
          <div className="h-full rounded-full bg-gradient-to-r from-accent to-[#eaff7a] kz-shine" style={{ width: `${Math.max(3, pct * 100)}%`, transition: 'width 1s ease-out' }} />
        </div>
        <div className="flex justify-between text-[11px] text-muted mt-1 tabular">
          <span><b className="text-ink"><CountUp value={x.xp} /></b> XP</span>
          <span>{fmt(x.need - x.into)} a {levelTitle(x.level + 1)}</span>
        </div>
      </div>
      {seasonPoints != null && (
        <Link to="/stagione" className="shrink-0 text-center bg-black/40 rounded-2xl px-2.5 py-2 border border-line active:scale-95 transition">
          <div className="text-lg font-black text-minima tabular leading-none">{seasonPoints}</div>
          <div className="text-[9px] text-muted mt-0.5">pt stagione</div>
        </Link>
      )}
    </div>
  );
}

/** Schermata "Livello su!": una volta per livello, su questo dispositivo. */
export function LevelUpOverlay() {
  const x = useXp();
  const [show, setShow] = useState<number | null>(null);
  useEffect(() => {
    if (!x) return;
    const seen = seenLevel();
    if (seen === null) { markLevelSeen(x.level); return; } // primo avvio: niente festa a sorpresa
    if (x.level > seen) { setShow(x.level); playSessionDone(); }
  }, [x?.level]);
  if (show === null) return null;
  const close = () => { markLevelSeen(show); setShow(null); };
  return (
    <div className="fixed inset-0 z-[70] bg-black/85 backdrop-blur grid place-items-center p-6" role="dialog" aria-modal="true" onClick={close}>
      <Confetti n={90} />
      <div className="text-center">
        <div className="text-xs uppercase tracking-[0.3em] text-accent font-bold kz-rise">Livello su</div>
        <div className="my-5 flex justify-center kz-pop"><LevelBadge level={show} pct={1} size={150} /></div>
        <div className="text-3xl font-black kz-rise">{levelTitle(show)}</div>
        <p className="text-muted mt-2 kz-rise">Ogni seduta ti ha portato qui. Avanti così.</p>
        <button className="mt-6 h-14 px-10 rounded-2xl bg-accent text-black font-black text-lg active:scale-95 transition" onClick={close}>Continua</button>
      </div>
    </div>
  );
}

/** XP guadagnati con una seduta, per la schermata di fine seduta. */
export function SessionXpCard({ sessionId }: { sessionId: number }) {
  const x = useXp();
  const [go, setGo] = useState(false);
  useEffect(() => { const t = setTimeout(() => setGo(true), 400); return () => clearTimeout(t); }, []);
  if (!x) return null;
  const s = x.bySession.find((b) => b.sessionId === sessionId);
  if (!s) return null;
  const before = x.xp - s.total;
  const lvBefore = x.level - (before < x.xp - x.into ? 1 : 0);
  const pctNow = x.into / x.need;
  const pctBefore = lvBefore < x.level ? 0 : Math.max(0, (x.into - s.total) / x.need);
  const rows = [
    { l: s.kind === 'MIN' ? 'Seduta minima: ti sei presentato' : 'Seduta completata', v: s.base },
    ...(s.sets ? [{ l: `${s.sets} serie fatte`, v: s.sets * XP.set }] : []), // la corsa non ha serie
    ...s.records.map((r) => ({ l: `🔥 Record: ${r}`, v: XP.record })),
  ];
  return (
    <div className="rounded-3xl p-4 bg-surface border border-accent/30 mb-3">
      <div className="flex items-center gap-3">
        <LevelBadge level={x.level} pct={go ? pctNow : pctBefore} size={56} />
        <div className="flex-1">
          <div className="text-3xl font-black text-accent">+<CountUp value={s.total} ms={1200} /> XP</div>
          <div className="text-xs text-muted">{lvBefore < x.level ? `Sei salito al livello ${x.level}: ${x.title}!` : `Livello ${x.level} · ${x.title} · ${fmt(x.need - x.into)} al prossimo`}</div>
        </div>
      </div>
      <div className="mt-3 space-y-1">
        {rows.map((r, i) => (
          <div key={i} className="flex justify-between text-sm kz-rise" style={{ animationDelay: `${0.3 + i * 0.15}s` }}>
            <span className="text-muted">{r.l}</span><span className="font-bold tabular">+{r.v}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
