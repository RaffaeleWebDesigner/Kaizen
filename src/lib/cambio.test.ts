import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, KaizenDB, type Match, type Session } from '../db';
import { seedIfEmpty } from '../seed';
import { ensureMachines, ensureV2, ensureV3 } from '../migrations';
import { SyncEngine } from '../sync/engine';
import { MemoryRemote } from '../sync/remote';
import { ATHLETIC_START, athleticGymDay, ensureAthletic, switchAthletic } from './athleticPlan';
import { neverTwiceReason } from './consistency';
import { addDays } from './dates';
import { dose } from './extraSession';
import { applyPlan, ensureGuide, ensurePlanV3 } from './hypertrophyPlan';
import { suggestTarget } from './progression';
import { missedDays } from './season';
import { createSession } from './sessionUtils';
import { getSettings, setSetting } from './settings';
import { exerciseLogs, stallInfo } from './stall';
import { nextPlanned } from './week';

/** Il cambio di scheda dell'11 gennaio: la notte prima, il giorno dopo e i due dispositivi. */
const mon = ATHLETIC_START;
const sunday = addDays(mon, -1);
const wait = () => new Promise((r) => setTimeout(r, 5));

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
const session = async (...a: Parameters<typeof createSession>) => (await db.sessions.get(await createSession(...a)))!;

describe('notte tra il 10 e l’11 gennaio', () => {
  beforeEach(setup);

  it('la seduta del 10 registrata dopo il cambio ha gli esercizi di allora', async () => {
    await ensureAthletic(sunday);
    const before = await session('C', sunday, { past: true });
    await ensureAthletic(mon);
    const after = await session('C', sunday, { past: true });
    expect(before.exercises.length).toBeGreaterThan(0);
    expect(after.exercises.map((e) => [e.name, e.repMin, e.repMax])).toEqual(before.exercises.map((e) => [e.name, e.repMin, e.repMax]));
    expect((await session('C', mon, { past: true })).run).toBeTruthy();
  });

  it('il 10 si vede già la prima seduta giusta della settimana dopo', async () => {
    const saturday: Match[] = [{ date: addDays(mon, 5), time: '15:00', venue: null }];
    await ensureAthletic(sunday);
    const seen = nextPlanned([], [], saturday, await getSettings(), mon);
    await ensureAthletic(mon);
    expect(seen).toEqual(nextPlanned([], [], saturday, await getSettings(), mon));
    expect(seen).toEqual({ date: mon, kind: 'C' });
  });

  it('dopo il cambio contano i giorni del piano, non quelli dei promemoria', async () => {
    await setSetting('gymDays', [0, 1, 6]);
    await ensureAthletic(mon);
    const st = await getSettings();
    const tue = addDays(mon, 1);
    const thu = addDays(mon, 3);
    expect(athleticGymDay(st, [], [], sunday)).toBeNull(); // prima vale la regola vecchia
    expect(athleticGymDay(st, [], [], tue)).toBe(false);
    expect(athleticGymDay(st, [], [], thu)).toBe(true);
    const done = [{ date: mon, kind: 'A', status: 'done', exercises: [] }] as unknown as Session[];
    expect(neverTwiceReason(done, [], st, addDays(tue, 1), [])).toBeNull(); // martedì era riposo
    expect(neverTwiceReason(done, [], st, addDays(thu, 1), [])).toMatch(/Ieri era giorno di palestra/);
    expect(missedDays({ sessions: done, marks: [], exercises: [], settings: st, matches: [], today: addDays(thu, 1) }, mon).map((m) => m.date)).toEqual([thu]);
  });

  it('due dispositivi: annullato o modificato sull’iPhone, l’iPad aperto dopo non lo cambia', async () => {
    await ensureAthletic(addDays(mon, -20));
    const remote = new MemoryRemote();
    const ipad = new SyncEngine(db, remote);
    await ipad.firstSync('raffa', 'device');
    const phoneDb = new KaizenDB('cambio-iphone');
    const phone = new SyncEngine(phoneDb, remote);
    await phone.firstSync('raffa', 'cloud');
    await wait();
    await phoneDb.settings.put({ key: 'athletic', value: { start: mon, off: true } });
    await phone.sync();
    await wait();
    const A = await db.templates.where('code').equals('A').first();
    await switchAthletic(addDays(mon, 1), () => ipad.sync());
    await ipad.sync();
    await phone.sync();
    expect((await phoneDb.settings.get('athletic'))?.value).toEqual({ start: mon, off: true });
    expect(await db.templates.where('code').equals('A').first()).toEqual(A);
    phoneDb.close();
  });

  it('senza rete il cambio parte lo stesso', async () => {
    await ensureAthletic(sunday);
    await switchAthletic(mon, () => Promise.reject(new Error('rete assente')));
    expect((await getSettings()).athletic?.applied).toBe(true);
    await setup();
    await ensureAthletic(sunday);
    await switchAthletic(mon, () => new Promise(() => {}), 20); // rete che non risponde
    expect((await getSettings()).athletic?.applied).toBe(true);
  });

  it('trazioni: chiusa la fascia si aggiunge 1 kg di zavorra', async () => {
    await ensureAthletic(mon);
    const b = await session('B', mon, { past: true });
    await db.sessions.put({ ...b, status: 'done', exercises: b.exercises.map((e) => ({ ...e, rir: 3, sets: e.sets.map((x) => ({ ...x, reps: e.repMax, done: true })) })) });
    const next = await session('B', addDays(mon, 7), { past: true });
    const of = (n: RegExp) => next.exercises.find((e) => n.test(e.name))!.target;
    expect(of(/^Trazioni/)).toMatchObject({ kind: 'load', load: 1, reps: 6 });
    expect(of(/^Dip/)).toMatchObject({ kind: 'load', load: 1, reps: 5 });
  });
});

describe('stare dove dice l’app non è uno stallo', () => {
  const row = { sets: 2, repMin: 3, repMax: 6, startLoad: 0 };
  const nordic = { type: 'reps' as const, increment: 0, stackStep: null, bodyweight: true, unit: 'kg' as const };
  const run = (hold: boolean, reps: number) => {
    const hist: Session[] = [];
    const kinds: string[] = [];
    for (let i = 0; i < 8; i++) {
      const date = addDays(mon, i * 7);
      const t = suggestTarget(row, nordic, 1, hist, date, { hold });
      kinds.push(t.kind);
      hist.unshift({ date, kind: 'A', status: 'done', exercises: [{ exerciseId: 1, rir: 3, pain: false, target: t, sets: [0, 1].map(() => ({ reps: Math.max(reps, t.reps), load: 0, done: true })) }] } as unknown as Session);
    }
    return { kinds, stalled: stallInfo(exerciseLogs(hist, 1)).stalled };
  };
  it('in cima alla fascia (Nordic 2×6) niente scarico', () => {
    const r = run(false, 6);
    expect(r.kinds.slice(1)).toEqual(Array(7).fill('top'));
    expect(r.stalled).toBe(false);
  });
  it('"oggi niente aumenti" ripetuto non porta allo scarico', () => {
    const r = run(true, 4);
    expect(r.kinds).not.toContain('deload');
    expect(r.stalled).toBe(false);
  });
});

describe('sedute extra dopo le serie pesanti', () => {
  const item = { key: 'panca_piana_man', region: 'petto', level: 'normale', sets: 3, repMin: 0, repMax: 0, reps: 0, load: 0, message: '' } as const;
  it('24 kg per 4 non diventano 24 kg per 8', () => {
    const ex = { id: 1, name: 'Panca piana con manubri', type: 'reps', unit: 'kg', bodyweight: false, isBarbell: false, increment: 1, stackStep: null } as never;
    const s = [{ date: mon, status: 'done', kind: 'A', exercises: [{ exerciseId: 1, sets: [{ reps: 4, load: 24, done: true }] }] }] as unknown as Session[];
    expect(dose(item, ex, s, addDays(mon, 2))).toMatchObject({ reps: 8, load: 21 });
  });
});
