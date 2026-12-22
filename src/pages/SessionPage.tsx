import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Button, Card, Chips, Confirm, Field, Header, NumInput, Sheet, Stepper, inputCls, toast } from '../components/ui';
import PlateCalc from '../components/PlateCalc';
import ExerciseGuide from '../components/ExerciseGuide';
import { setSetting } from '../lib/settings';
import { syncDerived } from '../lib/derived';
import RestTimer, { primeAudio, type TimerState } from '../components/RestTimer';
import { haptic, playSessionDone, playSetDone } from '../lib/sound';
import { ExercisePicker } from './TemplateEdit';
import { db, GROUP_LABEL, KIND_LABEL, type ExerciseLog, type Session } from '../db';
import { sessionTitle } from '../lib/extraSession';
import RunSession from '../components/RunSession';
import { AthleticHint } from '../components/AthleticCard';
import { athleticOn } from '../lib/athleticPlan';
import { runMinutes } from '../lib/run';
import { ExtraWhy } from '../components/ExtraSession';
import { useData, type AppData } from '../lib/useData';
import { lastLogOf } from '../lib/progression';
import { buildLog } from '../lib/sessionUtils';
import { fmtLoad, fmtLoadFull, fmtNum, fmtReps } from '../lib/units';
import { fmtDate, fmtDateLong } from '../lib/dates';
import { HEAVY_LEG_SETS, legWarningFor, logLegSets } from '../lib/football';

export default function SessionPage() {
  const { id } = useParams();
  const shoes = new URLSearchParams(useLocation().search).has('scarpe');
  const nav = useNavigate();
  const data = useData();
  const [s, setS] = useState<Session | null>(null);
  const [timer, setTimer] = useState<TimerState | null>(null);
  const [picker, setPicker] = useState(false);
  const [finish, setFinish] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [painFor, setPainFor] = useState<string | null>(null);
  const [legDismissed, setLegDismissed] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    db.sessions.get(Number(id)).then((x) => setS(x ?? null));
  }, [id]);

  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(i);
  }, []);

  // schermo sempre acceso durante la seduta
  useEffect(() => {
    let lock: any = null;
    const req = async () => {
      try { lock = await (navigator as any).wakeLock?.request('screen'); } catch { /* non supportato */ }
    };
    req();
    const vis = () => document.visibilityState === 'visible' && req();
    document.addEventListener('visibilitychange', vis);
    return () => { document.removeEventListener('visibilitychange', vis); lock?.release?.(); };
  }, []);

  const persist = (next: Session) => {
    setS(next);
    db.sessions.put(next);
  };

  if (!data || !s) return null;
  const isLive = s.status === 'in_progress' && s.startedAt;
  const elapsedMin = s.startedAt ? Math.floor((now - s.startedAt) / 60000) : null;

  const updateLog = (uid: string, patch: Partial<ExerciseLog>) =>
    persist({ ...s, exercises: s.exercises.map((e) => (e.uid === uid ? { ...e, ...patch } : e)) });

  const history = data.sessions.filter((x) => x.id !== s.id && x.date <= s.date);
  const legReason = legWarningFor(s.date, data.matches, data.settings);
  const showLeg = !legDismissed && !s.check && legReason && s.kind !== 'MIN' && logLegSets(s.exercises) >= HEAVY_LEG_SETS && s.status === 'in_progress';

  // il piano di forza ha recuperi lunghi: l'avviso sul tempo arriva dopo
  const longMin = s.run ? runMinutes(s.run.steps) + 15 : athleticOn(data.settings, s.date) ? 65 : 45;

  const startRest = (log: ExerciseLog) => {
    primeAudio();
    setTimer({ endAt: Date.now() + log.restSec * 1000, total: log.restSec, label: log.name });
  };

  const addExercise = async (exId: number) => {
    setPicker(false);
    const ex = data.exById.get(exId)!;
    const log = await buildLog(ex, s.date, undefined, history);
    persist({ ...s, exercises: [...s.exercises, log] });
  };

  const substitute = async (uid: string, exId: number, forPain = true) => {
    const ex = data.exById.get(exId)!;
    const log = await buildLog(ex, s.date, undefined, history);
    const idx = s.exercises.findIndex((e) => e.uid === uid);
    const old = s.exercises[idx];
    const untouched = forPain ? false : old.sets.every((x) => !x.done);
    const exercises = untouched
      ? s.exercises.filter((e) => e.uid !== uid)
      : s.exercises.map((e) => (e.uid === uid ? { ...e, stopped: true, pain: forPain ? true : e.pain } : e));
    if (untouched) exercises.splice(idx, 0, log);
    else exercises.splice(idx + 1, 0, log);
    persist({ ...s, exercises });
    setPainFor(null);
    toast(`Sostituito con ${ex.name}`);
  };

  return (
    <div className="pb-40">
      <Header
        title={sessionTitle(s, KIND_LABEL[s.kind])}
        back="/"
        right={
          <div className="text-right pr-2">
            {elapsedMin !== null && s.status === 'in_progress' ? (
              <div className="text-sm tabular"><span className="text-muted">tempo</span> <b>{elapsedMin}′</b></div>
            ) : (
              <div className="text-xs text-muted">{fmtDate(s.date)}</div>
            )}
          </div>
        }
      />
      {/* iPad in orizzontale: a sinistra gli esercizi, a destra timer grande e guida dell'esercizio in corso */}
      <div className={s.run ? 'wide:max-w-2xl wide:mx-auto' : "wide:grid wide:grid-cols-[minmax(0,1fr)_400px] wide:gap-2 wide:items-start"}>
      <div className="p-4 space-y-3">
        {shoes && isLive && s.kind === 'MIN' && (
          <Card className="border-accent/50">
            <div className="font-bold">👟 Scarpe messe. Il più è fatto.</div>
            <div className="text-sm text-muted">Fai il primo esercizio, poi decidi. Anche se ti fermi qui, la seduta conta.</div>
          </Card>
        )}
        {s.extra && <ExtraWhy info={s.extra} />}
        {!isLive && <p className="text-sm text-muted">{s.status === 'done' ? 'Stai modificando una seduta salvata' : 'Seduta registrata a posteriori'} · {fmtDateLong(s.date)}</p>}
        {isLive && elapsedMin !== null && elapsedMin >= longMin && (
          <Card className="border-accent/50">
            <p className="text-sm">Sei a {elapsedMin} minuti. La seduta ideale sta sotto i {longMin}: chiudi qui senza rimpianti, il resto è per la prossima volta.</p>
          </Card>
        )}
        {showLeg && (
          <Card className="border-minima/60">
            <p className="font-semibold text-minima mb-1">Gambe pesanti sconsigliate oggi</p>
            <p className="text-sm text-muted mb-3">{legReason} Meglio fare solo la parte alta e arrivare fresco in campo.</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="minima" onClick={() => { persist({ ...s, exercises: s.exercises.filter((e) => e.group !== 'gambe') }); toast('Esercizi di gambe tolti'); }}>Togli le gambe</Button>
              <Button onClick={() => setLegDismissed(true)}>Tengo così</Button>
            </div>
          </Card>
        )}

        {!s.run && <AthleticHint data={data} date={s.date} kind={s.kind} check={s.check} />}
        {s.run && <RunSession s={s} onChange={persist} />}
        {!s.run && s.exercises.length === 0 && (
          <Card><p className="text-muted">Nessun esercizio. Aggiungine uno qui sotto.</p></Card>
        )}

        {s.exercises.map((log) => (
          <div key={log.uid} id={`ex-${log.uid}`} className="scroll-mt-24">
          <ExerciseCard
            log={log}
            data={data}
            history={history}
            sessionDate={s.date}
            onChange={(p) => updateLog(log.uid, p)}
            onRemove={() => persist({ ...s, exercises: s.exercises.filter((e) => e.uid !== log.uid) })}
            onRest={() => startRest(log)}
            onSetDone={() => { playSetDone(); haptic(20); startRest(log); }}
            onPain={() => setPainFor(log.uid)}
            onSubstitute={(exId) => substitute(log.uid, exId, false)}
          />
          </div>
        ))}

        {!s.run && <Button big className="w-full" onClick={() => setPicker(true)}>+ Aggiungi esercizio</Button>}

        <Field label="Note generali sulla seduta">
          <NotesBox value={s.notes} onSave={(notes) => persist({ ...s, notes })} />
        </Field>

        <Button big variant="primary" className="w-full" onClick={() => setFinish(true)}>
          {s.status === 'done' ? 'Salva modifiche' : 'Fine seduta'}
        </Button>
        <Button variant="ghost" className="w-full" onClick={() => setDiscard(true)}>Elimina seduta</Button>
      </div>
      {!s.run && <SidePanel s={s} data={data} history={history} timer={timer} setTimer={setTimer} onRest={startRest} elapsedMin={elapsedMin} />}
      </div>

      <RestTimer timer={timer} onChange={setTimer} />
      <ExercisePicker open={picker} onClose={() => setPicker(false)} onPick={addExercise} />
      <PainSheet log={s.exercises.find((e) => e.uid === painFor) ?? null} data={data} onClose={() => setPainFor(null)} onSubstitute={substitute}
        onStop={(uid) => { updateLog(uid, { stopped: true, pain: true }); setPainFor(null); }} />
      <FinishSheet open={finish} session={s} elapsedMin={elapsedMin} onClose={() => setFinish(false)}
        onSave={async (patch) => {
          const wasDone = s.status === 'done';
          const next: Session = { ...s, ...patch, status: 'done', endedAt: s.endedAt ?? Date.now() };
          await db.sessions.put(next);
          await syncDerived();
          setFinish(false);
          if (wasDone) { toast('Modifiche salvate'); nav(-1); } else { playSessionDone(); haptic([30, 60, 30]); nav(`/fatta/${s.id}`, { replace: true }); }
        }} />
      <Confirm open={discard} onClose={() => setDiscard(false)} danger title="Eliminare la seduta?" confirmLabel="Elimina"
        text="La seduta verrà cancellata e non conterà nel barattolo."
        onConfirm={async () => { await db.sessions.delete(s.id!); nav('/', { replace: true }); }} />
    </div>
  );
}

function NotesBox({ value, onSave, placeholder }: { value: string; onSave: (v: string) => void; placeholder?: string }) {
  const [t, setT] = useState(value);
  useEffect(() => setT(value), [value]);
  return <textarea className={`${inputCls} py-2 min-h-[72px]`} value={t} placeholder={placeholder} onChange={(e) => setT(e.target.value)} onBlur={() => t !== value && onSave(t)} />;
}

function summary(sets: ExerciseLog['sets'], ex: Pick<ExerciseLog, 'type' | 'unit' | 'isBarbell' | 'barWeight' | 'stackStep' | 'perHand' | 'bodyweight'>) {
  if (!sets.length) return '—';
  const same = sets.every((x) => x.reps === sets[0].reps && x.load === sets[0].load);
  if (same) return `${sets.length}×${fmtReps(ex, sets[0].reps)}${fmtLoad(ex, sets[0].load) ? ` · ${fmtLoad(ex, sets[0].load)}` : ''}`;
  return sets.map((x) => `${fmtReps(ex, x.reps)}${x.load ? `@${fmtNum(x.load, 2)}` : ''}`).join(', ') + ` ${ex.type === 'time' ? '' : ex.unit}`;
}

/** Solo iPad in orizzontale: timer gigante, esercizio in corso con ultima volta e guida, elenco esercizi. */
function SidePanel({ s, data, history, timer, setTimer, onRest, elapsedMin }: {
  s: Session; data: AppData; history: Session[]; timer: TimerState | null; setTimer: (t: TimerState | null) => void;
  onRest: (log: ExerciseLog) => void; elapsedMin: number | null;
}) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!timer) return;
    const i = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(i);
  }, [timer]);
  const isDone = (e: ExerciseLog) => e.sets.length > 0 && e.sets.every((x) => x.done);
  const cur = s.exercises.find((e) => !e.stopped && !isDone(e));
  const prev = cur ? lastLogOf(history, cur.exerciseId) : null;
  const left = timer ? Math.max(0, Math.ceil((timer.endAt - now) / 1000)) : 0;
  const over = !!timer && left === 0;
  const pct = timer ? Math.min(1, (timer.total - left) / timer.total) : 0;
  const R = 92, C = 2 * Math.PI * R;
  const doneCount = s.exercises.filter(isDone).length;
  const setIdx = cur ? cur.sets.findIndex((x) => !x.done) : -1;
  const nextSet = cur && setIdx >= 0 ? cur.sets[setIdx] : null;
  return (
    <aside className="hidden wide:block sticky top-[calc(env(safe-area-inset-top)+4.5rem)] py-4 pr-4 space-y-3 max-h-[calc(100vh-5rem)] overflow-y-auto no-scrollbar">
      <div className={`rounded-3xl border p-5 text-center ${over ? 'bg-accent text-black border-accent kz-flash' : 'bg-surface border-line'}`}>
        <div className={`text-xs uppercase tracking-widest font-bold ${over ? '' : 'text-muted'}`}>
          {timer ? (over ? 'Recupero finito' : `Recupero · ${timer.label}`) : 'Recupero'}
        </div>
        <div className="relative w-[220px] h-[220px] mx-auto my-2">
          <svg viewBox="0 0 220 220" className="absolute inset-0 -rotate-90">
            <circle cx="110" cy="110" r={R} fill="none" stroke={over ? '#00000033' : '#2a2a2a'} strokeWidth="14" />
            {timer && !over && <circle cx="110" cy="110" r={R} fill="none" stroke="#c6ff00" strokeWidth="14" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} className="transition-all duration-300" />}
          </svg>
          <div className="absolute inset-0 grid place-items-center">
            <div className="text-7xl font-black tabular leading-none">
              {timer ? (over ? 'Vai!' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`) : cur ? `${cur.restSec}"` : '—'}
            </div>
          </div>
        </div>
        {timer ? (
          <div className="grid grid-cols-2 gap-2">
            {!over && <button className="h-14 rounded-2xl bg-surface2 border border-line text-lg font-semibold active:scale-95 transition" onClick={() => setTimer({ ...timer, endAt: timer.endAt + 15000, total: timer.total + 15 })}>+15"</button>}
            <button className={`h-14 rounded-2xl text-lg font-bold active:scale-95 transition ${over ? 'col-span-2 bg-black text-accent' : 'bg-surface2 border border-line'}`} onClick={() => setTimer(null)}>{over ? 'Ok, prossima serie' : 'Stop'}</button>
          </div>
        ) : cur ? (
          <button className="w-full h-14 rounded-2xl bg-surface2 border border-line text-lg font-semibold active:scale-95 transition" onClick={() => onRest(cur)}>⏱ Avvia recupero</button>
        ) : null}
        {!timer && <p className="text-xs text-muted mt-2">Parte da solo quando segni ✓ una serie.</p>}
      </div>

      {cur ? (
        <Card>
          <div className="text-[11px] uppercase tracking-widest text-accent font-bold">Adesso</div>
          <div className="font-black text-2xl leading-tight">{cur.name}</div>
          {nextSet && (
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-sm text-muted">Serie {setIdx + 1} di {cur.sets.length}</span>
              <span className="text-xl font-bold tabular">{fmtReps(cur, nextSet.reps)}{fmtLoad(cur, nextSet.load) ? ` · ${fmtLoad(cur, nextSet.load)}` : ''}</span>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2 text-sm mt-3">
            <div className="bg-surface2 rounded-xl p-2">
              <div className="text-[11px] uppercase text-muted">Ultima volta</div>
              <div className="font-semibold">{prev ? summary(prev.log.sets, prev.log) : 'mai fatto'}</div>
              {prev && <div className="text-[11px] text-muted">{fmtDate(prev.session.date)}{prev.log.rir !== null ? ` · RIR ${prev.log.rir}` : ''}</div>}
            </div>
            <div className="bg-accent/10 border border-accent/30 rounded-xl p-2">
              <div className="text-[11px] uppercase text-accent">Obiettivo oggi</div>
              <div className="font-semibold">{cur.target ? summary(Array.from({ length: cur.target.sets }, () => ({ reps: cur.target!.reps, load: cur.target!.load, done: false })), cur) : '—'}</div>
            </div>
          </div>
          {cur.cues.length > 0 && (
            <ul className="text-sm mt-3 space-y-1">
              {cur.cues.map((c, i) => <li key={i} className="flex gap-2"><span className="text-accent">›</span>{c}</li>)}
            </ul>
          )}
          <div className="mt-3"><ExerciseGuide key={cur.uid} ex={data.exById.get(cur.exerciseId)} open /></div>
        </Card>
      ) : s.exercises.length > 0 ? (
        <Card className="border-accent/50 text-center">
          <div className="text-3xl">💪</div>
          <div className="font-black text-xl">Tutti gli esercizi fatti</div>
          <p className="text-sm text-muted">Chiudi con Fine seduta.</p>
        </Card>
      ) : null}

      <Card>
        <div className="flex justify-between items-baseline mb-2">
          <h2 className="font-bold">Esercizi</h2>
          <span className="text-sm text-muted tabular">{doneCount}/{s.exercises.length}{elapsedMin !== null ? ` · ${elapsedMin}′` : ''}</span>
        </div>
        <div className="space-y-1">
          {s.exercises.map((e) => (
            <button key={e.uid} className={`w-full flex items-center gap-2 text-left text-sm rounded-xl px-2 min-h-[40px] active:bg-surface2 ${e === cur ? 'bg-accent/10 text-accent font-semibold' : ''}`}
              onClick={() => document.getElementById(`ex-${e.uid}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
              <span className={`w-5 h-5 rounded-full grid place-items-center text-[11px] shrink-0 ${isDone(e) ? 'bg-accent text-black' : 'border border-line'}`}>{isDone(e) ? '✓' : ''}</span>
              <span className={`flex-1 truncate ${isDone(e) ? 'text-muted line-through' : ''}`}>{e.name}</span>
              <span className="text-xs text-muted tabular">{e.sets.filter((x) => x.done).length}/{e.sets.length}</span>
            </button>
          ))}
        </div>
      </Card>
    </aside>
  );
}

function ExerciseCard({ log, data, history, sessionDate, onChange, onRemove, onRest, onSetDone, onPain, onSubstitute }: {
  log: ExerciseLog; data: AppData; history: Session[]; sessionDate: string;
  onChange: (p: Partial<ExerciseLog>) => void; onRemove: () => void; onRest: () => void; onSetDone: () => void; onPain: () => void;
  onSubstitute: (exId: number) => void;
}) {
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [plates, setPlates] = useState(false);
  const subs = (data.exById.get(log.exerciseId)?.substituteIds ?? []).map((id) => data.exById.get(id)).filter((x) => x && !x.archived);
  const stalled = log.target?.kind === 'deload' || log.target?.advice === 'substitute';
  const prev = useMemo(() => lastLogOf(history.filter((h) => h.date <= sessionDate), log.exerciseId), [history, sessionDate, log.exerciseId]);
  const allDone = log.sets.length > 0 && log.sets.every((x) => x.done);
  const [open, setOpen] = useState(!allDone);
  const wasDone = useRef(allDone);
  useEffect(() => {
    if (allDone && !wasDone.current) setOpen(false);
    wasDone.current = allDone;
  }, [allDone]);

  const step = log.stackStep || log.increment || 1;
  const t = log.target;
  const setSet = (i: number, patch: Partial<ExerciseLog['sets'][number]>) => onChange({ sets: log.sets.map((x, j) => (j === i ? { ...x, ...patch } : x)) });


  return (
    <Card className={`${log.pain ? 'border-danger/60' : allDone ? 'border-accent/40' : ''} ${log.stopped ? 'opacity-70' : ''}`}>
      <button className="w-full text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <div className="flex items-start gap-3">
          <div className={`w-8 h-8 rounded-full grid place-items-center shrink-0 mt-0.5 ${allDone ? 'bg-accent text-black' : 'border-2 border-line'}`}>{allDone ? '✓' : ''}</div>
          <div className="flex-1 min-w-0">
            <div className="font-bold text-lg leading-tight">{log.name}</div>
            <div className="text-xs text-muted">{GROUP_LABEL[log.group]} · fascia {log.repMin}-{log.repMax}{log.type === 'time' ? '"' : ''} · recupero {log.restSec}"</div>
            {log.stopped && <div className="text-xs text-danger mt-1">Interrotto per dolore</div>}
          </div>
          <span className="text-muted text-xl">{open ? '–' : '+'}</span>
        </div>
      </button>

      {open && (
        <div className="mt-3">
          <div className="grid grid-cols-2 gap-2 text-sm mb-3">
            <div className="bg-surface2 rounded-xl p-2">
              <div className="text-[11px] uppercase text-muted">Ultima volta</div>
              <div className="font-semibold">{prev ? summary(prev.log.sets, prev.log) : 'mai fatto'}</div>
              {prev && <div className="text-[11px] text-muted">{fmtDate(prev.session.date)}{prev.log.rir !== null ? ` · RIR ${prev.log.rir}` : ''}{prev.log.pain ? ' · dolore' : ''}</div>}
            </div>
            <div className="bg-accent/10 border border-accent/30 rounded-xl p-2">
              <div className="text-[11px] uppercase text-accent">Obiettivo oggi</div>
              <div className="font-semibold">{t ? summary(Array.from({ length: t.sets }, () => ({ reps: t.reps, load: t.load, done: false })), log) : '—'}</div>
            </div>
          </div>
          {stalled && <span className="inline-block text-xs font-bold uppercase tracking-wide bg-minima/20 text-minima rounded-full px-2 py-1 mb-2">In stallo</span>}
          {t && <p className={`text-sm mb-3 ${t.advice ? 'text-minima' : 'text-muted'}`}>{t.message}</p>}
          {t?.advice && subs.length > 0 && !log.sets.some((x) => x.done) && (
            <div className="mb-3">
              <div className="text-xs text-muted mb-1">Varianti fattibili con la tua attrezzatura (solo per oggi):</div>
              <div className="flex flex-wrap gap-2">
                {subs.map((x) => <Button key={x!.id} className="text-sm" onClick={() => onSubstitute(x!.id!)}>{x!.name}</Button>)}
              </div>
            </div>
          )}
          {log.cues.length > 0 && (
            <ul className="text-sm mb-3 space-y-1">
              {log.cues.map((c, i) => <li key={i} className="flex gap-2"><span className="text-accent">›</span>{c}</li>)}
            </ul>
          )}
          <ExerciseGuide ex={data.exById.get(log.exerciseId)} />

          {log.isBarbell && (
            <div className="mb-3">
              <Field label={`Peso bilanciere (${log.unit}), si somma ai dischi`} hint={log.barWeight ? undefined : 'Inseriscilo una volta: viene salvato nell’esercizio.'}>
                <NumInput value={log.barWeight} placeholder="da inserire" onChange={(v) => {
                  onChange({ barWeight: v });
                  db.exercises.update(log.exerciseId, { barWeight: v });
                  const barId = data.exById.get(log.exerciseId)?.barId;
                  if (barId) setSetting('bars', data.settings.bars.map((b) => (b.id === barId ? { ...b, weight: v } : b)));
                }} />
              </Field>
              {log.unit === 'kg' && <Button className="w-full -mt-1" onClick={() => setPlates(true)}>🏋️ Calcolatore dischi</Button>}
            </div>
          )}
          {plates && (
            <PlateCalc open onClose={() => setPlates(false)} settings={data.settings} barWeight={log.barWeight}
              current={(log.sets.find((x) => !x.done) ?? log.sets[log.sets.length - 1])?.load ?? 0}
              onUse={(v) => { onChange({ sets: log.sets.map((x) => (x.done ? x : { ...x, load: v })) }); toast('Carico inserito nelle serie da fare'); }} />
          )}

          <div className="space-y-2">
            {log.sets.map((set, i) => (
              <div key={i} className={`flex items-center gap-1.5 rounded-2xl p-1.5 ${set.done ? 'bg-accent/10' : 'bg-bg'}`}>
                <div className="w-5 text-center text-muted text-sm">{i + 1}</div>
                <Stepper value={set.reps} step={log.type === 'time' ? 5 : 1} label={log.type === 'time' ? 'sec' : 'rip'} width="w-10" onChange={(v) => setSet(i, { reps: v })} />
                {!(log.type === 'time') && (
                  <Stepper value={set.load} step={step} label={log.unit} width="w-12" onChange={(v) => setSet(i, { load: v })} />
                )}
                <button
                  aria-label={`Serie ${i + 1} fatta`}
                  className={`ml-auto w-11 h-14 rounded-2xl text-2xl font-bold shrink-0 ${set.done ? 'bg-accent text-black' : 'bg-surface2 border border-line text-muted'}`}
                  onClick={() => {
                    const done = !set.done;
                    setSet(i, { done });
                    if (done) onSetDone();
                  }}
                >✓</button>
              </div>
            ))}
          </div>
          {log.type !== 'time' && log.sets[0] && (
            <p className="text-xs text-muted mt-2">{fmtLoadFull(log, log.sets[log.sets.length - 1].load)}</p>
          )}

          <div className="grid grid-cols-3 gap-2 mt-3">
            <Button onClick={() => onChange({ sets: [...log.sets, { ...(log.sets[log.sets.length - 1] ?? { reps: log.repMin, load: 0 }), done: false }] })}>+ Serie</Button>
            <Button disabled={!log.sets.length} onClick={() => onChange({ sets: log.sets.slice(0, -1) })}>− Serie</Button>
            <Button onClick={onRest}>⏱ {log.restSec}"</Button>
          </div>

          <div className="mt-4">
            <div className="text-sm text-muted mb-1">RIR: ripetizioni che avevi ancora in canna</div>
            <Chips options={[0, 1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }))} value={log.rir} onChange={(v) => onChange({ rir: v === log.rir ? null : v })} />
            {log.rir === 0 && <p className="text-xs text-minima mt-1">Cedimento: la prossima volta stesso obiettivo per consolidarlo. Per crescere l'ideale è 1-2.</p>}
          </div>

          <button
            className={`mt-4 w-full min-h-[52px] rounded-2xl border font-semibold ${log.pain ? 'bg-danger text-black border-danger' : 'border-danger/40 text-danger'}`}
            onClick={() => (log.pain ? onChange({ pain: false, stopped: false }) : (onChange({ pain: true }), onPain()))}
          >
            {log.pain ? 'Dolore segnato (tocca per togliere)' : 'Sento dolore (non indolenzimento)'}
          </button>

          <div className="mt-3">
            <NotesBox value={log.notes} placeholder="Note sull’esercizio" onSave={(notes) => onChange({ notes })} />
          </div>

          <div className="grid grid-cols-2 gap-2 mt-3">
            <Button variant="primary" onClick={() => { onChange({ sets: log.sets.map((x) => ({ ...x, done: true })) }); }}>Esercizio fatto</Button>
            <Button variant="ghost" onClick={() => setConfirmRemove(true)}>Togli esercizio</Button>
          </div>
        </div>
      )}
      <Confirm open={confirmRemove} onClose={() => setConfirmRemove(false)} title="Togliere l’esercizio?" text={`${log.name} verrà tolto da questa seduta.`} confirmLabel="Togli" danger onConfirm={onRemove} />
    </Card>
  );
}

function PainSheet({ log, data, onClose, onSubstitute, onStop }: {
  log: ExerciseLog | null; data: AppData; onClose: () => void; onSubstitute: (uid: string, exId: number) => void; onStop: (uid: string) => void;
}) {
  if (!log) return null;
  const ex = data.exById.get(log.exerciseId);
  const subs = (ex?.substituteIds ?? []).map((id) => data.exById.get(id)).filter((x) => x && !x.archived);
  return (
    <Sheet open onClose={onClose} title="Ferma questo esercizio">
      <p className="mb-3">Il dolore è un segnale, non un ostacolo da superare. Oggi <b>{log.name}</b> finisce qui, e la prossima volta non ci sarà progressione.</p>
      {subs.length > 0 && (
        <>
          <p className="text-sm text-muted mb-2">Puoi sostituirlo con un esercizio che non ti dia fastidio:</p>
          <div className="grid gap-2 mb-3">
            {subs.map((x) => <Button key={x!.id} onClick={() => onSubstitute(log.uid, x!.id!)}>{x!.name}</Button>)}
          </div>
        </>
      )}
      <Button variant="danger" className="w-full mb-3" onClick={() => onStop(log.uid)}>Lo fermo e basta</Button>
      <p className="text-sm text-muted">Se il dolore continua nei prossimi giorni o ritorna ogni volta, senti un medico o un fisioterapista.</p>
    </Sheet>
  );
}

function FinishSheet({ open, session, elapsedMin, onClose, onSave }: {
  open: boolean; session: Session; elapsedMin: number | null; onClose: () => void; onSave: (p: Partial<Session>) => void;
}) {
  const [dur, setDur] = useState<number | null>(session.durationMin ?? elapsedMin);
  const [feeling, setFeeling] = useState<number | null>(session.feeling);
  const [notes, setNotes] = useState(session.notes);
  useEffect(() => {
    if (open) {
      setDur(session.durationMin ?? (elapsedMin !== null ? Math.max(1, elapsedMin) : null));
      setFeeling(session.feeling);
      setNotes(session.notes);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const pending = session.exercises.reduce((a, e) => a + e.sets.filter((x) => !x.done).length, 0);
  return (
    <Sheet open={open} onClose={onClose} title="Fine seduta">
      {pending > 0 && <p className="text-sm text-muted mb-3">{pending} serie non spuntate: restano segnate come non fatte. Va bene così, conta esserci stato.</p>}
      <Field label="Durata (minuti)">
        <NumInput value={dur} onChange={setDur} placeholder="es. 35" />
      </Field>
      <div className="mb-3">
        <span className="block text-sm text-muted mb-1">Come ti sentivi? (1 = a pezzi, 5 = alla grande)</span>
        <Chips options={[1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) }))} value={feeling} onChange={setFeeling} />
      </div>
      <Field label="Note generali">
        <textarea className={`${inputCls} py-2 min-h-[72px]`} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <Button big variant="primary" className="w-full" onClick={() => onSave({ durationMin: dur, feeling, notes })}>Salva seduta</Button>
    </Sheet>
  );
}
