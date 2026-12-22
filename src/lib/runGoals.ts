import type { RunInfo, Session } from '../db';
import { fmtNum } from './units';

/**
 * Obiettivi di velocità dai numeri dell'orologio. La prima corsa registrata fa da punto di partenza.
 * Le percentuali sono scelte prudenti: con le 4×4 minuti due volte a settimana il fiato cresce di circa l'11%
 * in 8 settimane (Helgerud 2001), qui la corsa forte è una sola. La velocità di punta non la danno le ripetute
 * (stesso studio) ma sprint e forza, quindi si misura a parte sui 30 metri.
 */
export type GoalKey = 'easy' | 'reps' | 'sprint';

export interface RunPoint { date: string; value: number; bpm: number | null }

export interface RunGoal {
  key: GoalKey;
  label: string;
  points: RunPoint[]; // dalla più vecchia
  first: RunPoint | null;
  last: RunPoint | null;
  target: number | null;
  /** 0-100, quanta strada è fatta tra partenza e obiettivo. */
  pct: number;
  reached: boolean;
  /** Più veloce, ma con il cuore più alto: non è ancora un progresso di fiato. */
  harder: boolean;
}

const LABEL: Record<GoalKey, string> = { easy: 'Corsa facile', reps: 'Ripetute da 3-4 minuti', sprint: '30 metri' };
/** Quanto scendere rispetto alla partenza. */
const CUT: Record<GoalKey, number> = { easy: 0.05, reps: 0.03, sprint: 0.03 };
/** Oltre questi battiti in più il confronto non vale. */
export const BPM_MARGIN = 5;

/** Passo in secondi al km della corsa facile. */
export function easyPace(run: RunInfo): number | null {
  const w = run.watch;
  return run.week === 0 && !run.bike && w?.km && w.sec ? w.sec / w.km : null;
}

const isLong = (run: RunInfo) => run.steps.some((s) => s.kind === 'work' && (s.sec ?? 0) >= 180 && (s.sec ?? 0) <= 240);

/** Settimane in cui si cronometrano i 30 metri. */
const TIMED = [5, 8, 12];

/** Cosa si può scrivere per questa corsa. */
export function watchFields(run: RunInfo): (GoalKey | 'short')[] {
  if (run.bike) return [];
  if (run.week === 0) return ['easy'];
  const out: (GoalKey | 'short')[] = [];
  if (TIMED.includes(run.week) && run.steps.some((s) => s.kind === 'sprint' && s.label.includes('30 m'))) out.push('sprint');
  const work = run.steps.find((s) => s.kind === 'work');
  if (isLong(run)) out.push('reps');
  else if (work && (work.sec ?? 0) <= 60) out.push('short');
  return out;
}

function valueOf(run: RunInfo, key: GoalKey): number | null {
  if (run.bike) return null;
  if (key === 'easy') return easyPace(run);
  if (key === 'reps') return isLong(run) ? run.watch?.pace ?? null : null; // quelle da 30 secondi sono un'altra cosa
  return run.watch?.sprint30 ?? null;
}

export function targetFor(key: GoalKey, start: number): number {
  const t = start * (1 - CUT[key]);
  return key === 'sprint' ? Math.round(t * 100) / 100 : Math.round(t / 5) * 5;
}

export function runGoal(sessions: Session[], key: GoalKey): RunGoal {
  const points = sessions
    .filter((s) => s.status === 'done' && s.run)
    .map((s) => ({ date: s.date, value: valueOf(s.run!, key), bpm: s.run!.watch?.bpm ?? null }))
    .filter((p): p is RunPoint => p.value !== null)
    .sort((a, b) => a.date.localeCompare(b.date));
  const first = points[0] ?? null;
  const last = points[points.length - 1] ?? null;
  const target = first ? targetFor(key, first.value) : null;
  const harder = key === 'easy' && !!first && !!last && last.value < first.value
    && first.bpm !== null && last.bpm !== null && last.bpm > first.bpm + BPM_MARGIN;
  const raw = first && last && target !== null && first.value > target ? ((first.value - last.value) / (first.value - target)) * 100 : 0;
  const reached = !!last && target !== null && last.value <= target && !harder;
  return { key, label: LABEL[key], points, first, last, target, harder, reached, pct: Math.round(Math.min(harder ? 95 : 100, Math.max(0, raw))) };
}

export const runGoals = (sessions: Session[]) => (['easy', 'reps', 'sprint'] as GoalKey[]).map((k) => runGoal(sessions, k));

// ---------- testo ----------

export function fmtClock(sec: number): string {
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const fmtGoal = (key: GoalKey, v: number) => (key === 'sprint' ? `${fmtNum(v, 2)} s` : `${fmtClock(v)} al km`);

/** "5:30", "5,30" e "5.30" sono cinque minuti e trenta: la tastiera dell'iPhone non ha i due punti. "20" = 20 minuti. */
export function parseClock(text: string): number | null {
  const m = text.trim().match(/^(\d{1,3})(?:[:.,'’](\d{1,2}))?$/);
  if (!m) return null;
  const sec = m[2] === undefined ? 0 : Number(m[2].padEnd(2, '0'));
  return sec < 60 ? Number(m[1]) * 60 + sec : null;
}

export function watchParts(run: RunInfo): string[] {
  const w = run.watch;
  if (!w) return [];
  const pace = easyPace(run);
  return [
    w.km ? `${fmtNum(w.km, 2)} km` : null,
    pace ? `${fmtClock(pace)} al km` : w.pace ? `ripetute a ${fmtClock(w.pace)} al km` : null,
    w.sprint30 ? `30 m in ${fmtNum(w.sprint30, 2)} s` : null,
    w.bpm ? `${w.bpm} battiti` : null,
  ].filter((x): x is string => !!x);
}
