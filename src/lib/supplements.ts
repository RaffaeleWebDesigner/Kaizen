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
  protein: { g: number; at: number }[]; // ogni assunzione di proteine, in grammi
}

export interface NutritionPrefs {
  creatineDaily: number; // compresse al giorno
  creatineGramsPerTab: number | null; // grammi di creatina per compressa (dall'etichetta), facoltativo
  proteinPerKg: number; // obiettivo giornaliero in g per kg di peso
  scoopG: number; // grammi di proteine in un misurino / shake
}

export const DEFAULT_NUTRITION: NutritionPrefs = { creatineDaily: 3, creatineGramsPerTab: null, proteinPerKg: 1.8, scoopG: 25 };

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

export async function addProtein(date: string, today: string, g: number) {
  if (!(g > 0)) return;
  const d = await getDay(date);
  await saveDay(date, { ...d, protein: [...d.protein, { g: Math.round(g), at: stamp(date, today) }] });
}

export async function removeProtein(date: string, index: number) {
  const d = await getDay(date);
  await saveDay(date, { ...d, protein: d.protein.filter((_, i) => i !== index) });
}

export const proteinTotal = (d: SuppDay) => d.protein.reduce((s, p) => s + p.g, 0);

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
