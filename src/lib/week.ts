import type { DayMark, Match, Session, SessionKind } from '../db';
import type { AppSettings } from './settings';
import { addDays, mondayOf, weekDays, weekdayMon } from './dates';
import { suggestWeek, trainingDates } from './football';
import { PLAN_ID } from './hypertrophyPlan';
import { athleticDays, athleticOn } from './athleticPlan';

/** A → B → C → A, dalla ultima seduta A/B/C fatta. */
export function nextKindOf(sessions: Session[]): SessionKind {
  const last = sessions
    .filter((s) => s.status === 'done' && ['A', 'B', 'C'].includes(s.kind))
    .sort((a, b) => b.date.localeCompare(a.date) || (b.endedAt ?? 0) - (a.endedAt ?? 0))[0];
  return last ? ({ A: 'B', B: 'C', C: 'A' } as Record<string, SessionKind>)[last.kind] : 'A';
}

/** Giorno fisso di ogni seduta quando è attiva la scheda calcio (0 = lunedì). */
export const PLAN_DAYS: Record<number, SessionKind> = { 0: 'A', 1: 'B', 6: 'C' };

export interface WeekDay {
  date: string;
  planned: SessionKind | 'gym' | null; // gym = giorno di palestra senza seduta fissa
  extra: boolean; // seduta aggiunta a mano per quel giorno
  suggested: boolean; // consigliato dal calcolo calcio (se non ci sono giorni fissi)
  legsOk: boolean;
  done: Session[];
  training: boolean;
  match: Match | null;
  skipped: boolean;
  sick: boolean;
  holiday: string | null; // nome della festa, se segnata
}

export function weekPlan(sessions: Session[], marks: DayMark[], matches: Match[], settings: AppSettings, monday: string, today: string): WeekDay[] {
  const trainings = trainingDates(monday, addDays(monday, 6), settings.trainingWeekday, settings.startDate, marks);
  const sunday = addDays(monday, 6);
  // la settimana in cui parte il piano nuovo segue già i giorni nuovi
  const ath = athleticOn(settings, monday) || athleticOn(settings, sunday) ? athleticDays(monday, matches, trainings) : null;
  const planOn = !!ath || settings.planApplied?.id === PLAN_ID;
  const fixed = planOn || settings.gymDays.length > 0;
  const sugg = fixed ? [] : suggestWeek(monday, matches, trainings, today, settings.weeklyGoal);
  return weekDays(monday).map((date) => {
    const wd = weekdayMon(date);
    const s = sugg.find((x) => x.date === date);
    const extra = settings.weekExtras?.[date] ?? null;
    return {
      date,
      extra: !!extra,
      planned: extra === 'riposo' ? null : extra ?? (ath ? ath[date] ?? null : planOn ? PLAN_DAYS[wd] ?? null : settings.gymDays.includes(wd) ? 'gym' : null),
      suggested: !!s,
      legsOk: s ? s.legsOk : true,
      done: sessions.filter((x) => x.status === 'done' && x.date === date),
      training: trainings.includes(date),
      match: matches.find((m) => m.date === date) ?? null,
      skipped: marks.some((m) => m.date === date && m.type === 'skipped'),
      sick: marks.some((m) => m.date === date && m.type === 'sick'),
      holiday: marks.find((m) => m.date === date && m.type === 'holiday')?.reason || (marks.some((m) => m.date === date && m.type === 'holiday') ? 'Festa' : null),
    };
  });
}

/** Prossimo giorno con una seduta A, B, C o minima in programma, da `from` in poi (due settimane). */
export function nextPlanned(sessions: Session[], marks: DayMark[], matches: Match[], settings: AppSettings, from: string): { date: string; kind: SessionKind } | null {
  const monday = mondayOf(from);
  for (const m of [monday, addDays(monday, 7)])
    for (const d of weekPlan(sessions, marks, matches, settings, m, from))
      if (d.date >= from && !d.done.length && !d.skipped && !d.sick && !d.holiday && d.planned && d.planned !== 'gym') return { date: d.date, kind: d.planned };
  return null;
}

/** Stima della durata: serie × (circa 40" di lavoro + recupero), arrotondata a 5 minuti. */
export function estimateMin(rows: { sets: number; restSec: number }[]): number {
  const sec = rows.reduce((a, r) => a + r.sets * (40 + r.restSec), 0) + 5 * 60;
  return Math.max(10, Math.round(sec / 300) * 5);
}
