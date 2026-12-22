import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Card, NumInput, toast } from './ui';
import type { RunInfo, RunStep, Session } from '../db';
import { RunWatchCard } from './RunGoals';
import { haptic, playBeep, playRestEnd, playSetDone, primeAudio } from '../lib/sound';
import { pauseRun, runMinutes, runSteps, runSummary, startStep, stepDone, tickRun, yoyoBeeps } from '../lib/run';

const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const TONE: Record<RunStep['kind'], string> = {
  warm: 'bg-surface border-line', cool: 'bg-surface border-line', easy: 'bg-surface border-accent/50', rest: 'bg-surface border-sky-400/50',
  sprint: 'bg-accent text-black border-accent', work: 'bg-accent text-black border-accent', test: 'bg-surface border-accent',
};
const NAME: Record<RunStep['kind'], string> = {
  warm: 'Riscaldamento', cool: 'Defaticamento', easy: 'Corsa facile', rest: 'Recupero', sprint: 'Sprint', work: 'Ripetuta', test: 'Test',
};

/** Corsa guidata: un passo alla volta, i passi a tempo vanno avanti da soli con il suono. */
export default function RunSession({ s, onChange }: { s: Session; onChange: (s: Session) => void }) {
  const run = s.run!;
  const live = s.status === 'in_progress' && !!s.startedAt;
  const [now, setNow] = useState(Date.now());
  const ref = useRef(s);
  ref.current = s;

  const set = (r: RunInfo) => onChange({ ...ref.current, run: r });

  useEffect(() => {
    if (run.endAt === null) return;
    const i = setInterval(() => {
      const t = Date.now();
      setNow(t);
      const cur = ref.current.run!;
      if (cur.endAt !== null && cur.endAt <= t) {
        // se il telefono si era bloccato a lungo, niente suono a sorpresa
        if (t - cur.endAt < 5000) { playRestEnd(); haptic([300, 150, 300]); }
        set(tickRun(cur, t));
      }
    }, 250);
    return () => clearInterval(i);
  }, [run.endAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const step = run.steps[run.idx];
  const next = run.steps[run.idx + 1];
  const left = !step?.sec ? 0 : run.endAt !== null ? run.endAt - now : run.leftMs ?? step.sec * 1000;
  const pct = step?.sec ? 100 - (left / (step.sec * 1000)) * 100 : 0;
  const advance = (done: boolean) => { primeAudio(); if (done) playSetDone(); setNow(Date.now()); set(stepDone(run, Date.now(), done)); };
  const untouched = run.steps.every((x) => !x.done) && run.endAt === null && run.leftMs === null;

  return (
    <div className="space-y-3">
      <Card>
        <div className="text-[11px] uppercase tracking-widest text-accent font-bold">{run.week ? `Corsa ${run.week} di 12` : 'Corsa facile'}</div>
        <div className="font-bold text-lg leading-tight">{runSummary(run.week, { ...run.opts, bike: run.bike })}</div>
        <p className="text-sm text-muted mt-1">
          Circa {runMinutes(run.steps)} minuti. {run.week > 1 ? 'Nelle ripetute riesci a dire solo due o tre parole, con lo stesso ritmo dalla prima all’ultima.' : 'Ritmo tranquillo: non deve stancarti.'} Tieni lo schermo acceso: se si blocca, il suono non parte.
        </p>
        {live && untouched && run.week > 0 && !run.opts?.reduced && (
          <Button className="w-full mt-3 text-sm" onClick={() => set({ ...run, bike: !run.bike, steps: runSteps(run.week, { ...run.opts, bike: !run.bike }) })}>
            {run.bike ? '🏃 Torna alla corsa' : '🚲 Piove o gambe a pezzi? Ripetute in cyclette'}
          </Button>
        )}
      </Card>

      {live && step && (
        <div className={`rounded-3xl border p-5 text-center ${TONE[step.kind]}`} data-testid="run-step">
          <div className="text-xs uppercase tracking-widest font-bold opacity-70">{NAME[step.kind]}</div>
          <div className="text-xl font-black leading-tight mt-1">{step.label}</div>
          {step.sec !== null && (
            <>
              <div className="text-7xl font-black tabular leading-none my-4">{mmss(left)}</div>
              <div className="h-2 rounded-full bg-black/20 overflow-hidden"><div className="h-full bg-current" style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} /></div>
            </>
          )}
          {step.kind === 'test' ? (
            <YoyoTest meters={run.meters} onMeters={(m) => set({ ...ref.current.run!, meters: m })} onDone={() => advance(true)} />
          ) : step.sec === null ? (
            <button className="mt-4 w-full h-16 rounded-2xl bg-black text-accent font-black text-xl active:scale-[0.97] transition" onClick={() => advance(true)}>Fatto</button>
          ) : (
            <button className="mt-4 w-full h-16 rounded-2xl bg-black text-accent font-black text-xl active:scale-[0.97] transition"
              onClick={() => { primeAudio(); setNow(Date.now()); set(run.endAt !== null ? pauseRun(run, Date.now()) : startStep(run, Date.now())); }}>
              {run.endAt !== null ? 'Pausa' : run.leftMs !== null ? 'Riprendi' : 'Via'}
            </button>
          )}
          <div className="flex justify-between items-center mt-3 text-sm">
            <span className="opacity-70 text-left">{next ? `Poi: ${next.label.split(':')[0].toLowerCase()}` : 'Ultimo passo'}</span>
            <button className="min-h-[44px] px-3 font-semibold underline" onClick={() => advance(step.kind === 'rest')}>Salta</button>
          </div>
        </div>
      )}
      {live && !step && (
        <Card className="border-accent/50 text-center">
          <div className="font-black text-xl">Corsa finita</div>
          <p className="text-sm text-muted">Bevi, cammina qualche minuto e chiudi con Fine seduta.</p>
        </Card>
      )}

      {(!live || !step) && <RunWatchCard run={run} onChange={(watch) => set({ ...ref.current.run!, watch })} />}

      <Card>
        <h2 className="font-bold mb-2">Passi</h2>
        <div className="space-y-1">
          {run.steps.map((x, i) => x.kind === 'rest' ? null : (
            <button key={i} className={`w-full flex items-center gap-2 text-left text-sm rounded-xl px-2 min-h-[44px] ${live && i === run.idx ? 'bg-accent/10 text-accent font-semibold' : ''}`}
              onClick={() => set({ ...run, steps: run.steps.map((y, j) => (j === i ? { ...y, done: !y.done } : y)) })} aria-pressed={x.done}>
              <span className={`w-6 h-6 rounded-full grid place-items-center text-xs shrink-0 ${x.done ? 'bg-accent text-black' : 'border border-line'}`}>{x.done ? '✓' : ''}</span>
              <span className={`flex-1 ${x.done ? 'text-muted' : ''}`}>{x.label.split(' (')[0]}</span>
              {x.sec && <span className="text-xs text-muted tabular">{mmss(x.sec * 1000)}</span>}
            </button>
          ))}
        </div>
        {!live && run.steps.some((x) => x.kind === 'test') && (
          <label className="block mt-3 text-sm text-muted">Metri del test Yo-Yo
            <NumInput value={run.meters} placeholder="es. 920" onChange={(m) => set({ ...run, meters: m })} />
          </label>
        )}
      </Card>
    </div>
  );
}

/** Yo-Yo intermittent recovery livello 1, con i segnali dati dall'app. */
function YoyoTest({ meters, onMeters, onDone }: { meters: number | null; onMeters: (m: number | null) => void; onDone: () => void }) {
  const beeps = useMemo(() => yoyoBeeps(), []);
  const [t0, setT0] = useState<number | null>(null);
  const [cur, setCur] = useState({ shuttle: 0, speed: 10, resting: true });
  const i = useRef(0);

  useEffect(() => {
    if (t0 === null) return;
    const h = setInterval(() => {
      const t = Date.now() - t0;
      while (i.current < beeps.length && beeps[i.current].at <= t) {
        const b = beeps[i.current++];
        if (t - b.at < 700) playBeep(b.kind === 'turn' ? 1 : 2);
        const following = b.kind === 'end' ? beeps[i.current] : null;
        setCur({ shuttle: b.shuttle, speed: following?.speed ?? b.speed, resting: b.kind === 'end' });
      }
    }, 40);
    return () => clearInterval(h);
  }, [t0, beeps]);

  // completate = navette chiuse con il segnale di fine
  const stop = () => {
    const done = beeps.slice(0, i.current).filter((b) => b.kind === 'end').length;
    onMeters(done * 40);
    setT0(null);
    toast(`${done * 40} metri: correggi se l’ultima navetta non era valida`);
  };

  if (t0 !== null) {
    return (
      <div className="mt-3">
        <div className="text-7xl font-black tabular leading-none my-3">{Math.max(0, cur.shuttle - (cur.resting ? 0 : 1)) * 40}<span className="text-2xl"> m</span></div>
        <div className="text-sm">{cur.shuttle === 0 ? 'Pronto…' : cur.resting ? 'Recupero, 10 secondi' : `Navetta ${cur.shuttle}`} · {String(cur.speed).replace('.', ',')} km/h</div>
        <button className="mt-4 w-full h-16 rounded-2xl bg-danger text-black font-black text-xl" onClick={stop}>Mi fermo</button>
      </div>
    );
  }
  return (
    <div className="mt-3 text-left">
      <ul className="text-sm space-y-1 list-disc pl-5 mb-3">
        <li>Metti due segni a 20 metri. Vai e torna: al primo segnale parti, al secondo giri, al terzo sei di nuovo alla partenza.</li>
        <li>Tra una navetta e l’altra hai 10 secondi. La velocità sale piano.</li>
        <li>Ti fermi quando arrivi in ritardo per la seconda volta.</li>
        <li>Appoggia il telefono vicino alla partenza, volume al massimo e tasto silenzioso spento.</li>
      </ul>
      <Button big variant="primary" className="w-full" onClick={() => { primeAudio(); i.current = 0; setCur({ shuttle: 0, speed: 10, resting: true }); setT0(Date.now() + 5000); }}>
        {meters === null ? 'Parti tra 5 secondi' : 'Rifai il test'}
      </Button>
      {meters !== null && (
        <>
          <label className="block mt-3 text-sm text-muted">Metri fatti
            <NumInput value={meters} onChange={onMeters} />
          </label>
          <Button className="w-full mt-3" onClick={onDone}>Salva e sciogli le gambe</Button>
        </>
      )}
    </div>
  );
}
