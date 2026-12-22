import { describe, expect, it } from 'vitest';
import type { RunWatch, Session } from '../db';
import { newRun, runText } from './run';
import { parseClock, runGoal, targetFor, watchFields } from './runGoals';

const ses = (date: string, week: number, watch: RunWatch, bike = false): Session => ({
  date, kind: week ? 'C' : 'FREE', status: 'done', startedAt: null, endedAt: null, durationMin: 30, feeling: null, notes: '', exercises: [],
  run: { ...newRun(week), bike, watch },
});

describe('obiettivi di velocità', () => {
  it('legge minuti e secondi anche con la virgola', () => {
    expect(['5:30', '5,30', '5.3', '20', '4:05'].map(parseClock)).toEqual([330, 330, 330, 1200, 245]);
    expect(['', 'ciao', '5:75', '-3'].map(parseClock)).toEqual([null, null, null, null]);
  });

  it('la prima corsa facile fissa partenza e obiettivo', () => {
    const g = runGoal([ses('2026-12-28', 0, { km: 3, sec: 1200, bpm: 150 })], 'easy');
    expect(g.first!.value).toBe(400);
    expect(g.target).toBe(380); // 5% in meno
    expect(g).toMatchObject({ pct: 0, reached: false });
  });

  it('avanza verso l’obiettivo in qualunque ordine arrivino le sedute', () => {
    const g = runGoal([ses('2027-01-20', 0, { km: 1200 / 390, sec: 1200, bpm: 151 }), ses('2026-12-28', 0, { km: 3, sec: 1200, bpm: 150 })], 'easy');
    expect(g.pct).toBe(50);
    expect(g.reached).toBe(false);
  });

  it('più veloce ma con il cuore più alto non chiude l’obiettivo', () => {
    const a = ses('2026-12-28', 0, { km: 3, sec: 1200, bpm: 150 });
    expect(runGoal([a, ses('2027-02-01', 0, { km: 3.3, sec: 1200, bpm: 165 })], 'easy')).toMatchObject({ harder: true, reached: false, pct: 95 });
    expect(runGoal([a, ses('2027-02-01', 0, { km: 3.3, sec: 1200, bpm: 152 })], 'easy')).toMatchObject({ harder: false, reached: true, pct: 100 });
  });

  it('le ripetute da 30 secondi e la cyclette non si confrontano con quelle lunghe', () => {
    const g = runGoal([ses('2027-01-24', 2, { pace: 270 }), ses('2027-03-14', 9, { pace: 200 }), ses('2027-02-07', 3, { pace: 100 }, true)], 'reps');
    expect(g.points.map((p) => p.value)).toEqual([270]);
    expect(g.target).toBe(260);
  });

  it('chiede i numeri giusti per ogni corsa', () => {
    expect([0, 1, 2, 8, 9].map((w) => watchFields(newRun(w)))).toEqual([['easy'], [], ['reps'], ['sprint'], ['short']]);
    expect(targetFor('sprint', 4.6)).toBe(4.46);
  });

  it('i numeri finiscono nel riassunto', () => {
    expect(runText(ses('2026-12-28', 0, { km: 3.2, sec: 1200, bpm: 148 }).run!)).toContain('3,2 km · 6:15 al km · 148 battiti');
  });
});
