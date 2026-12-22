import type { ExerciseLog, Measurement, Session } from '../db';
import { addDays, diffDays } from './dates';

/** Ogni quanti giorni chiedere la pesata. */
export const WEIGH_EVERY_DAYS = 7;
/** Dopo quanti giorni senza gambe parte l'avviso: Raffa punta sulla parte alta e gioca a calcio, quindi basta mantenerle (1 seduta ogni 2 settimane). */
export const LEGS_IDLE_DAYS = 14;
/** Serie di gambe vere che servono perché una seduta conti (una minima con 2 serie di goblet non basta). */
export const MIN_LEG_SETS = 3;

export interface WeighIn {
  due: boolean;
  last: { date: string; weight: number } | null;
  daysSince: number | null;
  /** Variazione di peso nelle ultime ~4 settimane (null se mancano i dati). */
  trend: { kg: number; days: number } | null;
}

/**
 * Pesata settimanale: serve per capire se si sta mangiando abbastanza.
 * Scatta se non c'è un peso negli ultimi 7 giorni.
 */
export function weighIn(measurements: Measurement[], today: string): WeighIn {
  const ws = measurements
    .filter((m): m is Measurement & { weight: number } => typeof m.weight === 'number' && m.weight > 0 && m.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const last = ws[ws.length - 1] ?? null;
  const daysSince = last ? diffDays(today, last.date) : null;
  let trend: WeighIn['trend'] = null;
  if (last) {
    // il peso più vicino a 4 settimane prima dell'ultimo, almeno 14 giorni prima
    const ref = [...ws].reverse().find((m) => m.date <= addDays(last.date, -21)) ?? ws.find((m) => diffDays(last.date, m.date) >= 14);
    if (ref) trend = { kg: Math.round((last.weight - ref.weight) * 10) / 10, days: diffDays(last.date, ref.date) };
  }
  return { due: daysSince === null || daysSince >= WEIGH_EVERY_DAYS, last: last && { date: last.date, weight: last.weight }, daysSince, trend };
}

/** Consiglio sul peso (programma v3): asciutto e forte, niente salita forzata. Fermo va bene, in calo no, oltre 1 kg al mese è troppo. */
export function weightAdvice(trend: WeighIn['trend']): string | null {
  if (!trend || trend.days < 14) return null;
  const perMonth = (trend.kg / trend.days) * 30;
  if (perMonth < -0.5) return 'Il peso sta scendendo: aggiungi circa 150 kcal al giorno.';
  if (perMonth > 1.1) return 'Stai salendo veloce: togli 100-150 kcal nei giorni leggeri.';
  if (perMonth < 0.25) return 'Peso stabile: va bene così, se energia e prestazioni sono buone.';
  return 'Sale piano: ritmo giusto.';
}

/** Salti, polpacci e Copenhagen sono gambe ma non bastano a far crescere cosce e glutei. */
const NOT_MAIN_LEG = /jump|salt|skater|copenhagen|calf|polpacc|soleo/i;

function legSetsDone(logs: ExerciseLog[]): number {
  return logs.filter((l) => l.group === 'gambe' && !l.stopped && !NOT_MAIN_LEG.test(l.name ?? '')).reduce((a, l) => a + l.sets.filter((s) => s.done).length, 0);
}

export interface LegsIdle {
  due: boolean;
  /** Data dell'ultima seduta con almeno 3 serie di gambe, null se mai. */
  lastDate: string | null;
  days: number;
}

/**
 * Gambe ferme: giorni dall'ultima seduta con almeno 3 serie di gambe vere fatte (squat, stacchi, affondi, hip thrust...).
 * Se non c'è mai stata, conta dall'inizio del programma.
 */
export function legsIdle(sessions: Session[], today: string, startDate: string): LegsIdle {
  const last = sessions
    .filter((s) => s.status === 'done' && s.date <= today && legSetsDone(s.exercises ?? []) >= MIN_LEG_SETS)
    .map((s) => s.date)
    .sort()
    .pop() ?? null;
  const days = diffDays(today, last ?? startDate);
  return { due: days > LEGS_IDLE_DAYS, lastDate: last, days };
}
