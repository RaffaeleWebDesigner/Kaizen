import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { db } from '../db';
import { addCreatine, addProtein, creatineRecent, creatineStreak, getDay, latestWeight, proteinPlan, proteinTotal, removeCreatine, removeProtein, type SuppDay } from './supplements';
import { getSettings } from './settings';

const d = (c: number, p: number[] = []): SuppDay => ({ creatine: Array(c).fill(1), protein: p.map((g) => ({ g, at: 1 })) });

describe('proteine', () => {
  it('calcola fascia 1,6-2,2 g/kg e obiettivo dal peso', () => {
    expect(proteinPlan(59.6, 1.8)).toEqual({ weight: 59.6, min: 95, target: 105, max: 130, perMeal: 25 });
    expect(proteinPlan(80, 2.0).target).toBe(160);
  });
  it('usa il peso più recente', () => {
    expect(latestWeight([{ date: '2026-11-01', weight: 61 }, { date: '2026-11-20', weight: 60 }, { date: '2026-11-25', waist: 80 }] as never)).toEqual({ kg: 60, date: '2026-11-20' });
    expect(latestWeight([])).toBeNull();
  });
});

describe('creatina', () => {
  const days = new Map([['2026-11-27', d(3)], ['2026-11-28', d(3)], ['2026-11-29', d(3)], ['2026-11-30', d(1)], ['2026-11-25', d(3)]]);
  it('la striscia non cade se oggi non è ancora completo', () => {
    expect(creatineStreak(days, '2026-11-30', 3)).toBe(3);
    days.set('2026-11-30', d(3));
    expect(creatineStreak(days, '2026-11-30', 3)).toBe(4);
    expect(creatineRecent(days, '2026-11-30', 3, 30)).toBe(5);
  });
});

describe('registrazioni', () => {
  it('salva per giorno in settings, senza superare le compresse e senza toccare altro', async () => {
    await db.settings.put({ key: 'heightCm', value: 172 });
    for (let i = 0; i < 5; i++) await addCreatine('2026-11-30', '2026-11-30', 3);
    await addProtein('2026-11-30', '2026-11-30', 25);
    await addProtein('2026-11-30', '2026-11-30', 30);
    let day = await getDay('2026-11-30');
    expect(day.creatine.length).toBe(3);
    expect(proteinTotal(day)).toBe(55);
    await removeProtein('2026-11-30', 0);
    await removeCreatine('2026-11-30');
    day = await getDay('2026-11-30');
    expect(day.creatine.length).toBe(2);
    expect(proteinTotal(day)).toBe(30);
    expect((await getSettings()).heightCm).toBe(172);
    // giorno svuotato = riga cancellata
    await removeProtein('2026-11-30', 0); await removeCreatine('2026-11-30'); await removeCreatine('2026-11-30');
    expect(await db.settings.get('supp:2026-11-30')).toBeUndefined();
  });
});
