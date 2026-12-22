import { describe, expect, it } from 'vitest';
import type { DayMark, Session } from '../db';
import { PLAN_ID } from './hypertrophyPlan';
import { DEFAULT_SETTINGS } from './settings';
import { nextPlanned } from './week';

const settings = { ...DEFAULT_SETTINGS, planApplied: { id: PLAN_ID, at: 0 } };
const mark = (date: string, type: DayMark['type']) => ({ date, type }) as DayMark;

describe('prossima seduta in programma', () => {
  it('prende quella di oggi, non quella che segue l’ultima fatta', () => {
    expect(nextPlanned([], [], [], settings, '2026-12-22')).toEqual({ date: '2026-12-22', kind: 'B' });
  });
  it('se oggi è fatta passa alla prossima', () => {
    const done = [{ date: '2026-12-22', kind: 'B', status: 'done', exercises: [] }] as unknown as Session[];
    expect(nextPlanned(done, [], [], settings, '2026-12-22')).toEqual({ date: '2026-12-27', kind: 'C' });
  });
  it('salta feste e malattia', () => {
    expect(nextPlanned([], [mark('2026-12-27', 'holiday'), mark('2026-12-28', 'sick')], [], settings, '2026-12-23')).toEqual({ date: '2026-12-29', kind: 'B' });
  });
  it('senza programma non inventa niente', () => {
    expect(nextPlanned([], [], [], DEFAULT_SETTINGS, '2026-12-22')).toBeNull();
  });
});
