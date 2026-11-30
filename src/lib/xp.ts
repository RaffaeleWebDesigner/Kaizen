import type { ChallengeAttempt, Session, SessionKind } from '../db';
import type { WeekStat } from './stats';

/**
 * Livello da "carriera da calciatore". Tutto calcolato dai dati già salvati: nessuna tabella nuova.
 * Gli XP non toccano il rank (che resta solo carichi e ripetizioni) né i punti della stagione.
 */
export const XP = {
  session: 100, // A, B, C
  free: 60,
  minima: 50, // presentarsi conta
  set: 5,
  record: 30, // nuovo record su un esercizio
  week: 75, // settimana chiusa che tiene la striscia
  challenge: 150, // sfida Goggins completata
};

export const LEVEL_TITLES = [
  'Esordiente', 'Giovanili', 'Primavera', 'Panchinaro', 'Titolare', 'Titolare fisso',
  'Vice capitano', 'Capitano', 'Bandiera', 'Nazionale', 'Pallone d’oro',
];

/** XP totali per raggiungere il livello n (n ≥ 1): 0, 250, 750, 1500, 2500… */
export const levelStart = (n: number) => 125 * n * (n - 1);

export function levelOf(xp: number): number {
  let n = 1;
  while (levelStart(n + 1) <= xp) n++;
  return n;
}

export function levelTitle(n: number): string {
  return n <= LEVEL_TITLES.length ? LEVEL_TITLES[n - 1] : `Leggenda ${n - LEVEL_TITLES.length}`;
}

export interface SessionXp {
  sessionId: number;
  date: string;
  kind: SessionKind;
  base: number;
  sets: number;
  records: string[]; // nomi degli esercizi con record
  total: number;
}

/** Miglior "valore" di una serie: carico, poi ripetizioni a parità di carico. */
const score = (load: number, reps: number) => load * 1000 + reps;

export function sessionXp(sessions: Session[]): SessionXp[] {
  const done = sessions
    .filter((s) => s.status === 'done')
    .sort((a, b) => a.date.localeCompare(b.date) || (a.endedAt ?? 0) - (b.endedAt ?? 0) || (a.id ?? 0) - (b.id ?? 0));
  const best = new Map<number, number>();
  return done.map((s) => {
    const base = s.kind === 'MIN' ? XP.minima : s.kind === 'FREE' ? XP.free : XP.session;
    let sets = 0;
    const records: string[] = [];
    for (const e of s.exercises) {
      const ok = e.sets.filter((x) => x.done);
      sets += ok.length;
      if (!ok.length) continue;
      const top = Math.max(...ok.map((x) => score(x.load ?? 0, x.reps ?? 0)));
      const prev = best.get(e.exerciseId);
      if (prev !== undefined && top > prev) records.push(e.name);
      if (prev === undefined || top > prev) best.set(e.exerciseId, top);
    }
    return { sessionId: s.id!, date: s.date, kind: s.kind, base, sets, records, total: base + sets * XP.set + records.length * XP.record };
  });
}

export interface XpSummary {
  xp: number;
  level: number;
  title: string;
  into: number; // XP dentro il livello
  need: number; // XP del livello intero
  bySession: SessionXp[];
  weeks: number;
  challenges: number;
}

export function xpSummary(sessions: Session[], weeks: WeekStat[], attempts: ChallengeAttempt[]): XpSummary {
  const bySession = sessionXp(sessions);
  const okWeeks = weeks.filter((w) => w.ok && !w.inProgress).length;
  const ch = attempts.filter((a) => a.status === 'completed').length;
  const xp = bySession.reduce((a, s) => a + s.total, 0) + okWeeks * XP.week + ch * XP.challenge;
  const level = levelOf(xp);
  return {
    xp, level, title: levelTitle(level),
    into: xp - levelStart(level), need: levelStart(level + 1) - levelStart(level),
    bySession, weeks: okWeeks, challenges: ch,
  };
}

// livello già festeggiato su questo dispositivo (solo per non ripetere l'animazione)
const SEEN = 'kz-level-seen';
export function seenLevel(): number | null {
  try { const v = localStorage.getItem(SEEN); return v ? Number(v) : null; } catch { return null; }
}
export function markLevelSeen(n: number) {
  try { localStorage.setItem(SEEN, String(n)); } catch { /* niente */ }
}
