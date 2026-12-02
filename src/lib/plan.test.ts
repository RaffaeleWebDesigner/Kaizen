import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { db } from '../db';
import { seedIfEmpty } from '../seed';
import { ensureMachines, ensureV2, ensureV3 } from '../migrations';
import { GUIDE } from './exerciseGuide';
import { HEAVY_LEG_SETS, templateLegSets } from './football';
import { PLAN, V3_TIPS, applyPlan, ensureGuide, ensurePlanV3, guideEntry, guideExerciseId, restorePlan } from './hypertrophyPlan';
import { findExercise } from './exerciseGuide';
import type { ExerciseLog } from '../db';

describe('guida esercizi e scheda ipertrofia', () => {
  it('arricchisce il catalogo, rispetta il French press di Raffa e applica/ripristina la scheda', async () => {
    await seedIfEmpty(false);
    await ensureV2();
    await ensureV3();
    await ensureMachines();
    // French press aggiunto a mano da Raffa, con le sue impostazioni
    const mine = await db.exercises.add({ name: 'French press cavo basso', group: 'spinta', type: 'reps', unit: 'lb', bodyweight: false, isBarbell: false, barWeight: null, perHand: false, increment: 15, stackStep: 15, restSec: 90, cues: ['mio'], substituteIds: [] });
    const before = await db.exercises.count();
    const sessionsBefore = await db.sessions.count();

    await ensureGuide();
    await ensureGuide(); // idempotente
    const all = await db.exercises.toArray();
    const names = all.map((e) => e.name);
    expect(new Set(names).size).toBe(names.length); // niente doppioni
    expect(all.filter((e) => /french press/i.test(e.name) && /cavo/i.test(e.name))).toHaveLength(1);
    const fp = all.find((e) => e.id === mine)!;
    expect(fp.howTo).toMatch(/cavo basso/);
    expect(fp.cues).toEqual(['mio']); // impostazioni di Raffa intatte
    expect(fp.restSec).toBe(90);
    // tutti gli esercizi della guida hanno descrizione e trucchi
    for (const g of GUIDE) {
      const e = all.find((x) => x.name === g.name || (g.key === 'french_cavo' && x.id === mine));
      expect(e, g.name).toBeTruthy();
      expect(e!.howTo, g.name).toBeTruthy();
      expect(e!.tips!.length, g.name).toBeGreaterThan(0);
    }
    expect(all.length).toBeGreaterThan(before);
    expect((await db.exercises.get(guideExerciseId('bulgaro')))?.name).toBe('Split squat bulgaro con manubri');
    // l'id fisso è stabile: un secondo dispositivo creerebbe la stessa riga
    expect(guideExerciseId('bulgaro')).toBe(guideExerciseId('bulgaro'));

    const oldA = (await db.templates.where('code').equals('A').first())!;
    await applyPlan();
    const A = (await db.templates.where('code').equals('A').first())!;
    expect(A.rows).toHaveLength(PLAN[0].rows.length);
    const B = (await db.templates.where('code').equals('B').first())!;
    expect(B.rows.find((r) => r.exerciseId === mine)).toBeTruthy(); // usa il French press di Raffa
    // B cade di martedì nelle settimane di partita: niente gambe pesanti
    const exs = new Map((await db.exercises.toArray()).map((e) => [e.id!, e]));
    expect(templateLegSets(B.rows, exs)).toBeLessThan(HEAVY_LEG_SETS);
    const MIN = (await db.templates.where('code').equals('MIN').first())!;
    expect(MIN.rows.length).toBe(4);
    expect(await db.sessions.count()).toBe(sessionsBefore);
    // ogni esercizio della scheda esiste
    for (const t of await db.templates.toArray()) for (const r of t.rows) expect(await db.exercises.get(r.exerciseId)).toBeTruthy();

    await applyPlan(); // seconda volta: il backup resta quello originale
    expect(await restorePlan()).toBe(true);
    const back = (await db.templates.where('code').equals('A').first())!;
    expect(back.rows).toEqual(oldA.rows);
    expect(back.name).toBe(oldA.name);
  });

  it('v3: aggiorna i modelli di chi ha già la scheda senza cambiare la data della Stagione né il backup', async () => {
    await db.delete();
    await db.open();
    await seedIfEmpty(false);
    await ensureV2();
    await ensureV3();
    await ensureMachines();
    await ensureGuide();

    // senza scheda attiva: niente modelli toccati e nessun flag, solo i consigli nuovi
    const before = (await db.templates.where('code').equals('A').first())!;
    await ensurePlanV3();
    expect((await db.templates.where('code').equals('A').first())!.rows).toEqual(before.rows);
    expect(await db.settings.get('planV3')).toBeUndefined();
    const all = await db.exercises.toArray();
    const curl = findExercise(all, guideEntry('curl_incl'))!;
    expect(curl.tips).toContain(V3_TIPS.curl_incl);

    // scheda vecchia attiva da prima
    await applyPlan();
    await db.settings.delete('planV3');
    const applied = (await db.settings.get('planApplied'))!.value;
    const backup = (await db.settings.get('planBackup'))!.value;
    const A0 = (await db.templates.where('code').equals('A').first())!;
    await db.templates.update(A0.id!, { rows: A0.rows.slice(0, 2) });
    // ultima panca col bilanciere: 20 kg di dischi + bilanciere da 20 → manubri da 16
    const bar = findExercise(await db.exercises.toArray(), guideEntry('panca'))!;
    const log = { exerciseId: bar.id!, name: bar.name, isBarbell: true, barWeight: 20, sets: [{ reps: 8, load: 20, done: true }, { reps: 8, load: 17.5, done: true }] } as unknown as ExerciseLog;
    await db.sessions.add({ date: '2026-11-30', kind: 'A', status: 'done', startedAt: null, endedAt: null, durationMin: null, feeling: null, notes: '', exercises: [log] });

    await ensurePlanV3();
    await ensurePlanV3(); // idempotente
    const A = (await db.templates.where('code').equals('A').first())!;
    expect(A.rows).toHaveLength(PLAN[0].rows.length);
    const dbBench = findExercise(await db.exercises.toArray(), guideEntry('panca_piana_man'))!;
    const row = A.rows.find((r) => r.exerciseId === dbBench.id)!;
    expect(row.startLoad).toBe(16);
    expect(A.rows.find((r) => r.exerciseId === bar.id)).toBeUndefined();
    expect((await db.settings.get('planApplied'))!.value).toEqual(applied);
    expect((await db.settings.get('planBackup'))!.value).toEqual(backup);
    expect((await db.settings.get('planV3'))!.value).toBe(true);
    const tips = findExercise(await db.exercises.toArray(), guideEntry('curl_incl'))!.tips!;
    expect(tips.filter((t) => t === V3_TIPS.curl_incl)).toHaveLength(1);
    // B senza gambe pesanti anche nella v3
    const B = (await db.templates.where('code').equals('B').first())!;
    const exs = new Map((await db.exercises.toArray()).map((e) => [e.id!, e]));
    expect(templateLegSets(B.rows, exs)).toBeLessThan(HEAVY_LEG_SETS);
  });
});

