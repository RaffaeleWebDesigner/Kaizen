import { describe, expect, it } from 'vitest';
import { levelOf, levelStart, sessionXp, levelTitle } from './xp';
import type { Session } from '../db';

const log = (exerciseId: number, load: number, reps: number) => ({ exerciseId, name: `E${exerciseId}`, sets: [{ load, reps, done: true }, { load, reps, done: false }] }) as any;
const s = (id: number, date: string, kind: any, ex: any[]): Session => ({ id, date, kind, status: 'done', startedAt: null, endedAt: null, durationMin: null, feeling: null, notes: '', exercises: ex });

describe('xp', () => {
  it('livelli', () => {
    expect(levelStart(1)).toBe(0);
    expect(levelStart(2)).toBe(250);
    expect(levelOf(249)).toBe(1);
    expect(levelOf(250)).toBe(2);
    expect(levelOf(1500)).toBe(4);
    expect(levelTitle(1)).toBe('Esordiente');
    expect(levelTitle(12)).toBe('Leggenda 1');
  });
  it('sedute, serie e record', () => {
    const r = sessionXp([
      s(2, '2026-11-20', 'B', [log(1, 22, 8)]),
      s(1, '2026-11-16', 'A', [log(1, 20, 8)]),
      s(3, '2026-11-22', 'MIN', [log(1, 20, 10)]),
    ]);
    expect(r.map((x) => x.sessionId)).toEqual([1, 2, 3]);
    expect(r[0].total).toBe(105); // prima volta: nessun record
    expect(r[1].records).toEqual(['E1']);
    expect(r[1].total).toBe(100 + 5 + 30);
    expect(r[2].total).toBe(55); // 20×10 non batte 22×8
  });
});
