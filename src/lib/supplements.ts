import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Measurement } from '../db';
import { addDays } from './dates';

/**
 * Proteine e creatina.
 * Nessuna tabella nuova (compatibilità con la sincronizzazione): ogni giorno è una riga di `settings`
 * con chiave `supp:AAAA-MM-GG`. Una riga per giorno = in sync vince la modifica più recente di quel giorno,
 * senza toccare gli altri giorni né le sedute.
 */
export interface SuppDay {
  creatine: number[]; // un orario (ms) per ogni compressa presa
  protein: { g: number; at: number; shake?: boolean }[]; // ogni assunzione di proteine, in grammi (shake = proteine in polvere)
}

export interface NutritionPrefs {
  creatineDaily: number; // compresse al giorno
  creatineGramsPerTab: number | null; // grammi di creatina per compressa (dall'etichetta), facoltativo
  proteinPerKg: number; // obiettivo giornaliero in g per kg di peso
  scoopPowderG: number; // grammi di polvere in un misurino
  powderPct: number; // proteine per 100 g di polvere (dall'etichetta)
  mealsG: number | null; // proteine dai pasti in un giorno tipico; null = stima automatica
}

export const DEFAULT_NUTRITION: NutritionPrefs = { creatineDaily: 3, creatineGramsPerTab: null, proteinPerKg: 1.8, scoopPowderG: 30, powderPct: 75, mealsG: null };

/** Senza dati, stima delle proteine dai pasti di una dieta normale: circa 1,2 g per kg. */
export const MEALS_GUESS_PER_KG = 1.2;

/** Fascia per ipertrofia di chi si allena con i pesi (e per gli sport di squadra): 1,6-2,2 g/kg al giorno. */
export const PROTEIN_RANGE = { min: 1.6, max: 2.2 } as const;

export const SUPP_PREFIX = 'supp:';
const key = (date: string) => SUPP_PREFIX + date;
const EMPTY: SuppDay = { creatine: [], protein: [] };

export function normDay(v: unknown): SuppDay {
  const o = (v ?? {}) as Partial<SuppDay>;
  return { creatine: Array.isArray(o.creatine) ? o.creatine : [], protein: Array.isArray(o.protein) ? o.protein : [] };
}

export async function getDay(date: string): Promise<SuppDay> {
  return normDay((await db.settings.get(key(date)))?.value);
}

async function saveDay(date: string, d: SuppDay) {
  if (!d.creatine.length && !d.protein.length) await db.settings.delete(key(date));
  else await db.settings.put({ key: key(date), value: d });
}

/** Orario della registrazione: adesso se è oggi, altrimenti mezzogiorno di quel giorno (aggiunta a posteriori). */
function stamp(date: string, today: string): number {
  return date === today ? Date.now() : new Date(date + 'T12:00').getTime();
}

export async function addCreatine(date: string, today: string, max: number) {
  const d = await getDay(date);
  if (d.creatine.length >= max) return d;
  const next = { ...d, creatine: [...d.creatine, stamp(date, today)] };
  await saveDay(date, next);
  return next;
}

export async function removeCreatine(date: string) {
  const d = await getDay(date);
  await saveDay(date, { ...d, creatine: d.creatine.slice(0, -1) });
}

export async function addProtein(date: string, today: string, g: number, shake = false) {
  if (!(g > 0)) return;
  const d = await getDay(date);
  const entry = shake ? { g: Math.round(g), at: stamp(date, today), shake: true } : { g: Math.round(g), at: stamp(date, today) };
  await saveDay(date, { ...d, protein: [...d.protein, entry] });
}

export async function removeProtein(date: string, index: number) {
  const d = await getDay(date);
  await saveDay(date, { ...d, protein: d.protein.filter((_, i) => i !== index) });
}

export const proteinTotal = (d: SuppDay) => d.protein.reduce((s, p) => s + p.g, 0);

/** Proteine in un misurino di polvere. */
export const scoopProtein = (p: NutritionPrefs) => Math.round((p.scoopPowderG * p.powderPct) / 100);

export interface PowderPlan {
  meals: number; // proteine dai pasti usate per il calcolo
  mealsSource: 'manual' | 'logged' | 'guess';
  loggedDays: number;
  gap: number; // proteine da coprire con la polvere
  powderG: number; // grammi di polvere al giorno
  scoops: number; // misurini (a mezzi)
  shakes: number; // quanti shake (max 1 misurino e mezzo a shake)
  capped: boolean; // il buco è più grande di quanto conviene coprire con la polvere
}

/** Proteine dai pasti: valore scelto a mano, altrimenti media dei giorni con pasti segnati (almeno 3 negli ultimi 14), altrimenti stima. */
export function mealsEstimate(days: Map<string, SuppDay>, today: string, weightKg: number, manual: number | null) {
  if (manual !== null && manual >= 0) return { meals: manual, source: 'manual' as const, loggedDays: 0 };
  const vals: number[] = [];
  for (let i = 1; i <= 14; i++) {
    const d = days.get(addDays(today, -i));
    const food = d ? d.protein.filter((p) => !p.shake).reduce((s, p) => s + p.g, 0) : 0;
    if (food > 0) vals.push(food);
  }
  if (vals.length >= 3) return { meals: r5(vals.reduce((a, b) => a + b, 0) / vals.length), source: 'logged' as const, loggedDays: vals.length };
  return { meals: r5(weightKg * MEALS_GUESS_PER_KG), source: 'guess' as const, loggedDays: vals.length };
}

/** Polvere che serve per arrivare all'obiettivo oltre ai pasti. Al massimo 2 shake: il resto va cercato nel cibo. */
export function powderPlan(target: number, meals: { meals: number; source: PowderPlan['mealsSource']; loggedDays: number }, prefs: NutritionPrefs): PowderPlan {
  const perScoop = Math.max(1, (prefs.scoopPowderG * prefs.powderPct) / 100);
  const maxScoops = 3; // oltre 3 misurini al giorno meglio aggiungere cibo
  const rawGap = Math.max(0, target - meals.meals);
  let scoops = Math.round((rawGap / perScoop) * 2) / 2; // a mezzi misurini
  if (scoops === 0 && rawGap >= perScoop / 4) scoops = 0.5;
  const capped = scoops > maxScoops;
  scoops = Math.min(scoops, maxScoops);
  const gap = scoops > 0 ? rawGap : 0;
  return {
    meals: meals.meals, mealsSource: meals.source, loggedDays: meals.loggedDays, gap,
    powderG: Math.round(scoops * prefs.scoopPowderG), scoops,
    shakes: scoops === 0 ? 0 : scoops <= 2 ? 1 : 2, capped,
  };
}

/** Ultimo peso registrato in Corpo (null se non c'è). */
export function latestWeight(measures: Measurement[]): { kg: number; date: string } | null {
  const m = measures.filter((x) => x.weight && x.weight > 0).sort((a, b) => b.date.localeCompare(a.date))[0];
  return m ? { kg: m.weight!, date: m.date } : null;
}

export interface ProteinPlan {
  weight: number;
  min: number; // g/giorno
  target: number;
  max: number;
  perMeal: number; // obiettivo diviso su 4 pasti
}

const r5 = (n: number) => Math.round(n / 5) * 5;

export function proteinPlan(weightKg: number, perKg: number): ProteinPlan {
  return {
    weight: weightKg,
    min: r5(weightKg * PROTEIN_RANGE.min),
    target: r5(weightKg * perKg),
    max: r5(weightKg * PROTEIN_RANGE.max),
    perMeal: r5((weightKg * perKg) / 4),
  };
}

/** Creatina: giorni completi di fila (oggi conta solo se già completo, così la striscia non "cade" la mattina). */
export function creatineStreak(days: Map<string, SuppDay>, today: string, daily: number): number {
  const full = (d: string) => (days.get(d)?.creatine.length ?? 0) >= daily;
  let n = full(today) ? 1 : 0;
  for (let d = addDays(today, -1); full(d); d = addDays(d, -1)) n++;
  return n;
}

/** Creatina: giorni completi negli ultimi `span` giorni (oggi incluso). */
export function creatineRecent(days: Map<string, SuppDay>, today: string, daily: number, span = 30): number {
  let n = 0;
  for (let i = 0; i < span; i++) if ((days.get(addDays(today, -i))?.creatine.length ?? 0) >= daily) n++;
  return n;
}

export function useNutritionPrefs(): NutritionPrefs | undefined {
  return useLiveQuery(async () => ({ ...DEFAULT_NUTRITION, ...((await db.settings.get('nutrition'))?.value as Partial<NutritionPrefs> | undefined) }), []);
}

export async function setNutritionPrefs(p: Partial<NutritionPrefs>) {
  const cur = ((await db.settings.get('nutrition'))?.value ?? {}) as Partial<NutritionPrefs>;
  await db.settings.put({ key: 'nutrition', value: { ...cur, ...p } });
}

/** Tutti i giorni registrati, per calendario e strisce. */
export function useSuppDays(): Map<string, SuppDay> | undefined {
  return useLiveQuery(async () => {
    const rows = await db.settings.where('key').startsWith(SUPP_PREFIX).toArray();
    return new Map(rows.map((r) => [r.key.slice(SUPP_PREFIX.length), normDay(r.value)]));
  }, []);
}

export { EMPTY as EMPTY_SUPP_DAY };
