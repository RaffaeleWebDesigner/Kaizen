import { db, type DayMark, type Match, type Exercise, type ExerciseLog, type Session, type SessionKind, type Target, type Template, type TemplateRow } from '../db';
import { suggestTarget, type RowLike } from './progression';
import { getSettings, type AppSettings } from './settings';
import { plateTotals } from './plates';
import { BASE_CALF_PER_WEEK, ATHLETIC_WEEKS, ADD_WEIGHT_KG, athleticOn, athleticSoon, athleticWeek, baseCalfDone, baseCalfRows, calfPhase, notYet, rowsForDay, takesWeight, todayRows } from './athleticPlan';
import { createRun, nextRunWeek, runOptsFor, stridesOk } from './run';
import { CALF_KEYS, calfTarget, currentLight, runGates } from './calf';
import { defaultCheck, footballContext, type SessionCheck } from './readiness';
import { trainingDates } from './football';
import { findExercise } from './exerciseGuide';
import { guideEntry } from './hypertrophyPlan';
import { addDays } from './dates';

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

export function rowFor(ex: Exercise, row?: Partial<TemplateRow>): RowLike & { restSec: number } {
  const time = ex.type === 'time';
  return {
    sets: row?.sets ?? 2,
    repMin: row?.repMin ?? (time ? 30 : 8),
    repMax: row?.repMax ?? (time ? 60 : 12),
    startLoad: row?.startLoad ?? 0,
    restSec: row?.restSec ?? ex.restSec,
  };
}

export function makeLog(ex: Exercise, row: RowLike & { restSec: number }, target: Target | null, sets?: ExerciseLog['sets']): ExerciseLog {
  return {
    uid: uid(),
    exerciseId: ex.id!,
    name: ex.name,
    group: ex.group,
    type: ex.type,
    unit: ex.unit,
    bodyweight: ex.bodyweight,
    isBarbell: ex.isBarbell,
    barWeight: ex.barWeight,
    perHand: ex.perHand,
    increment: ex.increment,
    stackStep: ex.stackStep,
    repMin: row.repMin,
    repMax: row.repMax,
    restSec: row.restSec,
    cues: ex.cues,
    sets:
      sets ??
      Array.from({ length: target?.sets ?? row.sets }, () => ({
        reps: target?.reps ?? row.repMin,
        load: target?.load ?? row.startLoad,
        done: false,
      })),
    rir: null,
    pain: false,
    stopped: false,
    notes: '',
    target,
  };
}

/** Peso del bilanciere preso dall'inventario, se l'esercizio è collegato. */
export function withBar(ex: Exercise, settings: AppSettings): Exercise {
  if (!ex.isBarbell || !ex.barId) return ex;
  const bar = settings.bars.find((b) => b.id === ex.barId);
  return bar && bar.weight !== null ? { ...ex, barWeight: bar.weight } : ex;
}

export async function sessionHistory(): Promise<Session[]> {
  const all = await db.sessions.toArray();
  return all.sort((a, b) => b.date.localeCompare(a.date) || (b.endedAt ?? 0) - (a.endedAt ?? 0));
}

/** Prepara il registro di un esercizio con l'obiettivo di oggi. */
export async function buildLog(ex: Exercise, date: string, row?: Partial<TemplateRow>, history?: Session[], hold = false): Promise<ExerciseLog> {
  const hist = history ?? (await sessionHistory());
  const prevLog = hist.find((s) => s.status === 'done' && !s.extra && s.exercises.some((e) => e.exerciseId === ex.id))?.exercises.find((e) => e.exerciseId === ex.id);
  const r = rowFor(ex, row ?? (prevLog ? { repMin: prevLog.repMin, repMax: prevLog.repMax, sets: prevLog.sets.length, startLoad: prevLog.sets[0]?.load ?? 0, restSec: prevLog.restSec } : undefined));
  const settings = await getSettings();
  const exx = withBar(ex, settings);
  if (CALF_KEYS.some((k) => findExercise([exx], guideEntry(k)))) return makeLog(exx, r, calfTarget(r, exx, hist, date, hold));
  // dopo una seduta ridotta non si aumenta
  const prevCheck = hist.find((s) => s.status === 'done' && !s.extra && s.exercises.some((e) => e.exerciseId === ex.id))?.check;
  const target = suggestTarget(r, exx, exx.id!, hist.filter((s) => s.date <= date), date, {
    plateTotals: exx.isBarbell && exx.unit === 'kg' ? plateTotals(settings.plates) : undefined,
    barWeight: exx.isBarbell ? exx.barWeight : null,
    minRir: athleticOn(settings, date) ? 2 : undefined,
    addWeight: athleticOn(settings, date) && takesWeight(exx) ? ADD_WEIGHT_KG : undefined,
    hold: hold || prevCheck?.variant === 'reduced',
  });
  return makeLog(exx, r, target);
}

/** Il calcio attorno a una data, per il controllo prima della seduta. */
export function footballAt(date: string, settings: AppSettings, matches: Match[], marks: DayMark[], sessions: Session[]) {
  const next = addDays(date, 1);
  return footballContext(date, matches, trainingDates(next, next, settings.trainingWeekday, settings.startDate, marks), sessions);
}

/** Corsa facile: allunghi solo dalla seconda, con il polpaccio verde. */
export async function createEasyRun(date: string, past = false, extra: Partial<Session> = {}): Promise<number> {
  const settings = await getSettings();
  return createRun(date, 0, past, { strides: stridesOk(settings.calf, await sessionHistory(), date) }, extra);
}

/** Solo il rinforzo del polpaccio (fase 0 nelle feste, per esempio dopo una corsa facile). Non conta tra le sedute della settimana. */
export async function createCalfSession(date: string): Promise<number> {
  const all = await db.exercises.toArray();
  const settings = await getSettings();
  const f = footballAt(date, settings, await db.matches.toArray(), await db.dayMarks.toArray(), []);
  const exercises: ExerciseLog[] = [];
  for (const row of baseCalfRows(all, f.trainingTomorrow || f.matchIn !== null)) exercises.push(await buildLog(all.find((e) => e.id === row.exerciseId)!, date, row));
  return db.sessions.add({
    date, kind: 'FREE', status: 'in_progress', startedAt: Date.now(), endedAt: null, durationMin: null, feeling: null, notes: '', exercises,
    extra: { type: 'polpaccio', reasons: ['Lento: 2 secondi su, 1 fermo, 3 giù. Se tira in modo netto, fermati.'], levels: {} },
  });
}

/** Prima del piano nuovo: resta la scheda di prima, con la fase base del polpaccio due volte a settimana e senza salti. */
function soonRows(rows: TemplateRow[], all: Exercise[], settings: AppSettings, history: Session[], date: string, football: ReturnType<typeof footballAt>, skipLegs = false): TemplateRow[] {
  const byId = new Map(all.map((e) => [e.id!, e]));
  const kept = rows.filter((r) => { const e = byId.get(r.exerciseId); return !e || !notYet(e); });
  if (currentLight(settings.calf, date) === 'red' || baseCalfDone(history, date) >= BASE_CALF_PER_WEEK) return kept;
  return [...kept, ...baseCalfRows(all, football.trainingTomorrow || football.matchIn !== null || skipLegs)];
}

/** Gli esercizi che la seduta avrà davvero in quel giorno: Oggi e Scheda mostrano questi, non il modello grezzo. */
export function plannedRows(data: { settings: AppSettings; sessions: Session[]; matches: Match[]; marks: DayMark[]; exercises: Exercise[]; templates: Template[] }, kind: SessionKind, date: string): TemplateRow[] {
  const rows = data.templates.find((t) => t.code === kind)?.rows ?? [];
  if (kind === 'MIN') return rows;
  if (athleticOn(data.settings, date)) return todayRows(data, kind, date);
  if (!athleticSoon(data.settings, date)) return rows;
  return soonRows(rows, data.exercises, data.settings, data.sessions, date, footballAt(date, data.settings, data.matches, data.marks, data.sessions));
}

/** Crea una nuova seduta (in corso o passata) dal modello. check = risposte del controllo prima della seduta. */
export async function createSession(kind: SessionKind, date: string, opts: { past?: boolean; skipLegs?: boolean; check?: SessionCheck } = {}): Promise<number> {
  const history = await sessionHistory();
  const settings = await getSettings();
  const athletic = athleticOn(settings, date) && (kind === 'A' || kind === 'B' || kind === 'C');
  const football = footballAt(date, settings, await db.matches.toArray(), await db.dayMarks.toArray(), history);
  const start = settings.athletic?.start ?? date;
  const check = athletic ? opts.check ?? defaultCheck(kind, settings.calf, date, football) : undefined;
  if (athletic && check) {
    // settimana 12: una corsa facile al posto della B, per rimisurare il passo
    if (check.variant === 'easy' || (kind === 'B' && athleticWeek(start, date) === ATHLETIC_WEEKS)) return createEasyRun(date, opts.past, { kind, check });
    if (kind === 'C') {
      const week = nextRunWeek(history, start, date, settings.calf);
      return createRun(date, week, opts.past, { ...runOptsFor(settings.calf, history, start, date), bike: check.bike, reduced: check.variant === 'reduced' }, { check });
    }
  }
  const exercises: ExerciseLog[] = [];
  if (kind !== 'FREE') {
    const all = await db.exercises.toArray();
    const byId = new Map(all.map((e) => [e.id!, e]));
    let rows = (await db.templates.where('code').equals(kind).first())?.rows ?? [];
    // una seduta di prima del cambio registrata dopo: valgono i modelli di allora
    if (settings.athletic?.applied && date < settings.athletic.start) rows = settings.athleticBackup?.templates.find((t) => t.code === kind)?.rows ?? rows;
    if (check) {
      rows = rowsForDay(rows, all, { week: athleticWeek(start, date), phase: calfPhase(settings.calf, start, date), jump: check.calf === 'green' && runGates(settings.calf, history, start, date).jump, check });
    } else if (athleticSoon(settings, date) && kind !== 'MIN' && !opts.past) {
      rows = soonRows(rows, all, settings, history, date, football, opts.skipLegs);
    }
    for (const row of rows) {
      const ex = byId.get(row.exerciseId);
      if (!ex || ex.archived) continue;
      if (opts.skipLegs && ex.group === 'gambe' && !/isometrico/i.test(ex.name)) continue;
      exercises.push(await buildLog(ex, date, row, history, check?.hold && ex.group === 'gambe' ? true : check?.variant === 'reduced'));
    }
  }
  const now = Date.now();
  return db.sessions.add({
    date,
    kind,
    status: 'in_progress',
    startedAt: opts.past ? null : now,
    endedAt: null,
    durationMin: null,
    feeling: null,
    notes: '',
    exercises,
    ...(check ? { check } : {}),
  });
}
