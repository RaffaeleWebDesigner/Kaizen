import type { Exercise, ExerciseLog, Session, Target } from '../db';
import { diffDays } from './dates';
import { fmtNum, roundToStep } from './units';
import { exerciseLogs, levelOf, stallInfo } from './stall';
import { nearestPlatesTotal, nextPlatesTotal } from './plates';

export interface RowLike {
  sets: number;
  repMin: number;
  repMax: number;
  startLoad: number;
}

type ExLike = Pick<Exercise, 'type' | 'increment' | 'stackStep' | 'bodyweight' | 'unit'> & Partial<Pick<Exercise, 'isBarbell'>>;

export interface ProgressionOpts {
  /** Carichi di soli dischi possibili con l'inventario (per gli esercizi col bilanciere). */
  plateTotals?: number[];
  /** Margine minimo per salire (il piano di forza vuole 2 ripetizioni in canna). */
  minRir?: number;
  /** Niente aumenti oggi: gambe con il giallo, o ultima volta in versione ridotta. */
  hold?: boolean;
  /** Esercizi a corpo libero che in cima alla fascia salgono con la zavorra: passo in kg. */
  addWeight?: number;
  /** Peso del bilanciere, per convertire il carico quando cambia la fascia. */
  barWeight?: number | null;
}

/** Ultimo registro di un esercizio nelle sedute fatte (ordinate dalla più recente). */
export function lastLogOf(history: Session[], exerciseId: number, beforeDate?: string): { log: ExerciseLog; session: Session } | null {
  for (const s of history) {
    if (s.status !== 'done' || s.extra) continue;
    if (beforeDate && s.date >= beforeDate) continue;
    const log = s.exercises.find((e) => e.exerciseId === exerciseId && e.sets.length > 0);
    if (log) return { log, session: s };
  }
  return null;
}

export const RESTART_GAP_DAYS = 7;

/**
 * RIR minimo per salire. Per l'ipertrofia le serie più efficaci sono a 0-2 ripetizioni dal cedimento
 * (Robinson 2024, Refalo 2023): con RIR 1 o 2 si sale, solo a RIR 0 (cedimento) si consolida lo stesso obiettivo.
 */
export const MIN_RIR_TO_PROGRESS = 1;

/**
 * Logica Kaizen: progressione minima, mai salti.
 * history: sedute (qualsiasi stato) ordinate dalla più recente.
 */
export function suggestTarget(row: RowLike, ex: ExLike, exerciseId: number, history: Session[], today: string, opts: ProgressionOpts = {}): Target {
  const done = history.filter((s) => s.status === 'done' && !s.extra && !s.run && s.date <= today); // le corse non accorciano la pausa dai pesi
  const prev = lastLogOf(done, exerciseId, undefined);
  const sets = row.sets;
  const totals = opts.plateTotals && opts.plateTotals.length > 1 ? opts.plateTotals : null;
  const step = ex.stackStep || ex.increment || opts.addWeight || 1;
  const minRir = opts.minRir ?? MIN_RIR_TO_PROGRESS;
  const unit = ex.type === 'time' ? 's' : ex.unit;

  const lighter = (load: number) => {
    if (totals) return nearestPlatesTotal(load * 0.9, totals, load);
    return Math.max(0, roundToStep(load * 0.9, step));
  };
  const heavier = (load: number) => {
    if (totals) return nextPlatesTotal(load, totals) ?? Math.round((load + step) * 100) / 100;
    return Math.round((load + step) * 100) / 100;
  };

  if (!prev) {
    return {
      sets,
      reps: row.repMin,
      load: row.startLoad,
      kind: 'first',
      message: ex.isBarbell && row.startLoad === 0
        ? 'Prima volta: solo il bilanciere, senza dischi. Se è facile aggiungi peso e tieni 2-3 ripetizioni di margine.'
        : 'Prima volta: parti dal minimo della fascia e tieni 2-3 ripetizioni di margine.',
    };
  }

  const { log } = prev;
  const { load, reps: level } = levelOf(log);
  const lastGym = done[0]?.date ?? prev.session.date;
  const gap = diffDays(today, lastGym);
  const entries = exerciseLogs(done, exerciseId);
  const stall = stallInfo(entries);

  if (log.pain) {
    return {
      sets,
      reps: Math.min(level, row.repMax), // la fascia può essersi abbassata dall'ultima volta
      load,
      kind: 'pain',
      advice: stall.painStreak ? 'doctor_substitute' : undefined,
      message: stall.painStreak
        ? 'Dolore in 2 sedute di fila su questo esercizio: oggi sostituiscilo con una variante. Se continua, senti un medico o un fisioterapista.'
        : "Nessuna progressione: l'ultima volta hai segnato dolore. Se torna, fermati e sostituisci l'esercizio.",
    };
  }

  // fascia abbassata (es. da 8-12 a 4-6): stesso sforzo con meno ripetizioni e più carico, dal massimale stimato
  if (ex.type !== 'time' && level > row.repMax) {
    const bar = opts.barWeight ?? 0;
    const max = (load + bar) * (1 + (level + (log.rir ?? 0)) / 30);
    let raw = max / (1 + (row.repMin + 3) / 30) - bar; // 3 ripetizioni di margine
    if (gap > RESTART_GAP_DAYS) raw *= 0.9;
    let next = totals ? nearestPlatesTotal(raw, totals, raw) : Math.floor(raw / step + 1e-9) * step;
    if (ex.bodyweight || gap > RESTART_GAP_DAYS) next = ex.bodyweight ? load : Math.max(0, next);
    else next = Math.max(load, next);
    next = Math.round(next * 100) / 100;
    return {
      sets,
      reps: ex.bodyweight ? row.repMax : row.repMin,
      load: next,
      kind: next > load ? 'load' : 'same',
      message: ex.bodyweight
        ? `Fascia nuova, ${row.repMin}-${row.repMax} ripetizioni: parti da ${row.repMax}. Se le chiudi con margine, la prossima volta aggiungi zavorra.`
        : `Fascia nuova, ${row.repMin}-${row.repMax} ripetizioni: carico calcolato dalla tua ultima volta, con 3 ripetizioni di margine.`,
    };
  }

  if (gap > RESTART_GAP_DAYS) {
    let newLoad = load;
    let newReps = level;
    if (ex.type === 'time') {
      newReps = Math.max(row.repMin, roundToStep(level * 0.9, 5));
    } else if (ex.bodyweight) {
      newReps = Math.max(1, level - 1);
      newLoad = lighter(load);
    } else {
      newLoad = lighter(load);
    }
    return {
      sets,
      reps: newReps,
      load: newLoad,
      kind: 'restart',
      message:
        newLoad === load && newReps === level
          ? `Bentornato. Sei stato fermo ${gap} giorni: ${ex.stackStep ? 'stesso carico (non si scende di meno di un blocco)' : 'stesso obiettivo, già al minimo della fascia'}, ma tieni 3 ripetizioni di margine.`
          : `Bentornato. Sei stato fermo ${gap} giorni, quindi oggi un po' più leggero (circa -10%). Contava presentarsi, e l'hai fatto.`,
    };
  }

  // dopo lo scarico si riparte dal livello di prima
  if (log.target?.kind === 'deload') {
    const before = entries.filter((e) => e.log !== log && e.log.target?.kind !== 'deload').pop();
    const lv = before ? levelOf(before.log) : { load, reps: level };
    return { sets, reps: lv.reps, load: lv.load, kind: 'after_deload', message: 'Scarico fatto: oggi si riparte dal carico di prima, con calma.' };
  }

  if (stall.stalled && !stall.deloadDone) {
    const dl = ex.type === 'time' ? load : lighter(load);
    // a corpo libero togli almeno 1 ripetizione, altrimenti con poche ripetizioni lo scarico non cambia nulla
    const dr = ex.type === 'time' || ex.bodyweight ? Math.max(1, Math.min(level - 1, Math.round(level * 0.9))) : level;
    return {
      sets,
      reps: dr,
      load: dl,
      kind: 'deload',
      message: 'In stallo da 3 sedute: oggi seduta di scarico (circa -10%). Serve a ripartire, non è un passo indietro.',
    };
  }
  if (stall.stalled && stall.deloadDone) {
    return {
      sets,
      reps: level,
      load,
      kind: 'same',
      advice: 'substitute',
      message: 'Ancora in stallo anche dopo lo scarico: valuta di sostituirlo con una variante. La scheda la cambi tu nei modelli.',
    };
  }

  const target = log.target;
  const completed =
    log.sets.length > 0 &&
    log.sets.every((s) => s.done) &&
    (!target || log.sets.every((s) => s.reps >= target.reps)) &&
    log.sets.length >= Math.min(sets, target?.sets ?? sets);

  if (!completed) {
    return { sets, reps: level, load, kind: 'same', message: 'Serie non tutte completate: stesso obiettivo della volta scorsa, senza fretta.' };
  }
  if (log.rir === null || log.rir === undefined) {
    return { sets, reps: level, load, kind: 'same', message: 'RIR non segnato la volta scorsa: stesso obiettivo. Segnalo oggi e la prossima si sale.' };
  }
  if (log.rir < minRir && log.rir > 0) {
    return { sets, reps: level, load, kind: 'same', message: `RIR ${log.rir} la volta scorsa: per la forza ne servono almeno ${minRir}. Stesso obiettivo, più pulito.` };
  }
  if (log.rir < minRir) {
    return { sets, reps: level, load, kind: 'same', message: 'Cedimento (RIR 0) la volta scorsa: stesso obiettivo, per consolidarlo. Punta a chiudere con 1-2 ripetizioni in canna.' };
  }
  if (opts.hold) {
    return { sets, reps: Math.max(level, row.repMin), load, kind: 'same', hold: true, message: 'Oggi niente aumenti: stesso obiettivo dell’ultima volta.' };
  }
  if (level < row.repMax) {
    return { sets, reps: level + 1, load, kind: 'reps', message: '+1 ripetizione per serie. Un passo piccolo, tutto qui.' };
  }
  if (ex.type === 'time' || (ex.bodyweight && ex.increment <= 0 && !opts.addWeight)) {
    return {
      sets,
      reps: row.repMax,
      load,
      kind: 'top',
      message: 'Sei in cima alla fascia: tieni così e valuta col coach una variante un filo più difficile.',
    };
  }
  const next = heavier(load);
  const jump = Math.round((next - load) * 100) / 100;
  return {
    sets,
    reps: row.repMin,
    load: next,
    kind: 'load',
    message: ex.bodyweight ? `Fascia completata: +${fmtNum(jump, 2)} ${unit} di zavorra e si riparte da ${row.repMin} ripetizioni.` : `Fascia completata: +${fmtNum(jump, 2)} ${unit}${ex.stackStep ? ' (1 blocco)' : totals ? ' (il salto più piccolo con i tuoi dischi)' : ''} e si riparte da ${row.repMin} ripetizioni.`,
  };
}
