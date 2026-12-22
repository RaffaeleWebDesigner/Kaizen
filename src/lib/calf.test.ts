import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, type Match, type Session } from '../db';
import { seedIfEmpty } from '../seed';
import { ensureMachines, ensureV2, ensureV3 } from '../migrations';
import { applyPlan, ensureGuide, ensurePlanV3 } from './hypertrophyPlan';
import { ATHLETIC_START, ensureAthletic } from './athleticPlan';
import { calfTarget, comeback, gates, greenWeeks, nextPhase, phaseToday, runGates, setLight, testDue, type CalfSetting } from './calf';
import { ALL_GOOD, decide, footballContext, type FootballContext } from './readiness';
import { createCalfSession, createSession } from './sessionUtils';
import { newRun, nextRunWeek, runComplete, runSteps, runSummary } from './run';
import { watchFields } from './runGoals';
import { getSettings, setSetting } from './settings';
import { weekStats } from './stats';
import { addDays } from './dates';

const mon = ATHLETIC_START;
const day = (week: number, d = 0) => addDays(mon, (week - 1) * 7 + d);
const greens = (from: string, to: string) => { const out = []; for (let d = from; d <= to; d = addDays(d, 3)) out.push({ date: d, light: 'green' as const }); return out; };
const M = (date: string): Match => ({ date, time: '21:00', venue: 'casa' });
const run = (week: number, date: string, opts = {}, done = true): Session => {
  const r = newRun(week, opts);
  return { date, kind: week ? 'C' : 'FREE', status: 'done', startedAt: null, endedAt: 1, durationMin: 1, feeling: null, notes: '', exercises: [], run: { ...r, steps: r.steps.map((x) => ({ ...x, done })) } };
};
const easy = [run(0, '2026-12-27', { strides: false }), run(0, '2026-12-30'), run(0, '2027-01-04')];
const far: FootballContext = { matchIn: null, trainingTomorrow: false, aYesterday: false };

async function setup() {
  await db.delete();
  await db.open();
  await seedIfEmpty(false);
  await ensureV2(); await ensureV3(); await ensureMachines(); await ensureGuide(); await applyPlan(); await ensurePlanV3();
}
const make = async (kind: 'A' | 'B' | 'C', date: string, opts = {}) => (await db.sessions.get(await createSession(kind, date, { past: true, ...opts })))!;
const line = (s: Session) => s.exercises.map((e) => `${e.name}|${e.sets.length}×${e.repMin}-${e.repMax}`);

describe('semaforo prima della seduta', () => {
  it('conta i gialli', () => {
    expect(decide('A', ALL_GOOD, far).variant).toBe('full');
    expect(decide('A', { ...ALL_GOOD, sleep: 'short' }, far).variant).toBe('full');
    expect(decide('A', { ...ALL_GOOD, sleep: 'short', legs: 'heavy' }, far).variant).toBe('reduced');
    expect(decide('A', { ...ALL_GOOD, sleep: 'short', legs: 'heavy', pain: 'yellow' }, far).variant).toBe('recovery');
    for (const bad of [{ sleep: 'bad' }, { legs: 'pain' }, { pain: 'red' }, { calf: 'red' }] as const) expect(decide('B', { ...ALL_GOOD, ...bad }, far).variant).toBe('recovery');
  });
  it('dolore e polpaccio gialli insieme contano una volta sola', () => {
    expect(decide('A', { ...ALL_GOOD, pain: 'yellow', calf: 'yellow' }, far).variant).toBe('full');
  });
  it('partita: oggi o domani recupero, dopodomani al massimo parte alta', () => {
    for (const k of ['A', 'B', 'C'] as const) for (const m of [0, 1]) expect(decide(k, ALL_GOOD, { ...far, matchIn: m }).variant).toBe('recovery');
    expect(decide('A', ALL_GOOD, { ...far, matchIn: 2 }).variant).toBe('noheavy');
    expect(decide('B', ALL_GOOD, { ...far, matchIn: 2 })).toMatchObject({ variant: 'reduced', hip: 0, copen: false, calfLight: true });
    expect(decide('C', ALL_GOOD, { ...far, matchIn: 2 }).variant).toBe('recovery');
  });
  it('hip thrust e Copenhagen solo quando le condizioni lo permettono', () => {
    expect(decide('B', ALL_GOOD, far)).toMatchObject({ hip: 3, copen: true });
    expect(decide('B', { ...ALL_GOOD, legs: 'bit' }, far)).toMatchObject({ hip: 2, copen: false });
    expect(decide('B', ALL_GOOD, { ...far, aYesterday: true }).hip).toBe(0);
    expect(decide('B', ALL_GOOD, { ...far, trainingTomorrow: true }).hip).toBe(0);
    expect(decide('B', { ...ALL_GOOD, legs: 'heavy' }, far).hip).toBe(0);
  });
  it('polpaccio giallo: ripetute in cyclette e nessun aumento', () => {
    expect(decide('C', { ...ALL_GOOD, calf: 'yellow' }, far)).toMatchObject({ variant: 'full', bike: true, hold: true });
  });
  it('legge partite e allenamento dal calendario', () => {
    expect(footballContext(mon, [M(addDays(mon, 2))], [addDays(mon, 1)], [])).toEqual({ matchIn: 2, trainingTomorrow: true, aYesterday: false });
  });
});

describe('controlli per sprint, salti e test', () => {
  const calf: CalfSetting = { lights: greens('2026-12-27', '2027-04-04'), tests: [{ date: '2027-01-08', left: 16, right: 17 }], hop: '2027-01-25' };
  const ok = (c: CalfSetting, s: Session[], date: string) => gates(c, s, mon, date).filter((g) => g.ok).map((g) => g.key);
  it('niente senza dati', () => {
    expect(runGates(undefined, [], mon, day(9, 6))).toEqual({ sprint: 0, test: false, sec30: false, jump: false });
  });
  it('si aprono uno alla volta e mai prima della settimana giusta', () => {
    expect(ok(calf, easy, day(1, 6))).toEqual(['sprint80']);
    expect(ok(calf, easy, day(3, 6))).toEqual(['sprint80', 'sprint20']);
    expect(ok(calf, easy, day(4, 6))).toEqual(['sprint80', 'sprint20', 'jump', 'yoyo']);
    const full = [...easy, run(3, day(3, 6), { sprint: 2 }), run(4, day(4, 6), { sprint: 2 })];
    expect(ok(calf, full, day(5, 6))).toContain('sprint30');
    expect(ok(calf, full, day(8, 6))).not.toContain('sec30');
    expect(ok(calf, full, day(9, 6))).toContain('sec30');
  });
  it('servono due corse facili con allunghi, 10 ripetizioni e differenza di 2', () => {
    expect(runGates(calf, easy.slice(1), mon, day(1, 6)).sprint).toBe(1);
    expect(runGates(calf, easy.slice(0, 2), mon, day(1, 6)).sprint).toBe(0); // la prima era senza allunghi
    expect(runGates({ ...calf, tests: [{ date: '2027-01-08', left: 9, right: 12 }] }, easy, mon, day(1, 6)).sprint).toBe(0);
    expect(runGates({ ...calf, tests: [{ date: '2027-01-08', left: 13, right: 16 }] }, easy, mon, day(4, 6))).toMatchObject({ jump: false, test: false });
  });
  it('verde da due settimane: basta un giallo per aspettare', () => {
    expect(greenWeeks(calf, day(3), 2)).toBe(true);
    expect(greenWeeks({ lights: [{ date: day(3), light: 'green' }] }, day(3), 2)).toBe(false);
    expect(greenWeeks({ lights: [...calf.lights!, { date: day(2, 3), light: 'yellow' }] }, day(3), 2)).toBe(false);
  });
});

describe('corsa con i controlli', () => {
  const kinds = (w: number, o = {}) => runSteps(w, o).filter((s) => s.kind !== 'rest').map((s) => s.kind).join(' ');
  it('settimana 1: sprint all’80% e 20 minuti facili, niente Yo-Yo', () => {
    expect(runSummary(1)).toBe('4 sprint da 20 m all’80%, poi 20 minuti facili');
    expect(kinds(1, { sprint: 0 })).toBe('warm work cool');
  });
  it('chi non è pronto resta sul gradino prima', () => {
    expect(runSummary(6, { sprint: 2 })).toBe('5 sprint da 20 m, poi 4 × 4 minuti');
    expect(runSummary(6, { sprint: 1 })).toContain('all’80-90%');
    expect(runSummary(6, { sprint: 0 })).toBe('4 × 4 minuti, senza sprint');
    expect(runSummary(4, { test: false })).toContain('2 × 4 minuti');
    expect(runSummary(9, { sec30: false })).toContain('4 × 4 minuti');
    expect(runSteps(8)[0].label).toContain('progressivi');
  });
  it('la corsa ridotta non fa avanzare; giallo il giorno dopo = si ripete, rosso = una indietro', () => {
    const d = day(3, 5);
    expect(nextRunWeek([run(3, d, { reduced: true })], mon, day(4, 5))).toBe(1);
    expect(nextRunWeek([run(3, d)], mon, day(4, 5))).toBe(4);
    expect(nextRunWeek([run(3, d)], mon, day(4, 5), { lights: [{ date: addDays(d, 1), light: 'yellow' }] })).toBe(3);
    expect(nextRunWeek([run(3, d)], mon, day(4, 5), { lights: [{ date: addDays(d, 1), light: 'red' }] })).toBe(2);
    expect(runComplete(run(3, d, { reduced: true }).run!)).toBe(true);
  });
  it('30 metri da cronometrare nelle settimane 5, 8 e 12', () => {
    const timed = Array.from({ length: 12 }, (_, i) => i + 1).filter((w) => watchFields(newRun(w)).includes('sprint'));
    expect(timed).toEqual([5, 8, 12]);
    expect(watchFields(newRun(5, { sprint: 2 }))).toEqual(['reps']);
    expect(watchFields(newRun(1))).toEqual([]);
  });
  it('dopo un rosso: due giorni, corsa facile, verde il giorno dopo; dopo una fitta il fisioterapista', () => {
    const red = day(3, 5);
    const L = (n: number, light: 'green' | 'red' = 'green', stab = false) => ({ date: addDays(red, n), light, ...(stab ? { stab } : {}) });
    expect(comeback({ lights: [L(0, 'red')] }, [], addDays(red, 1))).toBe('wait');
    expect(comeback({ lights: [L(0, 'red'), L(1)] }, [], addDays(red, 1))).toBe('wait');
    expect(comeback({ lights: [L(0, 'red'), L(2)] }, [], addDays(red, 2))).toBe('easy');
    expect(comeback({ lights: [L(0, 'red'), L(2), L(4)] }, [run(0, addDays(red, 3))], addDays(red, 4))).toBeNull();
    expect(comeback({ lights: [L(0, 'red', true), L(2)] }, [], addDays(red, 5))).toBe('physio');
    expect(comeback({ lights: [L(0, 'red', true), L(2)], physio: addDays(red, 3) }, [], addDays(red, 5))).toBe('easy');
  });
});

describe('fasi e carichi del polpaccio', () => {
  const row = { sets: 2, repMin: 12, repMax: 15, startLoad: 0 };
  const ex = { id: 7, type: 'reps', increment: 1 };
  const s = (date: string, reps: number, rir = 3, load = 0, p = {}) => ({ date, kind: 'A', status: 'done', exercises: [{ exerciseId: 7, name: 'Calf raise a due gambe', sets: [0, 1].map(() => ({ reps, load, done: true })), rir, pain: false, stopped: false, ...p }] }) as unknown as Session;
  it('sale di una ripetizione solo con 3 di margine, poi conferma e infine il carico minimo', () => {
    expect(calfTarget(row, ex, [], day(1), false)).toMatchObject({ reps: 12, kind: 'first' });
    expect(calfTarget(row, ex, [s(day(1), 12)], day(2), false)).toMatchObject({ reps: 13, kind: 'reps' });
    expect(calfTarget(row, ex, [s(day(1), 12, 2)], day(2), false).reps).toBe(12);
    expect(calfTarget(row, ex, [s(day(1), 12)], day(2), true).reps).toBe(12);
    expect(calfTarget(row, ex, [s(day(1), 12, 3, 0, { pain: true })], day(2), false).kind).toBe('pain');
    expect(calfTarget(row, ex, [s(day(1), 15)], day(2), false)).toMatchObject({ reps: 15, load: 0 });
    expect(calfTarget(row, ex, [s(day(2), 15), s(day(1), 15)], day(3), false)).toMatchObject({ reps: 12, load: 1 });
  });
  it('fase 2: non prima della settimana 4, mai nella 5, con due A piene e 10 a sinistra', () => {
    const as = [s(day(2), 15), s(day(3), 15)];
    const c: CalfSetting = { lights: [{ date: day(1), light: 'green' }], tests: [{ date: day(1), left: 11, right: 12 }] };
    expect(nextPhase(c, as, mon, day(3))!.missing.length).toBeGreaterThan(0);
    expect(nextPhase(c, as, mon, day(4))).toEqual({ phase: 2, missing: [] });
    expect(nextPhase(c, as, mon, day(5))!.missing).toHaveLength(1);
    expect(nextPhase({ ...c, tests: [{ date: day(1), left: 8, right: 9 }] }, as, mon, day(4))!.missing).toHaveLength(1);
    expect(phaseToday({ phase: 3, lights: [{ date: day(8), light: 'yellow' }] }, 8, day(8))).toBe(2);
  });
  it('confronto: prima dell’inizio e nelle settimane 4 e 8', () => {
    const c = { tests: [{ date: '2027-01-05', left: 12, right: 12 }] };
    expect(testDue(undefined, mon, '2026-12-28')).toBe(true);
    expect(testDue(c, mon, day(3))).toBe(false);
    expect(testDue(c, mon, day(4))).toBe(true);
    expect(testDue({ tests: [...c.tests, { date: day(4), left: 15, right: 15 }] }, mon, day(6))).toBe(false);
  });
});

describe('sedute create', () => {
  beforeEach(setup);
  it('feste: scheda di prima con la fase base due volte a settimana, senza salti', async () => {
    await ensureAthletic('2026-12-22');
    const id = await createSession('C', '2026-12-28');
    const c = (await db.sessions.get(id))!;
    expect(line(c).slice(-3)).toEqual(['Calf raise a due gambe|2×12-12', 'Soleo seduto con manubrio|2×12-12', 'Calf isometrico a due gambe|2×30-30']);
    expect(c.exercises.some((e) => /skater|squat jump|calf raise in piedi/i.test(e.name))).toBe(false);
    expect(c.exercises.length).toBeGreaterThan(6);
    for (const [i, d] of ['2026-12-28', '2026-12-29'].entries()) {
      const x = i ? await createSession('A', d) : id;
      const e = (await db.sessions.get(x))!;
      await db.sessions.put({ ...e, status: 'done', exercises: e.exercises.map((l) => ({ ...l, sets: l.sets.map((y) => ({ ...y, done: true })) })) });
    }
    const third = (await db.sessions.get(await createSession('B', '2026-12-31')))!;
    expect(third.exercises.some((e) => /soleo/i.test(e.name))).toBe(false);
  });
  it('solo polpaccio: non conta tra le sedute della settimana', async () => {
    await ensureAthletic('2026-12-22');
    const id = await createCalfSession('2026-12-27');
    await db.sessions.update(id, { status: 'done' });
    const st = await getSettings();
    expect((await db.sessions.get(id))!.exercises).toHaveLength(3);
    expect(weekStats(await db.sessions.toArray(), [], st.startDate, '2026-12-27').pop()!.done).toBe(0);
  });
  it('A completa in settimana 1: niente salti, polpaccio in fondo', async () => {
    await ensureAthletic(mon);
    const a = line(await make('A', mon));
    expect(a[0]).toMatch(/bulgaro/i);
    expect(a.slice(-2)).toEqual(['Calf raise a due gambe|2×12-15', 'Soleo seduto con manubrio|2×10-12']);
    expect(a).toHaveLength(7);
  });
  it('A ridotta e A senza gambe pesanti', async () => {
    await ensureAthletic(mon);
    const red = line(await make('A', day(5), { check: decide('A', { ...ALL_GOOD, sleep: 'short', legs: 'heavy' }, far) }));
    expect(red.map((x) => x.split('|')[1])).toEqual(['2×4-6', '2×5-6', '3×4-6', '3×6-8', '2×30-30']);
    await db.matches.add(M(day(5, 5)));
    const tue = line(await make('A', day(5, 1))); // martedì prima del calcio, partita sabato
    expect(tue.map((x) => x.split('|')[1])).toEqual(['4×4-6', '4×6-8', '2×30-30']);
  });
  it('B: completa senza partita, ridotta prima del sabato, alzate curl e French sempre', async () => {
    await ensureAthletic(mon);
    const full = line(await make('B', day(5, 3)));
    expect(full).toHaveLength(11);
    await db.matches.add(M(day(5, 5)));
    const red = line(await make('B', day(5, 3)));
    expect(red.map((x) => x.split('|')[1])).toEqual(['3×4-6', '3×4-6', '2×5-8', '2×6-8', '1×10-12', '2×30-30', '2×12-20', '1×10-15', '1×10-20']);
    expect(red.some((x) => /hip thrust|copenhagen/i.test(x))).toBe(false);
  });
  it('fase 3 e salti quando i controlli sono passati', async () => {
    await ensureAthletic(mon);
    await setSetting('calf', { phase: 3, lights: greens('2026-12-27', day(7)), tests: [{ date: day(4), left: 16, right: 16 }] });
    await db.sessions.bulkAdd(easy);
    const a = line(await make('A', day(7)));
    expect(a[0]).toBe('Squat jump|3×4-5');
    expect(a).toContain('Calf raise lento a una gamba|3×8-12');
    expect(line(await make('A', day(8)))[0]).toBe('Squat jump|2×4-5'); // scarico
  });
  it('settimana 12: al posto della B una corsa facile, che vale come B', async () => {
    await ensureAthletic(mon);
    const b = await make('B', day(12, 3));
    expect(b.kind).toBe('B');
    expect(b.run!.week).toBe(0);
  });
  it('il colore peggiore del giorno resta, salvo correzione', async () => {
    await setLight(mon, 'red', { stab: true });
    await setLight(mon, 'green');
    expect((await getSettings()).calf!.lights).toEqual([{ date: mon, light: 'red', stab: true }]);
    await setLight(mon, 'green', { fix: true });
    expect((await getSettings()).calf!.lights).toEqual([{ date: mon, light: 'green' }]);
  });
});
