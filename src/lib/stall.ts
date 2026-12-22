import type { ExerciseLog, Session } from '../db';

export interface LogEntry {
  log: ExerciseLog;
  date: string;
}

/** Registri fatti di un esercizio, dal più vecchio al più recente. */
export function exerciseLogs(history: Session[], exerciseId: number, upTo?: string): LogEntry[] {
  return history
    .filter((s) => s.status === 'done' && !s.extra && (!upTo || s.date <= upTo))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.endedAt ?? 0) - (b.endedAt ?? 0))
    .flatMap((s) => s.exercises.filter((e) => e.exerciseId === exerciseId && e.sets.length > 0).map((log) => ({ log, date: s.date })));
}

/** Media delle ripetizioni delle serie fatte: vede il progresso anche quando sale solo una serie (3-3-3 → 4-4-3). */
export function avgReps(log: ExerciseLog): number {
  const ref = log.sets.filter((s) => s.done).length ? log.sets.filter((s) => s.done) : log.sets;
  return ref.reduce((t, s) => t + s.reps, 0) / Math.max(1, ref.length);
}

export function levelOf(log: ExerciseLog) {
  const ref = log.sets.filter((s) => s.done).length ? log.sets.filter((s) => s.done) : log.sets;
  return { load: Math.max(...ref.map((s) => s.load)), reps: Math.min(...ref.map((s) => s.reps)) };
}

const isDeload = (l: ExerciseLog) => l.target?.kind === 'deload';

/** Seduta senza aumenti perché l'ha chiesto l'app: cima della fascia già raggiunta e tenuta, oppure "oggi niente aumenti". */
const isKept = (l: ExerciseLog) =>
  !!l.target && (!!l.target.hold || l.target.kind === 'top') && l.sets.length > 0 && l.sets.every((s) => s.done && s.reps >= l.target!.reps);

/**
 * Progresso rispetto alla seduta precedente: più carico, oppure stesso carico e più ripetizioni
 * (nella serie peggiore o in media sulle serie).
 */
export function progressed(prev: ExerciseLog, cur: ExerciseLog): boolean {
  const a = levelOf(prev);
  const b = levelOf(cur);
  if (b.load > a.load + 1e-9) return true;
  if (Math.abs(b.load - a.load) >= 1e-9) return false;
  return b.reps > a.reps || avgReps(cur) > avgReps(prev) + 1e-9;
}

/**
 * Seduta senza progresso. Il RIR non conta: allenarsi a 0-1 ripetizioni dal cedimento è la zona più
 * efficace per l'ipertrofia, quindi non è un segnale di stallo se carico o ripetizioni salgono.
 */
function noProgress(prev: ExerciseLog | null, cur: ExerciseLog): boolean {
  if (!prev) return false;
  return !progressed(prev, cur);
}

export interface StallInfo {
  stalled: boolean;
  deloadDone: boolean; // scarico già fatto dall'ultimo progresso
  painStreak: boolean; // dolore nelle ultime 2 sedute di fila
  lastPain: boolean;
}

export function stallInfo(entries: LogEntry[]): StallInfo {
  const all = entries.map((e) => e.log);
  const painStreak = all.length >= 2 && all[all.length - 1].pain && all[all.length - 2].pain;
  const lastPain = all.length >= 1 && all[all.length - 1].pain;
  const logs = all.filter((l) => !isKept(l));
  const n = logs.length;
  let stalled = false;
  if (n >= 3 && !logs.slice(-3).some(isDeload)) {
    // confronto saltando gli scarichi (che hanno il carico ridotto apposta)
    const plain = logs.filter((l) => !isDeload(l));
    const m = plain.length;
    stalled = [m - 3, m - 2, m - 1].every((i) => noProgress(i > 0 ? plain[i - 1] : null, plain[i]));
  }
  // c'è stato uno scarico dopo l'ultimo progresso reale?
  let deloadDone = false;
  const plain: ExerciseLog[] = [];
  for (const l of logs) {
    if (isDeload(l)) {
      deloadDone = true;
      continue;
    }
    if (plain.length && progressed(plain[plain.length - 1], l) && !(l.target?.kind === 'after_deload')) deloadDone = false;
    plain.push(l);
  }
  return { stalled, deloadDone, painStreak, lastPain };
}
