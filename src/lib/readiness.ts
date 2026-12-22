import type { Match, Session, SessionKind } from '../db';
import { currentLight, type CalfSetting, type Light } from './calf';
import { addDays } from './dates';

/**
 * Controllo prima della seduta (programma v3): gambe, sonno, dolori, polpaccio e calcio vicino.
 * 0-1 gialli = completa, 2 = ridotta, 3 o un rosso = recupero. Le regole sulla partita vincono sempre.
 */
export type Legs = 'fresh' | 'bit' | 'heavy' | 'pain';
export type Sleep = 'good' | 'short' | 'bad';
export interface Answers { legs: Legs; sleep: Sleep; pain: Light; calf: Light }

/** noheavy = A senza gambe pesanti; easy = solo corsa facile. */
export type Variant = 'full' | 'reduced' | 'noheavy' | 'easy' | 'recovery';

export interface SessionCheck extends Answers {
  variant: Variant;
  reasons: string[];
  hip: 0 | 2 | 3; // serie di hip thrust
  copen: boolean;
  calfLight: boolean; // solo isometrico leggero a due gambe
  bike: boolean; // ripetute in cyclette
  hold: boolean; // niente aumenti di carico
}

export interface FootballContext {
  matchIn: number | null; // 0 oggi, 1 domani, 2 dopodomani
  trainingTomorrow: boolean;
  aYesterday: boolean;
}

export function footballContext(date: string, matches: Match[], trainings: string[], sessions: Session[]): FootballContext {
  const n = [0, 1, 2].find((i) => matches.some((m) => m.date === addDays(date, i)));
  return {
    matchIn: n ?? null,
    trainingTomorrow: trainings.includes(addDays(date, 1)),
    aYesterday: sessions.some((s) => s.status === 'done' && s.kind === 'A' && s.date === addDays(date, -1) && (!s.check || s.check.variant !== 'noheavy')),
  };
}

export const ALL_GOOD: Answers = { legs: 'fresh', sleep: 'good', pain: 'green', calf: 'green' };

export function decide(kind: SessionKind, a: Answers, f: FootballContext): SessionCheck {
  const red: string[] = [];
  const yellow: string[] = [];
  if (a.legs === 'pain') red.push('Le gambe ti cambiano il modo di camminare.');
  if (a.legs === 'heavy') yellow.push('gambe pesanti');
  if (a.sleep === 'bad') red.push('Hai dormito meno di 5 ore.');
  if (a.sleep === 'short') yellow.push('poco sonno');
  if (a.pain === 'red' || a.calf === 'red') red.push(a.calf === 'red' ? 'Il polpaccio è rosso.' : 'Hai un dolore netto.');
  else if (a.pain === 'yellow' || a.calf === 'yellow') yellow.push(a.calf === 'yellow' ? 'polpaccio duro' : 'una tensione leggera');
  if (f.matchIn === 0) red.push('Oggi hai la partita.');
  if (f.matchIn === 1) red.push('Domani hai la partita.');
  if (f.trainingTomorrow) yellow.push('calcio domani');

  const reasons = [...red];
  let variant: Variant = red.length || yellow.length >= 3 ? 'recovery' : yellow.length === 2 ? 'reduced' : 'full';
  const onlyFootball = yellow.length === 1 && f.trainingTomorrow && kind === 'A'; // lo dice già la riga sotto
  if (yellow.length && !onlyFootball) reasons.push(`${yellow.length === 1 ? 'Un giallo' : `${yellow.length} gialli`}: ${yellow.join(', ')}.`);
  if (variant !== 'recovery' && f.matchIn === 2) {
    reasons.push('Dopodomani hai la partita: niente gambe pesanti e niente corsa forte.');
    variant = kind === 'A' ? 'noheavy' : kind === 'B' ? 'reduced' : 'recovery';
  } else if (kind === 'A' && variant !== 'recovery' && f.trainingTomorrow) {
    reasons.push('Domani c’è il calcio: le gambe pesanti saltano.');
    variant = 'noheavy';
  }
  const near = f.trainingTomorrow || f.matchIn !== null;
  const hip = variant !== 'full' || f.aYesterday || near || a.legs === 'heavy' || a.legs === 'pain' || a.pain !== 'green' || a.calf !== 'green' ? 0 : a.legs === 'bit' ? 2 : 3;
  return {
    ...a, variant, reasons, hip,
    copen: variant === 'full' && a.legs === 'fresh' && a.pain === 'green' && f.matchIn === null,
    calfLight: near || variant === 'reduced' || variant === 'noheavy',
    bike: kind === 'C' && (variant === 'reduced' || a.calf === 'yellow' || a.legs === 'heavy'),
    hold: a.legs === 'heavy' || a.calf !== 'green' || variant !== 'full',
  };
}

/** Senza risposte (seduta dal calendario): contano il calcio e l'ultimo colore del polpaccio. Mai "recupero". */
export function defaultCheck(kind: SessionKind, calf: CalfSetting | undefined, date: string, f: FootballContext): SessionCheck {
  const light = currentLight(calf, date);
  const c = decide(kind, { ...ALL_GOOD, calf: light === 'yellow' || light === 'red' ? 'yellow' : 'green' }, f);
  return c.variant === 'recovery' ? { ...c, variant: kind === 'A' ? 'noheavy' : kind === 'C' ? 'easy' : 'reduced', calfLight: true } : c;
}

export const VARIANT_LABEL: Record<Variant, string> = { full: 'Completa', reduced: 'Ridotta', noheavy: 'Senza gambe pesanti', easy: 'Solo corsa facile', recovery: 'Recupero' };

