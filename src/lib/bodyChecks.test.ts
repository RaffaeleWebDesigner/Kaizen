import { describe, expect, it } from 'vitest';
import type { ExerciseLog, Session } from '../db';
import { legsIdle, weighIn, weightAdvice } from './bodyChecks';

const log = (group: string, done: number, stopped = false, name = 'Squat') =>
  ({ group, stopped, name, sets: Array.from({ length: done + 1 }, (_, i) => ({ reps: 10, load: 10, done: i < done })) }) as unknown as ExerciseLog;
const ses = (date: string, exercises: ExerciseLog[], status: Session['status'] = 'done') =>
  ({ date, status, kind: 'A', exercises }) as unknown as Session;

describe('pesata settimanale', () => {
  it('scatta senza pesate o dopo 7 giorni', () => {
    expect(weighIn([], '2026-12-21')).toMatchObject({ due: true, last: null, daysSince: null });
    expect(weighIn([{ date: '2026-12-15', weight: 60 }], '2026-12-21').due).toBe(false);
    expect(weighIn([{ date: '2026-12-14', weight: 60 }], '2026-12-21')).toMatchObject({ due: true, daysSince: 7 });
  });
  it('ignora misure senza peso', () => {
    expect(weighIn([{ date: '2026-12-20', waist: 70 }, { date: '2026-11-16', weight: 59.1 }], '2026-12-21').last).toEqual({ date: '2026-11-16', weight: 59.1 });
  });
  it('calcola la tendenza su circa 4 settimane', () => {
    const w = weighIn([{ date: '2026-11-16', weight: 59.1 }, { date: '2026-11-23', weight: 59.3 }, { date: '2026-12-14', weight: 59.9 }], '2026-12-21');
    expect(w.trend).toEqual({ kg: 0.6, days: 21 });
  });
  it('peso stabile va bene, in calo si mangia di più, troppo veloce si rallenta', () => {
    expect(weightAdvice({ kg: 0, days: 28 })).toMatch(/va bene/);
    expect(weightAdvice({ kg: -0.8, days: 28 })).toMatch(/150 kcal/);
    expect(weightAdvice({ kg: 1.4, days: 28 })).toMatch(/veloce/);
    expect(weightAdvice({ kg: 0.7, days: 28 })).toMatch(/giusto/);
    expect(weightAdvice({ kg: 0, days: 7 })).toBeNull();
  });
});

describe('gambe ferme', () => {
  const start = '2026-11-16';
  it('conta dall’ultima seduta con almeno 3 serie di gambe fatte', () => {
    const s = [ses('2026-12-06', [log('gambe', 3)]), ses('2026-12-10', [log('petto', 3)]), ses('2026-12-16', [log('gambe', 2)])];
    expect(legsIdle(s, '2026-12-21', start)).toEqual({ due: true, lastDate: '2026-12-06', days: 15 });
  });
  it('non scatta entro 14 giorni', () => {
    expect(legsIdle([ses('2026-12-07', [log('gambe', 3)])], '2026-12-21', start).due).toBe(false);
    expect(legsIdle([ses('2026-12-06', [log('gambe', 3)])], '2026-12-21', start).due).toBe(true);
  });
  it('salti, polpacci e Copenhagen non contano come gambe', () => {
    const s = [ses('2026-12-20', [log('gambe', 3, false, 'Copenhagen plank'), log('gambe', 3, false, 'Calf raise in piedi'), log('gambe', 3, false, 'Squat jump')])];
    expect(legsIdle(s, '2026-12-21', start).lastDate).toBeNull();
  });
  it('ignora sedute in corso ed esercizi interrotti', () => {
    const s = [ses('2026-12-20', [log('gambe', 3)], 'in_progress'), ses('2026-12-19', [log('gambe', 3, true)])];
    expect(legsIdle(s, '2026-12-21', start)).toMatchObject({ due: true, lastDate: null, days: 35 });
  });
});
