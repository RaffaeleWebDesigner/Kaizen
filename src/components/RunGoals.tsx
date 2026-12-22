import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Card, NumInput, toast } from './ui';
import type { RunInfo, RunWatch, Session } from '../db';
import type { AppData } from '../lib/useData';
import { easyPace, fmtClock, fmtGoal, parseClock, runGoal, runGoals, watchFields, watchParts, type GoalKey, type RunGoal } from '../lib/runGoals';
import { fmtDate } from '../lib/dates';
import { chartTooltip } from '../pages/BodyPage';

const inputCls = 'w-full bg-surface2 border border-line rounded-xl px-3 min-h-[48px] tabular';

/** Campo minuti:secondi. Accetta anche la virgola. */
function ClockInput({ value, onChange, placeholder, min, max }: { value: number | null | undefined; onChange: (v: number | null) => void; placeholder: string; min: number; max: number }) {
  const show = value ? fmtClock(value) : '';
  const [text, setText] = useState(show);
  useEffect(() => setText(show), [show]);
  return (
    <input inputMode="decimal" className={inputCls} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        if (!text.trim()) return onChange(null);
        const v = parseClock(text);
        if (v === null || v < min || v > max) { toast(`Scrivi minuti e secondi, ${placeholder}`); setText(show); return; }
        onChange(v);
      }} />
  );
}

/** Numeri dell'Apple Watch da copiare a fine corsa. Tutti facoltativi. */
export function RunWatchCard({ run, onChange }: { run: RunInfo; onChange: (w: RunWatch) => void }) {
  const f = watchFields(run);
  if (!f.length) return null;
  const has = (k: (typeof f)[number]) => f.includes(k);
  const reps = has('reps') || has('short');
  const w = run.watch ?? {};
  const num = (k: 'km' | 'bpm' | 'sprint30', min: number, max: number, what: string) => (v: number | null) => {
    if (v !== null && (v < min || v > max)) { toast(`${what}: controlla il numero`); onChange({ ...w }); return; }
    onChange({ ...w, [k]: k === 'bpm' && v !== null ? Math.round(v) : v });
  };
  const pace = easyPace(run);
  return (
    <Card className="border-accent/50">
      <h2 className="font-bold">⌚ Numeri dell’Apple Watch</h2>
      <p className="text-sm text-muted mb-3">
        {has('easy') && 'Solo i 20 minuti facili, senza gli allunghi. Li trovi nell’app Fitness dell’iPhone.'}
        {reps && 'Il passo medio delle sole ripetute, non di tutta la corsa: guarda gli intervalli nell’app Fitness. '}
        {has('sprint') && 'Per i 30 metri l’orologio non basta: fatti un video, parti da fermo e tieni il migliore di 3.'}
      </p>
      <div className="grid grid-cols-2 gap-2">
        {has('easy') && (
          <>
            <label className="text-sm text-muted">Distanza (km)<NumInput value={w.km} placeholder="es. 3,2" onChange={num('km', 0.3, 45, 'Distanza')} /></label>
            <label className="text-sm text-muted">Tempo (min:sec)<ClockInput value={w.sec} placeholder="es. 20:00" min={120} max={18000} onChange={(sec) => onChange({ ...w, sec })} /></label>
          </>
        )}
        {reps && (
          <label className="text-sm text-muted">Passo al km<ClockInput value={w.pace} placeholder="es. 4:45" min={120} max={900} onChange={(p) => onChange({ ...w, pace: p })} /></label>
        )}
        {has('sprint') && (
          <label className="text-sm text-muted">30 m (secondi)<NumInput value={w.sprint30} placeholder="es. 4,60" onChange={num('sprint30', 3, 9, '30 metri')} /></label>
        )}
        {(has('easy') || reps) && <label className="text-sm text-muted">Battito medio<NumInput value={w.bpm} placeholder="es. 148" onChange={num('bpm', 60, 230, 'Battito')} /></label>}
        {pace && <div className="text-sm text-muted">Passo<div className="text-2xl font-black text-accent tabular leading-[48px]">{fmtClock(pace)}<span className="text-sm font-normal text-muted"> al km</span></div></div>}
      </div>
    </Card>
  );
}

const HOW: Record<RunGoal['key'], string> = {
  easy: 'Scrivi la prima corsa facile e l’obiettivo si calcola da solo.',
  reps: 'Si parte dalle prime ripetute del piano.',
  sprint: 'Si misura con un video nelle settimane 5, 8 e 12.',
};

function GoalRow({ g }: { g: RunGoal }) {
  if (!g.first || !g.last || g.target === null) {
    return <div className="py-2"><div className="font-semibold text-sm">{g.label}</div><div className="text-xs text-muted">{HOW[g.key]}</div></div>;
  }
  return (
    <div className="py-2">
      <div className="flex justify-between gap-2 text-sm">
        <span className="font-semibold">{g.label}</span>
        <b className={`tabular ${g.last.value < g.first.value ? 'text-accent' : ''}`}>{fmtGoal(g.key, g.last.value)}</b>
      </div>
      <div className="h-2 bg-line rounded-full overflow-hidden my-1.5"><div className="h-full bg-accent" style={{ width: `${g.pct}%` }} /></div>
      <div className="flex justify-between text-xs text-muted tabular">
        <span>partenza {fmtGoal(g.key, g.first.value)}</span>
        <span>obiettivo {fmtGoal(g.key, g.target)}</span>
      </div>
      {g.harder && <p className="text-xs text-minima mt-1">Più veloce, ma con il battito più alto ({g.last.bpm} contro {g.first.bpm}). Vale quando ci arrivi con lo stesso battito.</p>}
      {g.reached && <p className="text-xs text-accent mt-1">Obiettivo raggiunto.</p>}
    </div>
  );
}

export const RunGoalRows = ({ sessions }: { sessions: Session[] }) => (
  <div className="divide-y divide-line">{runGoals(sessions).map((g) => <GoalRow key={g.key} g={g} />)}</div>
);

/** A fine corsa: il numero di oggi rispetto all'obiettivo, o l'invito a scriverlo. */
export function RunResult({ session, sessions }: { session: Session; sessions: Session[] }) {
  const f = watchFields(session.run!);
  if (!f.length) return null;
  if (!watchParts(session.run!).length) {
    return <Link to={`/seduta/${session.id}`}><Card className="mb-3 border-accent/50"><div className="font-semibold">⌚ Scrivi i numeri dell’Apple Watch ›</div><div className="text-sm text-muted">Servono per vedere se stai diventando più veloce.</div></Card></Link>;
  }
  const keys = f.filter((k): k is GoalKey => k !== 'short');
  if (!keys.length) return null;
  return <Card className="mb-3 divide-y divide-line">{keys.map((k) => <GoalRow key={k} g={runGoal(sessions, k)} />)}</Card>;
}

/** Velocità nella pagina Progressi: obiettivi e andamento del passo facile. */
export function RunProgress({ data }: { data: AppData }) {
  const easy = runGoal(data.sessions, 'easy');
  if (!data.sessions.some((s) => s.run) && (!data.settings.athletic || data.settings.athletic.off)) return null;
  return (
    <Card>
      <h2 className="font-bold">Velocità di corsa</h2>
      <p className="text-sm text-muted">Obiettivi fino al 4 aprile, calcolati dalla tua prima misura.</p>
      <RunGoalRows sessions={data.sessions} />
      {easy.points.length >= 2 && (
        <>
          <div className="text-sm text-muted mt-3 mb-1">Passo della corsa facile (più in alto = più veloce)</div>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={easy.points.map((p) => ({ date: fmtDate(p.date), v: Math.round(p.value) }))} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                <CartesianGrid stroke="#2a2a2a" vertical={false} />
                <XAxis dataKey="date" stroke="#9a9a9a" fontSize={11} />
                <YAxis stroke="#9a9a9a" fontSize={11} reversed domain={['dataMin - 10', 'dataMax + 10']} tickFormatter={fmtClock} />
                <Tooltip {...chartTooltip} formatter={(v: number) => [`${fmtClock(v)} al km`, 'passo']} />
                <Line type="monotone" dataKey="v" stroke="#c6ff00" strokeWidth={3} dot={{ r: 4, fill: '#c6ff00' }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </Card>
  );
}
