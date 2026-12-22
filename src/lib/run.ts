import { db, type RunInfo, type RunStep, type Session } from '../db';
import { watchParts } from './runGoals';
import { ATHLETIC_WEEKS, athleticWeek } from './athleticPlan';

/**
 * Corse del piano: sprint da fresco, poi ripetute. Metodo 4×4 minuti (Helgerud 2001) e, dalla settimana 9,
 * ripetute da 30 secondi (Hostrup e Bangsbo 2022). La seduta è una lista di passi, con i tempi dati dall'app.
 */
interface RunWeek {
  sprints: number;
  meters: number;
  reps?: number;
  sec?: number;
  rest?: number;
  test?: boolean;
}

export const RUN_WEEKS: RunWeek[] = [
  { sprints: 4, meters: 20, test: true },
  { sprints: 4, meters: 20, reps: 4, sec: 180, rest: 180 },
  { sprints: 5, meters: 20, reps: 4, sec: 240, rest: 180 },
  { sprints: 3, meters: 20, reps: 2, sec: 240, rest: 180 },
  { sprints: 5, meters: 30, reps: 4, sec: 240, rest: 180 },
  { sprints: 6, meters: 30, reps: 4, sec: 240, rest: 180 },
  { sprints: 6, meters: 30, reps: 4, sec: 240, rest: 180 },
  { sprints: 3, meters: 30, test: true },
  { sprints: 6, meters: 30, reps: 6, sec: 30, rest: 90 },
  { sprints: 6, meters: 30, reps: 8, sec: 30, rest: 90 },
  { sprints: 6, meters: 30, reps: 8, sec: 30, rest: 60 },
  { sprints: 3, meters: 30, test: true },
];
/** Finito il piano si mantiene il fiato con la seduta della settimana 7. */
const AFTER_PLAN = 7;

const fmtSec = (s: number) => (s >= 60 && s % 60 === 0 ? `${s / 60} minuti` : `${s} secondi`);

export function runSummary(week: number): string {
  const w = RUN_WEEKS[week - 1];
  if (!w) return '20 minuti facili e 4 allunghi';
  return `${w.sprints} sprint da ${w.meters} m, poi ${w.test ? 'test Yo-Yo' : `${w.reps} × ${fmtSec(w.sec!)}`}`;
}

/** Passi della corsa della settimana n. bike = cyclette: niente sprint e niente test, solo ripetute. */
export function runSteps(week: number, bike = false): RunStep[] {
  const w = RUN_WEEKS[week - 1];
  const out: RunStep[] = [
    { kind: 'warm', label: bike ? 'Pedalata facile' : 'Riscaldamento: 8 minuti di corsa lenta, poi 2 di skip, calciata e allunghi leggeri', sec: 600, done: false },
  ];
  if (!bike) {
    for (let i = 1; i <= w.sprints; i++) {
      out.push({ kind: 'sprint', label: `Sprint ${i} di ${w.sprints}: ${w.meters} m${week === 1 ? ' al 90%' : ''}`, sec: null, done: false });
      out.push({ kind: 'rest', label: 'Torna indietro camminando', sec: i === w.sprints ? 120 : 90, done: false });
    }
  }
  if (w.test && !bike) out.push({ kind: 'test', label: 'Test Yo-Yo', sec: null, done: false });
  else {
    const reps = w.test ? 4 : w.reps!;
    const sec = w.test ? 180 : w.sec!;
    const rest = w.test ? 180 : w.rest!;
    for (let i = 1; i <= reps; i++) {
      out.push({ kind: 'work', label: `Ripetuta ${i} di ${reps}: ${sec <= 60 ? 'quasi al massimo' : 'forte ma sempre uguale'}`, sec, done: false });
      if (i < reps) out.push({ kind: 'rest', label: sec <= 60 ? 'Cammina o corri piano' : bike ? 'Pedala piano' : 'Corsa lenta', sec: rest, done: false });
    }
  }
  out.push({ kind: 'cool', label: bike ? 'Pedalata sciolta' : 'Corsa lenta per sciogliere', sec: 300, done: false });
  return out;
}

/** Corsa facile (feste, settimane senza partita): si deve riuscire a parlare. */
export function easySteps(): RunStep[] {
  const out: RunStep[] = [{ kind: 'easy', label: 'Corsa facile: devi riuscire a parlare a frasi intere', sec: 1200, done: false }];
  for (let i = 1; i <= 4; i++) {
    out.push({ kind: 'sprint', label: `Allungo ${i} di 4: 60 m all’80%`, sec: null, done: false });
    if (i < 4) out.push({ kind: 'rest', label: 'Torna indietro camminando', sec: 60, done: false });
  }
  return out;
}

export const newRun = (week: number): RunInfo => ({ week, bike: false, steps: week > 0 ? runSteps(week) : easySteps(), idx: 0, endAt: null, leftMs: null, meters: null });

/** Corsa chiusa bene: tutte le ripetute (o il test) fatte. */
export function runComplete(run: RunInfo): boolean {
  const main = run.steps.filter((s) => s.kind === 'work' || s.kind === 'test');
  return main.length > 0 && main.every((s) => s.done);
}

/**
 * Settimana di corsa da fare: si va avanti solo se l'ultima è stata completata, altrimenti si ripete.
 * Mai più avanti del calendario: chi salta delle settimane riprende da dove era arrivato.
 */
export function nextRunWeek(sessions: Session[], start: string, date: string): number {
  const cal = Math.max(1, athleticWeek(start, date));
  const last = sessions
    .filter((s) => s.status === 'done' && s.run && s.run.week > 0 && s.date >= start && s.date <= date)
    .sort((a, b) => b.date.localeCompare(a.date) || (b.endedAt ?? 0) - (a.endedAt ?? 0))[0];
  if (!last) return 1;
  const w = runComplete(last.run!) ? last.run!.week + 1 : last.run!.week;
  if (cal > ATHLETIC_WEEKS && w > ATHLETIC_WEEKS) return AFTER_PLAN;
  return Math.min(w, cal, ATHLETIC_WEEKS);
}

/** Durata stimata in minuti (uno sprint conta 10 secondi, il test 8 minuti). */
export function runMinutes(steps: RunStep[]): number {
  const sec = steps.reduce((a, s) => a + (s.sec ?? (s.kind === 'test' ? 480 : 10)), 0);
  return Math.round(sec / 300) * 5;
}

// ---------- avanzamento ----------

/** Passa al passo dopo. Se è a tempo parte subito, altrimenti aspetta il tocco. */
export function stepDone(run: RunInfo, at: number, done = true): RunInfo {
  const steps = run.steps.map((s, i) => (i === run.idx ? { ...s, done } : s));
  const idx = run.idx + 1;
  const next = steps[idx];
  return { ...run, steps, idx, leftMs: null, endAt: next?.sec ? at + next.sec * 1000 : null };
}

/** Chiude i passi a tempo finiti, anche più di uno se il telefono si era bloccato. */
export function tickRun(run: RunInfo, now: number): RunInfo {
  let r = run;
  while (r.endAt !== null && r.endAt <= now) r = stepDone(r, r.endAt);
  return r;
}

export function startStep(run: RunInfo, now: number): RunInfo {
  const s = run.steps[run.idx];
  if (!s?.sec) return run;
  return { ...run, endAt: now + (run.leftMs ?? s.sec * 1000), leftMs: null };
}

export function pauseRun(run: RunInfo, now: number): RunInfo {
  return run.endAt === null ? run : { ...run, leftMs: Math.max(0, run.endAt - now), endAt: null };
}

/** Riassunto di una corsa fatta, per calendario, riepilogo ed esportazione. */
export function runText(run: RunInfo): string {
  const n = (k: RunStep['kind']) => run.steps.filter((s) => s.kind === k && s.done).length;
  const work = run.steps.find((s) => s.kind === 'work');
  const parts = [
    n('easy') ? '20 minuti facili' : null,
    n('sprint') ? `${n('sprint')} ${run.week ? 'sprint' : 'allunghi'}` : null,
    n('work') && work?.sec ? `${n('work')} × ${fmtSec(work.sec)}` : null,
    run.meters ? `test Yo-Yo ${run.meters} m` : null,
    run.bike ? 'cyclette' : null,
    ...watchParts(run),
  ].filter(Boolean);
  return parts.join(' · ') || 'nessun passo completato';
}

export async function createRun(date: string, week: number, past = false): Promise<number> {
  return db.sessions.add({
    date, kind: week > 0 ? 'C' : 'FREE', status: 'in_progress', startedAt: past ? null : Date.now(), endedAt: null,
    durationMin: null, feeling: null, notes: '', exercises: [], run: newRun(week),
  });
}

// ---------- test Yo-Yo (intermittent recovery, livello 1) ----------

/** Navette per velocità: 1 a 10 km/h, 1 a 12, 2 a 13, 3 a 13,5, 4 a 14, poi 8 per ogni mezzo km/h in più. */
export function yoyoSpeeds(): number[] {
  const out = [10, 12, 13, 13, 13.5, 13.5, 13.5, 14, 14, 14, 14];
  for (let v = 14.5; v <= 19; v += 0.5) for (let i = 0; i < 8; i++) out.push(v);
  return out;
}

export interface YoyoBeep { at: number; kind: 'go' | 'turn' | 'end'; shuttle: number; speed: number }

/** Segnali in millisecondi dall'inizio: via, 20 m, 40 m, poi 10 secondi di recupero. */
export function yoyoBeeps(): YoyoBeep[] {
  const out: YoyoBeep[] = [];
  let t = 0;
  yoyoSpeeds().forEach((speed, i) => {
    const leg = (20 / (speed / 3.6)) * 1000;
    out.push({ at: t, kind: 'go', shuttle: i + 1, speed }, { at: t + leg, kind: 'turn', shuttle: i + 1, speed }, { at: t + 2 * leg, kind: 'end', shuttle: i + 1, speed });
    t += 2 * leg + 10000;
  });
  return out;
}
