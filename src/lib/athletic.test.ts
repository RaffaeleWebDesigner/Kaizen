import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, type ExerciseLog, type Match, type Session } from '../db';
import { seedIfEmpty } from '../seed';
import { ensureMachines, ensureV2, ensureV3 } from '../migrations';
import { applyPlan, ensureGuide, ensurePlanV3, guideEntry } from './hypertrophyPlan';
import { findExercise } from './exerciseGuide';
import { ATHLETIC_PLAN, ATHLETIC_START, athleticDays, athleticLegWarning, athleticOn, ensureAthletic, resumeAthletic, stopAthletic } from './athleticPlan';
import { RUN_WEEKS, createRun, easySteps, newRun, nextRunWeek, pauseRun, runComplete, runMinutes, runSteps, runText, startStep, stepDone, tickRun, yoyoBeeps, yoyoSpeeds } from './run';
import { createSession } from './sessionUtils';
import { getSettings } from './settings';
import { suggestTarget } from './progression';
import { weekStats } from './stats';
import { weekPlan } from './week';
import { addDays } from './dates';
import { sessionsCSV, coachSummary } from './exportData';

const M = (date: string): Match => ({ date, time: '21:00', venue: 'casa' });
const wed = (monday: string) => [addDays(monday, 2)];
const mon = ATHLETIC_START;

async function setup() {
  await db.delete();
  await db.open();
  await seedIfEmpty(false);
  await ensureV2();
  await ensureV3();
  await ensureMachines();
  await ensureGuide();
  await applyPlan();
  await ensurePlanV3();
}
const tpl = async (c: string) => (await db.templates.where('code').equals(c).first())!;

describe('piano forza e corsa', () => {
  beforeEach(setup);

  it('prima dell’11 gennaio non cambia niente, poi cambia una volta sola e si torna indietro', async () => {
    const A0 = await tpl('A');
    const C0 = await tpl('C');
    const sessions = await db.sessions.toArray();
    const applied = await db.settings.get('planApplied');
    await ensureAthletic('2026-12-22');
    expect((await tpl('A')).rows).toEqual(A0.rows);
    expect(athleticOn(await getSettings(), '2026-12-22')).toBe(false);

    await ensureAthletic(mon);
    const A = await tpl('A');
    expect(A.rows).toHaveLength(ATHLETIC_PLAN[0].rows.length);
    expect((await tpl('B')).rows).toHaveLength(11);
    expect((await tpl('C')).rows).toHaveLength(0);
    expect(await db.settings.get('planApplied')).toEqual(applied); // la Stagione resta la stessa
    expect(await db.sessions.toArray()).toEqual(sessions); // storico intatto

    await db.templates.update(A.id!, { rows: A.rows.slice(1) }); // modifica a mano
    await ensureAthletic(addDays(mon, 3));
    expect((await tpl('A')).rows).toHaveLength(A.rows.length - 1);

    await stopAthletic();
    expect((await tpl('A')).rows).toEqual(A0.rows);
    expect((await tpl('C')).rows).toEqual(C0.rows);
    await ensureAthletic(addDays(mon, 4));
    expect((await tpl('A')).rows).toEqual(A0.rows);
    await resumeAthletic(addDays(mon, 4));
    expect((await tpl('C')).rows).toHaveLength(0);
  });

  it('chi non ha la scheda calcio attiva non viene toccato', async () => {
    await db.settings.delete('planApplied');
    await ensureAthletic(mon);
    expect(await db.settings.get('athletic')).toBeUndefined();
  });

  it('B finisce con alzate, curl e French press', async () => {
    await ensureAthletic(mon);
    const ex = await db.exercises.toArray();
    const names = (await tpl('B')).rows.slice(-3).map((r) => ex.find((e) => e.id === r.exerciseId)!.name);
    expect(names[0]).toMatch(/alzate laterali/i);
    expect(names[1]).toMatch(/curl/i);
    expect(names[2]).toMatch(/french/i);
  });

  it('settimane 1-4 a 6-8 ripetizioni, poi 4-6; scarico con una serie in meno', async () => {
    await ensureAthletic(mon);
    const row = async (week: number) => {
      const s = (await db.sessions.get(await createSession('A', addDays(mon, (week - 1) * 7), { past: true })))!;
      return s.exercises.find((e) => e.name.startsWith('Split squat bulgaro'))!;
    };
    expect(await row(1)).toMatchObject({ repMin: 6, repMax: 8 });
    expect((await row(4)).sets).toHaveLength(3);
    const w5 = await row(5);
    expect(w5).toMatchObject({ repMin: 4, repMax: 6 });
    expect(w5.sets).toHaveLength(4);
  });

  it('stacco rumeno col bilanciere: parte dal peso totale dei manubri', async () => {
    const rdl = findExercise(await db.exercises.toArray(), guideEntry('rdl'))!;
    await db.sessions.add({ date: '2026-12-07', kind: 'A', status: 'done', startedAt: null, endedAt: null, durationMin: null, feeling: null, notes: '',
      exercises: [{ exerciseId: rdl.id!, name: rdl.name, sets: [{ reps: 10, load: 16, done: true }] } as unknown as ExerciseLog] });
    await ensureAthletic(mon);
    const bar = findExercise(await db.exercises.toArray(), guideEntry('rdl_bil'))!;
    expect((await tpl('A')).rows.find((r) => r.exerciseId === bar.id)!.startLoad).toBe(12); // 32 - 20
  });

  it('la C è una corsa, conta nella settimana e finisce in riepilogo e CSV', async () => {
    await ensureAthletic(mon);
    const id = await createSession('C', addDays(mon, 6));
    const s = (await db.sessions.get(id))!;
    expect(s.run!.week).toBe(1);
    expect(s.exercises).toEqual([]);
    let run = s.run!;
    while (run.idx < run.steps.length) run = stepDone(run, 0);
    await db.sessions.update(id, { status: 'done', endedAt: 1, run: { ...run, meters: 800 } }); // metri scritti a mano
    const all = await db.sessions.toArray();
    const st = await getSettings();
    expect(weekStats(all, [], st.startDate, addDays(mon, 6)).pop()!.done).toBe(1);
    expect(nextRunWeek(all, mon, addDays(mon, 7))).toBe(2);
    expect(await coachSummary('last')).toContain('test Yo-Yo 800 m');
    expect((await sessionsCSV()).split('\n').pop()).toContain('Corsa');
    const easy = (await db.sessions.get(await createRun('2026-12-23', 0)))!;
    expect(easy.kind).toBe('FREE');
  });

  it('la settimana segue il piano', async () => {
    await ensureAthletic(mon);
    const st = await getSettings();
    const w = weekPlan([], [], [M(addDays(mon, 5))], st, mon, mon);
    expect(w.map((d) => d.planned)).toEqual(['C', 'A', null, 'B', null, null, null]);
    expect(weekPlan([], [], [], st, mon, mon).map((d) => d.planned)).toEqual(['A', null, null, 'B', null, 'C', null]);
    // la settimana prima resta quella vecchia
    expect(weekPlan([], [], [], st, addDays(mon, -7), mon).map((d) => d.planned)).toEqual(['A', 'B', null, null, null, null, 'C']);
  });
});

describe('giorni e partite', () => {
  const kinds = (matches: Match[]) => { const r = athleticDays(mon, matches, wed(mon)); return Array.from({ length: 7 }, (_, i) => r[addDays(mon, i)] ?? '-').join(''); };
  it('come nella tabella del piano', () => {
    expect(kinds([])).toBe('A--B-C-');
    expect(kinds([M(addDays(mon, 7))])).toBe('A--BC--'); // partita il lunedì dopo: la C passa a venerdì
    expect(kinds([M(addDays(mon, -2)), M(addDays(mon, 5))])).toBe('A--B---'); // secondo sabato di fila
    expect(kinds([M(addDays(mon, -9)), M(addDays(mon, -2)), M(addDays(mon, 5))])).toBe('CA-B---');
    expect(kinds([M(addDays(mon, 4))])).toBe('AB----C');
    expect(kinds([M(addDays(mon, 5))])).toBe('CA-B---');
    expect(kinds([M(mon)])).toBe('---CAB-');
  });
  it('mai gambe o corsa forte nei 2 giorni prima della partita, anche se è il lunedì dopo', () => {
    for (const set of [[7], [4, 7], [0, 4], [0, 5], [5, 7], [0, 7], [1], [3], [6]]) {
      const ms = set.map((d) => M(addDays(mon, d)));
      const r = athleticDays(mon, ms, wed(mon));
      expect(Object.values(r).sort(), String(set)).toEqual(['A', 'B', 'C']);
      for (const [d, k] of Object.entries(r)) if (k !== 'B') expect(athleticLegWarning(d, ms), `${set} ${k} ${d}`).toBeNull();
    }
  });
});

describe('corse', () => {
  it('12 settimane, 30-50 minuti, senza recupero dopo l’ultima ripetuta', () => {
    expect(RUN_WEEKS).toHaveLength(12);
    for (let w = 1; w <= 12; w++) {
      const steps = runSteps(w);
      expect(runMinutes(steps), `settimana ${w}`).toBeGreaterThanOrEqual(25);
      expect(runMinutes(steps), `settimana ${w}`).toBeLessThanOrEqual(55);
      expect(runSteps(w, { bike: true }).some((s) => s.kind === 'sprint' || s.kind === 'test')).toBe(false);
    }
    expect(runMinutes(easySteps())).toBe(25);
  });
  it('va avanti da sola, anche dopo un blocco del telefono, e si ferma sugli sprint', () => {
    let r = startStep(newRun(3), 0);
    expect(r.endAt).toBe(600000);
    r = tickRun(r, 5000000); // molto dopo: finisce il riscaldamento e aspetta il primo sprint
    expect(r.idx).toBe(1);
    expect(r.endAt).toBeNull();
    while (r.steps[r.idx].kind !== 'work') r = stepDone(r, 0);
    r = tickRun(r, 240000 + 180000 + 1000); // ripetuta 1 + recupero
    expect(r.steps[r.idx].label).toMatch(/^Ripetuta 2/);
    const p = pauseRun(r, 240000 + 180000 + 1000);
    expect(p.leftMs).toBe(239000);
    expect(startStep(p, 0).endAt).toBe(239000);
    expect(runComplete(r)).toBe(false);
    expect(runText(r)).toContain('1 × 4 minuti');
  });
  it('si ripete la settimana se non è chiusa e non si supera il calendario', () => {
    const s = (week: number, date: string, ok: boolean) => ({ date, status: 'done', run: { ...newRun(week), steps: newRun(week).steps.map((x) => ({ ...x, done: ok })) } }) as unknown as Session;
    const d = (w: number) => addDays(mon, (w - 1) * 7 + 6);
    expect(nextRunWeek([], mon, d(5))).toBe(1);
    expect(nextRunWeek([s(3, d(3), true)], mon, d(4))).toBe(4);
    expect(nextRunWeek([s(3, d(3), false)], mon, d(4))).toBe(3);
    expect(nextRunWeek([s(3, d(3), true)], mon, d(3))).toBe(3);
    expect(nextRunWeek([s(12, d(12), true)], mon, d(14))).toBe(7);
  });
  it('test Yo-Yo: protocollo livello 1', () => {
    const v = yoyoSpeeds();
    expect(v.slice(0, 19)).toEqual([10, 12, 13, 13, 13.5, 13.5, 13.5, 14, 14, 14, 14, ...Array(8).fill(14.5)]);
    const b = yoyoBeeps();
    expect(b[1].at).toBeCloseTo(7200);
    expect(b[3].at).toBeCloseTo(24400); // 14,4 s + 10 s
  });
});

describe('cambio di fascia', () => {
  const ex = { type: 'reps' as const, increment: 1, stackStep: null, bodyweight: false, unit: 'kg' as const };
  const ses = (reps: number, load: number, rir: number, date = '2027-01-08') => ({ id: 1, date, kind: 'A', status: 'done', exercises: [{ exerciseId: 1, sets: [0, 1, 2].map(() => ({ reps, load, done: true })), rir, pain: false, target: null }] }) as unknown as Session;
  it('da 8-12 a 6-8: più carico con lo stesso sforzo', () => {
    const t = suggestTarget({ sets: 4, repMin: 6, repMax: 8, startLoad: 0 }, ex, 1, [ses(12, 20, 2)], '2027-01-11', { minRir: 2 });
    expect(t).toMatchObject({ reps: 6, load: 22, kind: 'load' }); // massimale 29,3 → 9 ripetizioni
  });
  it('dopo la pausa delle feste resta più leggero', () => {
    const t = suggestTarget({ sets: 4, repMin: 6, repMax: 8, startLoad: 0 }, ex, 1, [ses(12, 20, 2, '2026-12-17')], '2027-01-11');
    expect(t.load).toBe(20);
  });
  it('corpo libero: niente zavorra al primo passaggio', () => {
    const t = suggestTarget({ sets: 3, repMin: 5, repMax: 8, startLoad: 0 }, { ...ex, bodyweight: true }, 1, [ses(12, 0, 2)], '2027-01-11');
    expect(t).toMatchObject({ reps: 8, load: 0 });
  });
  it('piano di forza: con RIR 1 non si sale', () => {
    const row = { sets: 3, repMin: 4, repMax: 6, startLoad: 0 };
    expect(suggestTarget(row, ex, 1, [ses(5, 20, 1)], '2027-01-11', { minRir: 2 }).kind).toBe('same');
    expect(suggestTarget(row, ex, 1, [ses(5, 20, 1)], '2027-01-11').kind).toBe('reps');
  });
});
