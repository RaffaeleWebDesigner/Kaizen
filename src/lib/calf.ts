import { db, type ExerciseLog, type Session, type Target } from '../db';
import { addDays, diffDays } from './dates';
import { findExercise } from './exerciseGuide';
import { guideEntry, type PlanRow } from './hypertrophyPlan';

/**
 * Polpaccio sinistro (programma v3, 22/12/2026): fasi di rinforzo, semaforo, confronto tra le gambe
 * e controlli che aprono salti, sprint e test. Le settimane sono il primo momento possibile, mai una scadenza.
 */
export type Light = 'green' | 'yellow' | 'red';
export type Phase = 0 | 1 | 2 | 3;

export interface CalfSetting {
  phase?: Phase; // fase raggiunta con il tocco di Raffa (senza: 0 prima del piano, poi 1)
  lights?: { date: string; light: Light; stab?: boolean }[];
  tests?: { date: string; left: number; right: number }[];
  hop?: string; // giorno dei 10 saltelli a sinistra riusciti
  physio?: string; // visto dal fisioterapista dopo una fitta
  visit?: string; // visita medico-sportiva confermata valida
}

const byDate = <T extends { date: string }>(a: T, b: T) => a.date.localeCompare(b.date);
const RANK: Record<Light, number> = { green: 0, yellow: 1, red: 2 };

export const lightsUpTo = (c: CalfSetting | undefined, date: string) => [...(c?.lights ?? [])].filter((l) => l.date <= date).sort(byDate);
export const currentLight = (c: CalfSetting | undefined, date: string): Light | null => lightsUpTo(c, date).pop()?.light ?? null;
export const lightOn = (c: CalfSetting | undefined, date: string) => c?.lights?.find((l) => l.date === date)?.light ?? null;
export const lastTest = (c: CalfSetting | undefined, date: string) => [...(c?.tests ?? [])].filter((t) => t.date <= date).sort(byDate).pop() ?? null;

/** Verde da n settimane: segnato almeno da allora, e mai giallo o rosso nel frattempo. */
export function greenWeeks(c: CalfSetting | undefined, date: string, n: number): boolean {
  const l = lightsUpTo(c, date);
  const from = addDays(date, -7 * n);
  return l.length > 0 && l[0].date <= addDays(from, 2) && currentLight(c, date) === 'green'
    && l.every((x) => x.light === 'green' || x.date < from);
}

/** Segna il semaforo. Nello stesso giorno resta il colore peggiore, a meno di una correzione. */
export async function setLight(date: string, light: Light, opts: { stab?: boolean; fix?: boolean } = {}): Promise<void> {
  await patchCalf((c) => {
    const old = c.lights?.find((x) => x.date === date);
    if (old && !opts.fix && RANK[old.light] > RANK[light]) return {};
    const stab = light === 'red' && (opts.stab || (!opts.fix && old?.stab));
    const entry = { date, light, ...(stab ? { stab: true } : {}) };
    return { lights: [...(c.lights ?? []).filter((x) => x.date !== date), entry].sort(byDate).slice(-200) };
  });
}

export async function patchCalf(f: (c: CalfSetting) => Partial<CalfSetting>): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    const c = ((await db.settings.get('calf'))?.value as CalfSetting | undefined) ?? {};
    await db.settings.put({ key: 'calf', value: { ...c, ...f(c) } });
  });
}

// ---------- rientro dopo un rosso ----------

export type Comeback = 'physio' | 'wait' | 'easy' | null;

const easyDone = (s: Session) => s.status === 'done' && s.run?.week === 0 && !s.run.bike && s.run.steps.some((x) => x.kind === 'easy' && x.done);

/** Cosa manca per tornare a correre forte dopo un rosso: fisioterapista, 2 giorni senza dolore, una corsa facile andata bene. */
export function comeback(c: CalfSetting | undefined, sessions: Session[], date: string): Comeback {
  const lights = lightsUpTo(c, date);
  const red = lights.filter((l) => l.light === 'red').pop();
  if (!red) return null;
  const stab = lights.filter((l) => l.stab).pop();
  if (stab && !(c?.physio && c.physio >= stab.date)) return 'physio';
  const ok = lights.find((l) => l.date >= addDays(red.date, 2) && l.light === 'green');
  if (!ok || currentLight(c, date) !== 'green') return 'wait';
  // corsa facile fatta e verde anche il giorno dopo (o più avanti)
  const run = sessions.filter((s) => easyDone(s) && s.date >= ok.date).map((s) => s.date).sort()[0];
  return run && lights.some((l) => l.date > run && l.light === 'green') ? null : 'easy';
}

// ---------- controlli per sprint, salti e test ----------

export type GateKey = 'sprint80' | 'sprint20' | 'sprint30' | 'jump' | 'yoyo' | 'sec30';
export interface Gate { key: GateKey; label: string; week: number; ok: boolean; missing: string[] }

const GATE: Record<GateKey, { label: string; week: number }> = {
  sprint80: { label: 'Sprint da 20 m all’80-90%', week: 1 },
  sprint20: { label: 'Sprint da 20 m pieni', week: 3 },
  jump: { label: 'Squat jump', week: 4 },
  yoyo: { label: 'Test Yo-Yo', week: 4 },
  sprint30: { label: 'Sprint da 30 m', week: 5 },
  sec30: { label: 'Ripetute da 30 secondi', week: 9 },
};

const sprinted = (s: Session, level: number) => s.status === 'done' && !!s.run && s.run.week > 0 && !s.run.bike && (s.run.opts?.sprint ?? 0) >= level && s.run.steps.some((x) => x.kind === 'sprint' && x.done);

export function gates(c: CalfSetting | undefined, sessions: Session[], start: string, date: string): Gate[] {
  const week = Math.floor(diffDays(date, start) / 7) + 1;
  const past = sessions.filter((s) => s.date >= start && s.date < date && s.status === 'done');
  const t = lastTest(c, date);
  const reps = (n: number) => (t && t.left >= n ? [] : [`${n} ripetizioni lente a sinistra${t ? ` (adesso ${t.left})` : ''}`]);
  const even = () => (!t || Math.abs(t.left - t.right) <= 2 ? [] : [`differenza tra le gambe di 2 al massimo (adesso ${Math.abs(t.left - t.right)})`]);
  // chi ha già iniziato non riparte da zero per un giallo passato: basta il verde di adesso e nessun rosso recente
  const calm = currentLight(c, date) === 'green' && !lightsUpTo(c, date).some((l) => l.light === 'red' && l.date > addDays(date, -14));
  const green = (n: number, begun: boolean) => ((begun && calm) || greenWeeks(c, date, n) ? [] : [`polpaccio verde da ${n} settimane`]);
  const strides = sessions.filter((s) => s.status === 'done' && s.date < date && s.run?.week === 0 && s.run.steps.some((x) => x.kind === 'sprint' && x.done)).length;
  const full20 = past.filter((s) => sprinted(s, 2)).length;
  const missing: Record<GateKey, string[]> = {
    sprint80: [...green(2, past.some((s) => sprinted(s, 1))), ...(strides >= 2 ? [] : [`2 corse facili con allunghi (fatte ${strides})`]), ...reps(10)],
    sprint20: [...green(2, full20 > 0), ...(c?.hop ? [] : ['10 saltelli piccoli a sinistra senza dolore né paura'])],
    jump: [...green(2, past.some((s) => s.exercises.some((e) => /squat jump/i.test(e.name) && e.sets.some((x) => x.done)))), ...reps(12), ...even()],
    yoyo: [...green(2, false), ...reps(12), ...even()],
    sprint30: [...reps(15), ...even(), ...(full20 >= 2 ? [] : [`20 m pieni in 2 corse (fatte ${full20})`]), ...green(2, past.some((s) => sprinted(s, 3)))],
    sec30: [...green(3, past.some((s) => s.run?.steps.some((x) => x.kind === 'work' && x.done && (x.sec ?? 0) <= 30))), ...reps(15)],
  };
  missing.sprint20.unshift(...missing.sprint80);
  // 15 ripetizioni comprendono le 10 dei primi sprint
  missing.sprint30.unshift(...missing.sprint20.filter((m) => !m.startsWith('10 ripetizioni')));
  return (Object.keys(GATE) as GateKey[]).map((key) => {
    const g = GATE[key];
    const m = [...new Set([...(week < g.week ? [`settimana ${g.week}`] : []), ...missing[key]])];
    return { key, ...g, ok: m.length === 0, missing: m };
  });
}

/** Cosa può entrare nella corsa di oggi. sprint: 0 niente, 1 = 20 m all'80-90%, 2 = 20 m pieni, 3 = 30 m. */
export function runGates(c: CalfSetting | undefined, sessions: Session[], start: string, date: string) {
  const ok = Object.fromEntries(gates(c, sessions, start, date).map((g) => [g.key, g.ok])) as Record<GateKey, boolean>;
  return { sprint: (ok.sprint30 ? 3 : ok.sprint20 ? 2 : ok.sprint80 ? 1 : 0) as 0 | 1 | 2 | 3, test: ok.yoyo, sec30: ok.sec30, jump: ok.jump };
}

// ---------- fasi ----------

export const CALF_KEYS = ['calf_due', 'calf_uno', 'soleo', 'calf_iso', 'calf_iso_uno'] as const;
export const PHASE_NAME: Record<Phase, string> = { 0: 'Base', 1: 'Forza a due gambe', 2: 'Una gamba con appoggio', 3: 'Una gamba con carico' };
const FIRST_WEEK: Record<Phase, number> = { 0: 0, 1: 1, 2: 4, 3: 7 };

/** Isometrico leggero a due gambe: l'unico lavoro per il polpaccio vicino al calcio e nelle sedute ridotte. */
export const LIGHT_ISO: PlanRow = ['calf_iso', 2, 30, 30, 0, 45];

const ROWS: Record<Phase, { raise: PlanRow; soleo: PlanRow; iso: PlanRow }> = {
  0: { raise: ['calf_due', 2, 12, 12, 0, 60], soleo: ['soleo', 2, 12, 12, 4, 60], iso: ['calf_iso', 2, 30, 30, 0, 45] },
  1: { raise: ['calf_due', 2, 12, 15, 0, 60], soleo: ['soleo', 2, 10, 12, 4, 60], iso: ['calf_iso', 2, 30, 40, 0, 30] },
  2: { raise: ['calf_uno', 2, 6, 10, 0, 60], soleo: ['soleo', 2, 10, 12, 4, 60], iso: ['calf_iso_uno', 2, 20, 30, 0, 30] },
  3: { raise: ['calf_uno', 3, 8, 12, 0, 60], soleo: ['soleo', 2, 8, 12, 4, 60], iso: ['calf_iso_uno', 2, 30, 30, 0, 30] },
};
export const calfRows = (p: Phase) => ROWS[p];

/** Fase raggiunta. */
export const phaseOf = (c: CalfSetting | undefined, week: number): Phase => (week < 1 ? 0 : (Math.max(1, c?.phase ?? 1) as Phase));
/** Fase di oggi: con il giallo si torna a quella prima. */
export function phaseToday(c: CalfSetting | undefined, week: number, date: string): Phase {
  const p = phaseOf(c, week);
  return currentLight(c, date) === 'yellow' && p > 1 ? ((p - 1) as Phase) : p;
}

/** Settimane in cui la corsa cambia di più: niente cambi di fase. */
const NO_CHANGE = [3, 5, 9];
const isKey = (name: string, keys: readonly string[]) => keys.some((k) => findExercise([{ name }], guideEntry(k)));

/** Tutte le serie al massimo della fascia, senza dolore e con 3 ripetizioni di margine. */
const atTop = (l: ExerciseLog, repMax: number) => l.sets.length > 0 && l.sets.every((x) => x.done && x.reps >= repMax) && !l.pain && !l.stopped && (l.rir ?? 0) >= 3;

/** Cosa manca per la fase dopo. null se è l'ultima. */
export function nextPhase(c: CalfSetting | undefined, sessions: Session[], start: string, date: string): { phase: Phase; missing: string[] } | null {
  const week = Math.floor(diffDays(date, start) / 7) + 1;
  const p = phaseOf(c, week);
  if (p === 3 || week < 1) return null;
  const next = (p + 1) as Phase;
  const [key, , , top] = ROWS[p].raise;
  const as = sessions.filter((s) => s.status === 'done' && s.kind === 'A' && s.date >= start).sort(byDate)
    .map((s) => s.exercises.find((e) => isKey(e.name, [key]))).filter((l): l is ExerciseLog => !!l);
  const twice = as.some((l, i) => i > 0 && atTop(l, top) && atTop(as[i - 1], top));
  const t = lastTest(c, date);
  const need = next === 2 ? 10 : 15;
  const missing = [
    week < FIRST_WEEK[next] ? `settimana ${FIRST_WEEK[next]}` : null,
    NO_CHANGE.includes(week) ? `settimana ${week + 1}: in questa cambia già la corsa` : null,
    twice ? null : `${top} ripetizioni in tutte le serie per 2 sedute A di fila, con 3 di margine`,
    currentLight(c, date) === 'green' ? null : 'polpaccio verde',
    t && t.left >= need ? null : `${need} ripetizioni lente a sinistra${t ? ` (adesso ${t.left})` : ''}`,
    next === 3 && t && Math.abs(t.left - t.right) > 2 ? 'differenza tra le gambe di 2 al massimo' : null,
  ].filter((x): x is string => !!x);
  return { phase: next, missing };
}

/** Confronto tra le gambe da fare: prima dell'inizio e nelle settimane 4 e 8. */
export function testDue(c: CalfSetting | undefined, start: string, date: string): boolean {
  const week = Math.floor(diffDays(date, start) / 7) + 1;
  if (week > 12) return false;
  const from = week >= 8 ? addDays(start, 49) : week >= 4 ? addDays(start, 21) : null;
  const t = lastTest(c, date);
  return !t || (from !== null && t.date < from);
}

/**
 * Obiettivo del polpaccio: una cosa alla volta. +1 ripetizione (o +5 secondi) solo con 3 di margine;
 * in cima alla fascia ci si resta per due sedute, poi il carico più piccolo possibile.
 */
export function calfTarget(row: { sets: number; repMin: number; repMax: number; startLoad: number }, ex: { id?: number; type: string; increment: number }, history: Session[], date: string, hold: boolean): Target {
  const logs = history.filter((s) => s.status === 'done' && !s.extra && s.date <= date)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((s) => ({ date: s.date, log: s.exercises.find((e) => e.exerciseId === ex.id && e.sets.length > 0) }))
    .filter((x): x is { date: string; log: ExerciseLog } => !!x.log);
  const last = logs[0];
  if (!last) return { sets: row.sets, reps: row.repMin, load: row.startLoad, kind: 'first', message: 'Prima volta: comincia dal sinistro, lento, e tieni 3 ripetizioni di margine.' };
  const load = last.log.sets[0].load;
  const done = Math.min(...last.log.sets.map((x) => x.reps));
  const reps = Math.min(row.repMax, Math.max(row.repMin, done));
  const same = (message: string, kind: Target['kind'] = 'same'): Target => ({ sets: row.sets, reps, load, kind, message });
  if (last.log.pain) return same('L’ultima volta hai segnato dolore: nessun aumento. Se torna, chiudi l’esercizio.', 'pain');
  if (diffDays(date, last.date) > 14) return { sets: row.sets, reps: row.repMin, load, kind: 'restart', message: 'Sei fermo da più di due settimane: riparti dal minimo della fascia.' };
  if (hold) return { ...same('Oggi niente aumenti: stesso obiettivo dell’ultima volta.'), hold: true };
  if (done > row.repMax || done < row.repMin) return same('Fascia nuova: parti da qui, lento e con 3 ripetizioni di margine.');
  if (!last.log.sets.every((x) => x.done) || (last.log.rir ?? 0) < 3) return same('Stesso obiettivo: si sale solo con tutte le serie fatte e RIR 3 segnato.');
  if (reps < row.repMax) {
    const up = ex.type === 'time' ? 5 : 1;
    return { sets: row.sets, reps: Math.min(row.repMax, reps + up), load, kind: 'reps', message: ex.type === 'time' ? '+5 secondi. Un passo piccolo.' : '+1 ripetizione per serie, sempre lenta.' };
  }
  if (ex.increment <= 0) return same('Sei in cima alla fascia: tieni così.', 'top');
  if (!logs[1] || !atTop(logs[1].log, row.repMax) || logs[1].log.sets[0].load !== load) return same('In cima alla fascia: confermala ancora una volta prima di aumentare.', 'top');
  return { sets: row.sets, reps: row.repMin, load: load + ex.increment, kind: 'load', message: 'Due sedute piene: il peso più piccolo possibile in più e si riparte dal minimo.' };
}
