import { db, type Exercise, type Match, type Session, type SessionKind, type Template, type TemplateRow } from '../db';
import { addDays, diffDays, weekDays } from './dates';
import { findExercise } from './exerciseGuide';
import { PLAN_ID, guideEntry, planExerciseIds, type PlanRow } from './hypertrophyPlan';
import type { AppSettings } from './settings';

/**
 * Piano "Forza e corsa" (22/12/2026, approvato da Raffa): esterno di centrocampo, asciutto, forza pura sopra e sotto, più fiato.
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
    code: 'A', name: 'Seduta A · gambe pesanti, petto e schiena', focus: 'Forza pura: alterna panca e rematore, una serie per uno',
    rows: [
      ['squat_jump', 3, 4, 5, 0, 90],
      ['bulgaro', 4, 4, 6, 6, 150],
      ['rdl_bil', 3, 5, 6, 20, 150],
      ['panca_piana_man', 4, 4, 6, 14, 90],
      ['rem_incl', 4, 6, 8, 10, 90],
      ['nordic', 2, 3, 6, 0, 120],
    ],
  },
  {
    code: 'B', name: 'Seduta B · parte alta da contrasto', focus: 'Forza pura: alterna trazioni e shoulder press, poi curl e French press',
    rows: [
      ['trazioni', 4, 4, 6, 0, 90],
      ['shoulder', 4, 4, 6, 8, 90],
      ['dip', 3, 5, 8, 0, 120],
      ['pulley', 3, 6, 8, 60, 120],
      ['hipthrust', 3, 5, 6, 30, 120],
      ['copenhagen', 2, 15, 30, 0, 60],
      ['pallof', 2, 10, 12, 15, 60],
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

/** Righe pesanti: nelle prime 4 settimane si fanno a 6-8 ripetizioni per abituare tendini e tecnica. */
const HEAVY = new Set(['bulgaro', 'rdl_bil', 'panca_piana_man', 'trazioni', 'shoulder', 'hipthrust']);

/** Riga del modello adattata alla settimana: fascia 6-8 all'inizio e una serie in meno nello scarico. */
export function rowForWeek(row: TemplateRow, ex: Pick<Exercise, 'name'>, week: number): TemplateRow {
  let r = row;
  const heavy = [...HEAVY].some((k) => findExercise([ex], guideEntry(k)));
  if (week <= 4 && heavy && r.repMax <= 6) r = { ...r, repMin: 6, repMax: 8 };
  if (DELOAD_WEEKS.includes(week)) r = { ...r, sets: Math.max(1, r.sets - 1) };
  return r;
}

export function weekHint(week: number): string {
  if (week > ATHLETIC_WEEKS) return 'Piano finito: tieni questi numeri finché non decidi il prossimo.';
  const reps = week <= 4 ? 'Esercizi pesanti a 6-8 ripetizioni, con 3 di margine.' : 'Esercizi pesanti a 4-6 ripetizioni, con 2-3 di margine.';
  return `Settimana ${week} di ${ATHLETIC_WEEKS}. ${DELOAD_WEEKS.includes(week) ? 'Scarico: una serie in meno. ' : ''}${reps}`;
}

type Days = Partial<Record<number, SessionKind>>;
/** Giorni delle sedute in base alla partita (0 = lunedì), come nella tabella del piano. */
const BY_MATCH: Record<string, Days> = {
  none: { 0: 'A', 1: 'B', 6: 'C' },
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
  const base = inWeek.length > 1 ? undefined : BY_MATCH[inWeek.length ? String(inWeek[0]) : 'none'];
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

interface AthleticBackup { at: number; templates: Pick<Template, 'code' | 'name' | 'rows'>[] }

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
    if (a.off || a.applied || today < a.start) return;
    await writeAthletic(a);
  });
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

