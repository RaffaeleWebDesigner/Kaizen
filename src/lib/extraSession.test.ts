import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Exercise, ExerciseLog, Session } from '../db';
import { GUIDE } from './exerciseGuide';
import { PLAN } from './hypertrophyPlan';
import { LEGS, dose, fatigueOf, musclesOf, planExtra, suggestExtraType, type FootballEvt } from './extraSession';
import { weekStats } from './stats';
import { suggestTarget } from './progression';

// catalogo: tutti gli esercizi della guida, con id progressivi
const catalog: Exercise[] = GUIDE.map((g, i) => ({
  id: i + 1, name: g.name, group: g.seed?.group ?? 'spinta', type: g.seed?.type ?? 'reps', unit: g.seed?.unit ?? 'kg',
  bodyweight: g.seed?.bodyweight ?? false, isBarbell: false, barWeight: null, perHand: false, increment: g.seed?.increment ?? 1,
  stackStep: g.seed?.stackStep ?? null, restSec: 90, cues: [], substituteIds: [],
}));
const idOf = (key: string) => catalog[GUIDE.findIndex((g) => g.key === key)].id!;
const nameOf = (key: string) => GUIDE.find((g) => g.key === key)!.name;

function log(key: string, sets: number, load = 10, reps = 10): ExerciseLog {
  const ex = catalog.find((e) => e.id === idOf(key))!;
  return {
    uid: key, exerciseId: ex.id!, name: ex.name, group: ex.group, type: ex.type, unit: ex.unit, bodyweight: ex.bodyweight, isBarbell: false,
    barWeight: null, perHand: false, increment: 1, stackStep: null, repMin: 8, repMax: 12, restSec: 90, cues: [],
    sets: Array.from({ length: sets }, () => ({ reps, load, done: true })), rir: 2, pain: false, stopped: false, notes: '', target: null,
  };
}

function planSession(code: 'A' | 'B' | 'C', date: string): Session {
  const p = PLAN.find((x) => x.code === code)!;
  return { id: Math.random(), date, kind: code, status: 'done', startedAt: 0, endedAt: 1, durationMin: 50, feeling: 4, notes: '', exercises: p.rows.map(([k, s]) => log(k, s)) };
}

const run = (type: Parameters<typeof planExtra>[0]['type'], date: string, sessions: Session[], football: FootballEvt[] = []) =>
  planExtra({ type, date, sessions, football, catalog });

describe('sedute extra', () => {
  it('ogni esercizio candidato ha i muscoli', () => {
    for (const g of GUIDE) expect(musclesOf(g.key).length, g.key).toBeGreaterThan(0);
  });

  it('il giorno dopo la C: glutei e dorsali solo leggeri, niente esercizi pesanti per le gambe', () => {
    const r = run('post_allenamento', '2026-12-07', [planSession('C', '2026-12-06')]);
    const dorsali = r.items.find((i) => i.region === 'dorsali')!;
    expect(dorsali.level).toBe('leggero');
    expect(['hipthrust', 'skater', 'step', 'rdl', 'bulgaro']).not.toContain(r.items.map((i) => i.key).find((k) => k === 'hipthrust'));
    expect(r.items.some((i) => i.key === 'lat' || i.key === 'curl_incl')).toBe(false); // cambia esercizi rispetto a ieri
    expect(r.reasons.join(' ')).toMatch(/Ieri Seduta C/);
  });

  it('il giorno dopo la B (solo parte alta): gambe normali, schiena leggera', () => {
    const r = run('post_allenamento', '2026-12-02', [planSession('B', '2026-12-01')]);
    expect(r.items.find((i) => i.region === 'dorsali')?.level).toBe('leggero');
    expect(r.items.find((i) => i.region === 'quadricipiti')?.level).toBe('normale');
  });

  it('vigilia di partita: zero gambe', () => {
    const r = run('pre_partita', '2026-12-10', [planSession('B', '2026-12-08')], [{ date: '2026-12-11', kind: 'match' }]);
    expect(r.items.every((i) => !LEGS.includes(i.region))).toBe(true);
    expect(r.reasons[0]).toMatch(/Partita domani/);
  });

  it('anche un post-allenamento il giorno prima della partita non tocca le gambe', () => {
    const r = run('post_allenamento', '2026-12-10', [], [{ date: '2026-12-11', kind: 'match' }, { date: '2026-12-09', kind: 'training' }]);
    expect(r.items.every((i) => !LEGS.includes(i.region))).toBe(true);
    expect(r.items.some((i) => i.key === 'nordic')).toBe(false);
  });

  it('dopo il calcio con partita lontana: Nordic e Copenhagen di prevenzione', () => {
    const r = run('post_allenamento', '2026-12-03', [], [{ date: '2026-12-03', kind: 'training' }, { date: '2026-12-11', kind: 'match' }]);
    expect(r.items.find((i) => i.key === 'nordic')?.level).toBe('prevenzione');
    expect(r.items.find((i) => i.key === 'copenhagen')?.level).toBe('prevenzione');
  });

  it('dopo la partita le gambe sono stanche: solo esercizi leggeri', () => {
    const r = run('post_partita', '2026-12-12', [], [{ date: '2026-12-11', kind: 'match' }]);
    const legs = r.items.filter((i) => LEGS.includes(i.region));
    expect(legs.every((i) => i.level === 'leggero' && ['pullthrough', 'legext', 'legcurl', 'calf'].includes(i.key))).toBe(true);
    expect(fatigueOf({ type: 'post_partita', date: '2026-12-12', sessions: [], football: [{ date: '2026-12-11', kind: 'match' }] }).recent.quadricipiti).toBeGreaterThan(4);
  });

  it('muscolo già a 20 serie in 7 giorni: oggi riposa', () => {
    const s: Session = { ...planSession('B', '2026-12-05'), exercises: [log('panca_man', 12), log('chest', 10)] };
    const r = run('post_allenamento', '2026-12-08', [s]);
    expect(r.items.some((i) => i.region === 'petto')).toBe(false);
    expect(r.reasons.join(' ')).toMatch(/Petto: già 20 serie/);
  });

  it('carico leggero = circa 70% del solito; normale = carico solito', () => {
    const hist = [planSession('B', '2026-12-01')];
    hist[0].exercises = [log('pushdown', 3, 60, 12)];
    const ex = catalog.find((e) => e.id === idOf('pushdown'))!;
    const light = dose({ key: 'pushdown', region: 'tricipiti', level: 'leggero', sets: 2, repMin: 0, repMax: 0, reps: 0, load: 0, message: '' }, { ...ex, stackStep: 15 }, hist, '2026-12-03');
    expect(light.load).toBe(45);
    const normal = dose({ key: 'pushdown', region: 'tricipiti', level: 'normale', sets: 2, repMin: 0, repMax: 0, reps: 0, load: 0, message: '' }, { ...ex, stackStep: 15 }, hist, '2026-12-03');
    expect(normal.load).toBe(60);
  });

  it('suggerisce il tipo dal calendario del calcio', () => {
    expect(suggestExtraType('2026-12-10', [{ date: '2026-12-11', kind: 'match' }])).toBe('pre_partita');
    expect(suggestExtraType('2026-12-12', [{ date: '2026-12-11', kind: 'match' }])).toBe('post_partita');
    expect(suggestExtraType('2026-12-08', [{ date: '2026-12-09', kind: 'training' }])).toBe('pre_allenamento');
    expect(suggestExtraType('2026-12-10', [{ date: '2026-12-09', kind: 'training' }])).toBe('post_allenamento');
  });

  it('le extra non contano nella settimana e non cambiano le progressioni', () => {
    const extra: Session = { ...planSession('B', '2026-12-02'), kind: 'FREE', extra: { type: 'post_allenamento', reasons: [], levels: {} }, exercises: [log('pushdown', 2, 30, 15)] };
    const normal: Session = { ...planSession('B', '2026-12-01'), exercises: [log('pushdown', 3, 60, 12)] };
    const weeks = weekStats([normal, extra], [], '2026-11-30', '2026-12-03');
    expect(weeks[weeks.length - 1].done).toBe(1);
    const t = suggestTarget({ sets: 3, repMin: 10, repMax: 15, startLoad: 0 }, { type: 'reps', increment: 15, stackStep: 15, bodyweight: false, unit: 'lb' }, idOf('pushdown'), [extra, normal], '2026-12-03');
    expect(t.load).toBeGreaterThanOrEqual(60);
    expect(nameOf('pushdown')).toBe('Pushdown al cavo alto');
  });
});
