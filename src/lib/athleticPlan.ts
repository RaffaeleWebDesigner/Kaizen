import { db, type DayMark, type Exercise, type Match, type Session, type SessionKind, type Template, type TemplateRow } from '../db';
import { addDays, diffDays, mondayOf, weekDays } from './dates';
import { findExercise } from './exerciseGuide';
import { PLAN_ID, guideEntry, planExerciseIds, type PlanRow } from './hypertrophyPlan';
import type { AppSettings } from './settings';
import { CALF_KEYS, LIGHT_ISO, calfRows, phaseToday, runGates, type CalfSetting, type Phase } from './calf';
import { defaultCheck, footballContext, type SessionCheck } from './readiness';
import { trainingDates } from './football';

/**
 * Piano "Forza e corsa" (22/12/2026, versione 3 del programma): esterno di centrocampo, asciutto, forza pura sopra e sotto, più fiato.
 * A = gambe pesanti, petto e schiena. B = parte alta da contrasto. C = corsa (sprint e ripetute) al posto della seduta C di palestra.
 * 12 settimane da ATHLETIC_START. Prima di quella data i modelli restano quelli di adesso.
 * La scheda di prima viene salvata e si può rimettere: storico, carichi, serie e Stagione non si toccano.
 */
export const ATHLETIC_START = '2027-01-11'; // un lunedì
export const ATHLETIC_WEEKS = 12;
export const ATHLETIC_NAME = 'Forza e corsa · 12 settimane';
/** Settimane di scarico: una serie in meno per esercizio. */
export const DELOAD_WEEKS = [4, 8, 12];

export interface AthleticSetting {
  start: string; // lunedì della settimana 1
  applied?: boolean; // modelli già cambiati
  off?: boolean; // Raffa è tornato alla scheda di prima
}

export const ATHLETIC_PLAN: { code: 'A' | 'B' | 'C'; name: string; focus: string; rows: PlanRow[] }[] = [
  {
    code: 'A', name: 'Seduta A · gambe pesanti, petto e schiena', focus: 'Forza pura: alterna panca e rematore, poi Nordic e calf raise',
    rows: [
      ['squat_jump', 3, 4, 5, 0, 90], // solo quando il polpaccio passa i controlli,
      ['bulgaro', 4, 4, 6, 6, 150],
      ['rdl_bil', 3, 5, 6, 20, 150],
      ['panca_piana_man', 4, 4, 6, 14, 90],
      ['rem_incl', 4, 6, 8, 10, 90],
      ['nordic', 2, 3, 6, 0, 60],
      ['calf_due', 2, 12, 15, 0, 60],
      ['soleo', 2, 10, 12, 4, 60],
    ],
  },
  {
    code: 'B', name: 'Seduta B · parte alta da contrasto', focus: 'Forza pura: alterna trazioni e shoulder press, Pallof e calf, curl e French press',
    rows: [
      ['trazioni', 4, 4, 6, 0, 90],
      ['shoulder', 4, 4, 6, 8, 90],
      ['dip', 3, 5, 8, 0, 120],
      ['pulley', 3, 6, 8, 60, 120],
      ['hipthrust', 3, 5, 6, 30, 120],
      ['copenhagen', 2, 15, 30, 0, 60],
      ['pallof', 2, 10, 12, 15, 30],
      ['calf_iso', 2, 30, 40, 0, 30],
      ['alzate', 3, 12, 20, 3, 60],
      ['curl_cavo', 2, 10, 15, 15, 45],
      ['french_cavo', 2, 10, 20, 15, 45],
    ],
  },
  { code: 'C', name: 'Corsa · sprint e ripetute', focus: 'Fiato e velocità: si corre fuori, l’app dà i tempi', rows: [] },
];

// ---------- calendario del piano ----------

/** Piano attivo in questa data (modelli già cambiati). */
export function athleticOn(settings: AppSettings, date: string): boolean {
  const a = settings.athletic;
  return !!a && !a.off && !!a.applied && date >= a.start;
}

/** Piano deciso ma non ancora iniziato. */
export function athleticSoon(settings: AppSettings, date: string): boolean {
  const a = settings.athletic;
  return !!a && !a.off && date < a.start;
}

/** Settimana del piano: 1-12, 13 o più quando è finito, 0 o meno prima dell'inizio. */
export const athleticWeek = (start: string, date: string) => Math.floor(diffDays(date, start) / 7) + 1;

/** Trazioni e dip: chiusa la fascia, 1 kg di zavorra alla volta (programma v3). */
export const ADD_WEIGHT_KG = 1;
export const takesWeight = (ex: Pick<Exercise, 'name'>) => ['trazioni', 'dip'].some((k) => findExercise([ex], guideEntry(k)));

/** Righe pesanti: nelle prime 4 settimane si fanno a 6-8 ripetizioni per abituare tendini e tecnica. */
const HEAVY = new Set(['bulgaro', 'rdl_bil', 'panca_piana_man', 'trazioni', 'shoulder', 'hipthrust']);

const PLAN_KEYS = [...new Set(ATHLETIC_PLAN.flatMap((p) => p.rows.map(([k]) => k)))];
const keyOf = (ex: Pick<Exercise, 'name'>) => PLAN_KEYS.find((k) => findExercise([ex], guideEntry(k)));

/** Serie delle versioni ridotte: 0 = l'esercizio salta. Quelli che mancano (aggiunti a mano) restano. */
const REDUCED: Record<string, number> = {
  squat_jump: 0, bulgaro: 2, rdl_bil: 2, panca_piana_man: 3, rem_incl: 3, nordic: 0, calf_due: 0, soleo: 0,
  trazioni: 3, shoulder: 3, dip: 2, pulley: 2, hipthrust: 0, copenhagen: 0, pallof: 1, calf_iso: 2, alzate: 2, curl_cavo: 1, french_cavo: 1,
};
const NO_HEAVY: Record<string, number> = { squat_jump: 0, bulgaro: 0, rdl_bil: 0, nordic: 0, calf_due: 0, soleo: 0 };

export interface DayPlan { week: number; phase: Phase; jump: boolean; check: Pick<SessionCheck, 'variant' | 'hip' | 'copen' | 'calfLight'> }

/**
 * Righe di A e B adattate al giorno: settimana (fascia 6-8 all'inizio, una serie in meno nello scarico),
 * fase del polpaccio, controlli per i salti e versione scelta prima della seduta.
 */
export function rowsForDay(rows: TemplateRow[], exercises: Exercise[], d: DayPlan): TemplateRow[] {
  const byId = new Map(exercises.map((e) => [e.id!, e]));
  const calfId = (key: string) => findExercise(exercises, guideEntry(key))?.id;
  const { variant, hip, copen, calfLight } = d.check;
  const deload = DELOAD_WEEKS.includes(d.week);
  const calf = calfRows(d.phase);
  const out: TemplateRow[] = [];
  const add = ([key, sets, repMin, repMax, startLoad, restSec]: PlanRow, same?: TemplateRow) => {
    const id = calfId(key);
    if (!id) return;
    // serie e recupero cambiati a mano nel modello restano, se l'esercizio è lo stesso
    const n = same && same.exerciseId === id ? same.sets : sets;
    out.push({ exerciseId: id, sets: deload && variant === 'full' ? Math.max(1, n - 1) : n, repMin, repMax, startLoad, restSec: same?.restSec ?? restSec });
  };
  const isLeg = rows.some((r) => { const e = byId.get(r.exerciseId); return !!e && keyOf(e) === 'calf_due'; });
  for (const row of rows) {
    const ex = byId.get(row.exerciseId);
    if (!ex || ex.archived) continue;
    const key = keyOf(ex);
    if (key === 'calf_due') { if (!calfLight) add(calf.raise, row); continue; }
    if (key === 'soleo') { if (!calfLight) add(calf.soleo, row); continue; }
    if (key === 'calf_iso') { add(calfLight ? LIGHT_ISO : calf.iso, row); continue; }
    if (key === 'squat_jump' && !d.jump) continue;
    if (key === 'copenhagen' && !copen) continue;
    let sets = key === 'squat_jump' && (d.week < 6 || deload) ? 2 : deload ? Math.max(1, row.sets - 1) : row.sets;
    if (key === 'hipthrust') sets = Math.min(sets, hip);
    const cut = variant === 'reduced' ? REDUCED : variant === 'noheavy' ? NO_HEAVY : null;
    if (cut && key && key in cut) sets = Math.min(sets, cut[key]);
    if (sets <= 0) continue;
    const heavy = !!key && HEAVY.has(key);
    out.push({ ...row, sets, ...(d.week <= 4 && heavy && row.repMax <= 6 ? { repMin: 6, repMax: 8 } : {}) });
  }
  if (isLeg && calfLight) add(LIGHT_ISO);
  return out;
}

/** Fase 0 durante le feste: due volte a settimana dopo la palestra, finché il piano non parte. */
export const BASE_CALF_PER_WEEK = 2;
const isCalfWork = (name: string) => CALF_KEYS.some((k) => findExercise([{ name }], guideEntry(k)));
export function baseCalfDone(sessions: Session[], date: string): number {
  const monday = mondayOf(date);
  return sessions.filter((s) => s.status === 'done' && s.date >= monday && s.date <= addDays(monday, 6) && s.exercises.some((e) => isCalfWork(e.name) && e.sets.some((x) => x.done))).length;
}
export function baseCalfRows(exercises: Exercise[], light: boolean): TemplateRow[] {
  const c = calfRows(0);
  return (light ? [LIGHT_ISO] : [c.raise, c.soleo, c.iso]).flatMap(([key, sets, repMin, repMax, startLoad, restSec]) => {
    const id = findExercise(exercises, guideEntry(key))?.id;
    return id ? [{ exerciseId: id, sets, repMin, repMax, startLoad, restSec }] : [];
  });
}
/** Prima dell'inizio: salti e calf a una gamba della scheda vecchia lasciano il posto alla fase 0. */
export const notYet = (ex: Pick<Exercise, 'name'>) => ['squat_jump', 'skater', 'calf'].some((k) => findExercise([ex], guideEntry(k)));

/** Le righe che la seduta avrebbe oggi se sto bene: per Oggi e Scheda. */
export function todayRows(data: { settings: AppSettings; sessions: Session[]; matches: Match[]; marks: DayMark[]; exercises: Exercise[]; templates: Template[] }, kind: SessionKind, today: string): TemplateRow[] {
  const { settings, sessions } = data;
  const start = settings.athletic!.start;
  const next = addDays(today, 1);
  const f = footballContext(today, data.matches, trainingDates(next, next, settings.trainingWeekday, settings.startDate, data.marks), sessions);
  return rowsForDay(data.templates.find((t) => t.code === kind)?.rows ?? [], data.exercises, {
    week: athleticWeek(start, today), phase: calfPhase(settings.calf, start, today), jump: runGates(settings.calf, sessions, start, today).jump, check: defaultCheck(kind, settings.calf, today, f),
  });
}

export const calfPhase = (calf: CalfSetting | undefined, start: string, date: string) => phaseToday(calf, athleticWeek(start, date), date);

export function weekHint(week: number): string {
  if (week > ATHLETIC_WEEKS) return 'Piano finito: tieni questi numeri finché non decidi il prossimo.';
  const reps = week <= 4 ? 'Esercizi pesanti a 6-8 ripetizioni, con 3 di margine.' : 'Esercizi pesanti a 4-6 ripetizioni, con 2-3 di margine.';
  return `Settimana ${week} di ${ATHLETIC_WEEKS}. ${DELOAD_WEEKS.includes(week) ? 'Scarico: una serie in meno. ' : ''}${reps}`;
}

/** La settimana di questo lunedì segue i giorni nuovi, anche se si guarda prima del cambio. */
export function athleticWeekOn(settings: AppSettings, monday: string): boolean {
  const a = settings.athletic;
  return !!a && !a.off && addDays(monday, 6) >= a.start;
}

/**
 * Con il piano attivo: in questa data c'è una seduta? null se vale ancora la regola di prima (giorni dei promemoria).
 * I giorni del piano si spostano con le partite, quindi non sono quelli fissi dei promemoria.
 */
export function athleticGymDay(settings: AppSettings, matches: Match[], marks: DayMark[], date: string): boolean | null {
  const a = settings.athletic;
  if (!a || a.off || date < a.start) return null;
  const extra = settings.weekExtras?.[date];
  if (extra) return extra !== 'riposo';
  const monday = mondayOf(date);
  return !!athleticDays(monday, matches, trainingDates(monday, addDays(monday, 6), settings.trainingWeekday, settings.startDate, marks))[date];
}

type Days = Partial<Record<number, SessionKind>>;
/** Giorni delle sedute in base alla partita (0 = lunedì), come nella tabella del piano. */
const BY_MATCH: Record<string, Days> = {
  none: { 0: 'A', 3: 'B', 5: 'C' },
  4: { 0: 'A', 1: 'B', 6: 'C' },
  5: { 0: 'C', 1: 'A', 3: 'B' },
  0: { 3: 'C', 4: 'A', 5: 'B' },
};

/** Quanto è sbagliato mettere una seduta in un giorno: da 30 in su è un conflitto con il calcio. */
function dayCost(kind: SessionKind, date: string, matches: Set<string>, trainings: Set<string>): number {
  if (matches.has(date)) return 100;
  let c = trainings.has(date) ? 50 : 0;
  const legs = kind !== 'B';
  if (legs && (matches.has(addDays(date, 1)) || matches.has(addDays(date, 2)))) c += 40;
  if (!legs && matches.has(addDays(date, 1))) c += 10;
  if (matches.has(addDays(date, -1))) c += legs ? 30 : 10;
  return c;
}

/** Giorno di A, B e C nella settimana, spostati quando c'è una partita vicina (anche il lunedì dopo). */
export function athleticDays(monday: string, matches: Match[], trainings: string[]): Record<string, SessionKind> {
  const days = weekDays(monday);
  const md = new Set(matches.map((m) => m.date));
  const td = new Set(trainings);
  const inWeek = days.map((d, i) => (md.has(d) ? i : -1)).filter((i) => i >= 0);
  // due sabati di fila: la seconda settimana A completa il lunedì, riposo il martedì e niente corsa forte
  if (inWeek.length === 1 && inWeek[0] === 5 && !md.has(addDays(monday, 7))) {
    let before = 0;
    while (md.has(addDays(monday, -2 - 7 * before))) before++;
    if (before % 2 === 1 && !td.has(days[0]) && !td.has(days[3])) return { [days[0]]: 'A', [days[3]]: 'B' };
  }
  const base = inWeek.length > 1 ? undefined : !inWeek.length && md.has(addDays(monday, 7)) ? { 0: 'A', 3: 'B', 4: 'C' } as Days : BY_MATCH[inWeek.length ? String(inWeek[0]) : 'none'];
  if (base) {
    const list = Object.entries(base).map(([i, k]) => [days[Number(i)], k!] as const);
    if (list.every(([d, k]) => dayCost(k, d, md, td) < 30)) return Object.fromEntries(list);
  }
  const pref = BY_MATCH.none;
  let best: Record<string, SessionKind> = {};
  let bestCost = Infinity;
  for (let a = 0; a < 7; a++) for (let b = 0; b < 7; b++) for (let c = 0; c < 7; c++) {
    if (a === b || b === c || a === c) continue;
    let cost = dayCost('A', days[a], md, td) + dayCost('B', days[b], md, td) + dayCost('C', days[c], md, td);
    cost += (pref[a] === 'A' ? 0 : 1) + (pref[b] === 'B' ? 0 : 1) + (pref[c] === 'C' ? 0 : 1);
    if (c === a + 1) cost += 5; // corsa forte il giorno dopo le gambe pesanti
    if (cost < bestCost) { bestCost = cost; best = { [days[a]]: 'A', [days[b]]: 'B', [days[c]]: 'C' }; }
  }
  return best;
}

/** Con le gambe pesanti una volta a settimana la regola è semplice: mai nei 2 giorni prima della partita. */
export function athleticLegWarning(date: string, matches: Match[]): string | null {
  const md = new Set(matches.map((m) => m.date));
  if (md.has(date)) return 'Oggi hai la partita.';
  if (md.has(addDays(date, 1))) return 'Domani hai la partita.';
  if (md.has(addDays(date, 2))) return 'Dopodomani hai la partita.';
  return null;
}

// ---------- attivazione ----------

export interface AthleticBackup { at: number; templates: Pick<Template, 'code' | 'name' | 'rows'>[] }

/** Stacco rumeno col bilanciere: stesso peso totale dei due manubri dell'ultima volta, tolto il bilanciere (20 kg se non inserito). */
function rdlStart(exercises: Exercise[], sessions: Session[], bars: AppSettings['bars'] | undefined, fallback: number): number {
  const dbRdl = findExercise(exercises, guideEntry('rdl'));
  const bar = bars?.find((b) => b.id === 'stacchi')?.weight ?? 20;
  const done = sessions.filter((s) => s.status === 'done' && !s.extra).sort((a, b) => b.date.localeCompare(a.date));
  for (const s of done) {
    const log = s.exercises.find((e) => e.exerciseId === dbRdl?.id && e.sets.length > 0);
    const load = log ? Math.max(...log.sets.map((x) => x.load || 0)) : 0;
    if (load > 0) return Math.max(0, Math.round(load * 2 - bar));
  }
  return fallback;
}

/**
 * Chi ha la scheda calcio attiva passa al piano nuovo da solo il giorno dell'inizio.
 * Gira a ogni avvio: prima dell'inizio segna solo la data, dopo cambia i modelli una volta sola.
 */
export async function ensureAthletic(today: string): Promise<void> {
  await db.transaction('rw', [db.settings, db.exercises, db.templates, db.sessions], async () => {
    let a = (await db.settings.get('athletic'))?.value as AthleticSetting | undefined;
    if (!a) {
      const applied = (await db.settings.get('planApplied'))?.value as { id: string } | undefined;
      if (applied?.id !== PLAN_ID) return;
      a = { start: ATHLETIC_START };
      await db.settings.put({ key: 'athletic', value: a });
    }
    if (a.off) return;
    // gli esercizi del polpaccio servono già nelle feste (fase 0)
    if (!(await db.settings.get('calfExercises'))) {
      await planExerciseIds([{ rows: CALF_KEYS.map((k): PlanRow => [k, 2, 1, 1, 0, 60]) }]);
      await db.settings.put({ key: 'calfExercises', value: true });
    }
    if (a.applied || today < a.start) return;
    await writeAthletic(a);
  });
}

/** Il cambio di scheda è da fare adesso su questo dispositivo? */
export async function athleticDue(today: string): Promise<boolean> {
  const a = (await db.settings.get('athletic'))?.value as AthleticSetting | undefined;
  return !!a && !a.off && !a.applied && today >= a.start;
}

/**
 * Il giorno del cambio prima si riceve dal cloud, poi si cambia: se su un altro dispositivo il piano è già partito,
 * è stato modificato o annullato, quella scelta resta. Senza rete si cambia lo stesso.
 */
export async function switchAthletic(today: string, receive: () => Promise<unknown>, maxMs = 5000): Promise<void> {
  if (await athleticDue(today)) await Promise.race([receive().catch(() => undefined), new Promise((r) => setTimeout(r, maxMs))]);
  await ensureAthletic(today);
}

async function writeAthletic(a: AthleticSetting): Promise<void> {
  const ids = await planExerciseIds(ATHLETIC_PLAN);
  const templates = await db.templates.toArray();
  if (!(await db.settings.get('athleticBackup'))) {
    const backup: AthleticBackup = { at: Date.now(), templates: templates.filter((t) => t.code !== 'MIN').map(({ code, name, rows }) => ({ code, name, rows })) };
    await db.settings.put({ key: 'athleticBackup', value: backup });
  }
  const bars = (await db.settings.get('bars'))?.value as AppSettings['bars'] | undefined;
  const rdl = rdlStart(await db.exercises.toArray(), await db.sessions.toArray(), bars, 20);
  for (const p of ATHLETIC_PLAN) {
    const rows: TemplateRow[] = p.rows.map(([key, sets, repMin, repMax, startLoad, restSec]) => ({
      exerciseId: ids[key], sets, repMin, repMax, startLoad: key === 'rdl_bil' ? rdl : startLoad, restSec,
    }));
    const t = templates.find((x) => x.code === p.code);
    if (t) await db.templates.update(t.id!, { name: p.name, rows });
    else await db.templates.add({ code: p.code, name: p.name, rows });
  }
  await db.settings.put({ key: 'athletic', value: { start: a.start, applied: true } satisfies AthleticSetting });
}

/** Torna alla scheda di prima (o annulla la partenza). */
export async function stopAthletic(): Promise<void> {
  await db.transaction('rw', [db.settings, db.templates], async () => {
    const a = (await db.settings.get('athletic'))?.value as AthleticSetting | undefined;
    if (!a) return;
    const backup = (await db.settings.get('athleticBackup'))?.value as AthleticBackup | undefined;
    if (a.applied && backup) {
      const templates = await db.templates.toArray();
      for (const b of backup.templates) {
        const t = templates.find((x) => x.code === b.code);
        if (t) await db.templates.update(t.id!, { name: b.name, rows: b.rows });
      }
      await db.settings.delete('athleticBackup');
    }
    await db.settings.put({ key: 'athletic', value: { start: a.start, off: true } satisfies AthleticSetting });
  });
}

/** Riattiva il piano: se la data d'inizio è passata parte subito, dalla stessa settimana. */
export async function resumeAthletic(today: string): Promise<void> {
  const a = (await db.settings.get('athletic'))?.value as AthleticSetting | undefined;
  await db.settings.put({ key: 'athletic', value: { start: a?.start ?? ATHLETIC_START } satisfies AthleticSetting });
  await ensureAthletic(today);
}

